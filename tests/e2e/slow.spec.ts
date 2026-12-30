import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/lib/storage';

const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
const step = (page: Page) => page.locator('.step.current');

/** לחיצה מתוך הדף: WebKit לא מצייר כשסקריפט תקוע, ו-click של Playwright מחכה לציור. */
const next = (page: Page) =>
  page.getByRole('link', { name: 'לצעד הבא' }).evaluate((link) => (link as HTMLAnchorElement).click());

/** פותח את הפרק כשהסקריפטים מהרשת תקועים, כמו בחיבור איטי. מחזיר פונקציה שמשחררת אותם. */
async function openSlow(page: Page, hash = '') {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/_astro/*.js', async (route) => {
    await gate;
    await route.continue().catch(() => {});
  });
  await page.goto(`./chapters/31-hybrid-search/${hash}`, { waitUntil: 'commit' });
  await expect(step(page)).toBeVisible();
  await expect(page.locator('.chapter')).not.toHaveAttribute('data-ready');
  return async () => {
    release();
    await expect(page.locator('.chapter')).toHaveAttribute('data-ready');
  };
}

test('לחיצות לפני שהסקריפטים נטענו נשמרות, גם אם עוזבים מיד', async ({ page }) => {
  await openSlow(page);
  for (const id of ['bm25', 'rrf']) {
    await next(page);
    await expect(step(page)).toHaveAttribute('id', id);
  }
  expect(await stored(page)).toEqual({
    version: 1,
    code: {},
    chapters: { 31: { done: ['why', 'bm25'], step: 'rrf' } },
    current: 31,
  });
  await page.unroute('**/_astro/*.js');
  await page.goto('./');
  await expect(page.locator('.hero .text')).toContainText('עצרתם בצעד 3 מתוך 7: מיזוג עם RRF.');
});

test('כשהסקריפטים נטענים באמצע, הצעדים מסומנים וממשיכים לשמור', async ({ page }) => {
  const load = await openSlow(page);
  await next(page);
  await expect(step(page)).toHaveAttribute('id', 'bm25');
  await load();
  await expect(page.locator('aside li').first()).toHaveClass('done');
  await next(page);
  await expect(step(page)).toHaveAttribute('id', 'rrf');
  expect((await stored(page)).chapters[31]).toEqual({ done: ['why', 'bm25'], step: 'rrf' });
});

test('קישור לצעד נשמר מיד, וכניסה בלי צעד לא מוחקת את המקום שבו עצרו', async ({ page }) => {
  await openSlow(page, '#hebrew');
  expect((await stored(page)).chapters[31].step).toBe('hebrew');
  await page.unroute('**/_astro/*.js');
  await page.goto('./toc/');
  const load = await openSlow(page);
  await load();
  expect((await stored(page)).chapters[31].step).toBe('hebrew');
});

test('נתונים פגומים לא נדרסים גם לפני הטעינה', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.goto('./toc/');
  await page.evaluate((key) => localStorage.setItem(key, '{broken'), STORAGE_KEY);
  await openSlow(page);
  await next(page);
  await expect(step(page)).toHaveAttribute('id', 'bm25');
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('{broken');
  expect(errors).toEqual([]);
});
