import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/lib/storage';

const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
const step = (page: Page) => page.locator('.step.current');

/** לחיצה מתוך הדף: WebKit לא מצייר כשסקריפט תקוע, ו-click של Playwright מחכה לציור. */
const next = (page: Page) =>
  page.getByRole('link', { name: 'לצעד הבא' }).evaluate((link) => (link as HTMLAnchorElement).click());

/** מחזיק את הסקריפטים מהרשת, כמו בחיבור איטי. מחזיר פונקציה שמשחררת אותם. */
async function hold(page: Page) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/_astro/*.js', async (route) => {
    await gate;
    await route.continue().catch(() => {});
  });
  return release;
}

async function openSlow(page: Page, hash = '') {
  const release = await hold(page);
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

test('בלי אחסון, צעד שהושלם לפני הטעינה נשאר מסומן', async ({ page }) => {
  await breakStorage(page, 'blocked');
  const load = await openSlow(page);
  await next(page);
  await expect(step(page)).toHaveAttribute('id', 'bm25');
  await load();
  await expect(page.locator('aside li').first()).toHaveClass('done');
  await expect(page.locator('.chapter .unsaved')).toContainText('לא זמינה');
});

test('"הצגת כל הפרק" עובד לפני הטעינה, ונשאר אחריה', async ({ page }) => {
  const load = await openSlow(page, '#rrf');
  await page.evaluate(() => document.querySelector<HTMLElement>('.mode')!.click());
  await expect(page.locator('.step:visible')).toHaveCount(7);
  await load();
  await expect(page.locator('.step:visible')).toHaveCount(7);
  await expect(page.locator('.finish')).toBeVisible();
  expect((await stored(page)).chapters[31]).toEqual({ done: [], step: 'rrf' });
});

test('המעבדה: שאלה ומחוון שנבחרו לפני הטעינה מתאימים לתוצאות', async ({ page }) => {
  const load = await openSlow(page, '#lab');
  await page.evaluate(() => {
    document.querySelectorAll<HTMLElement>('[name="lab-query"]')[2]!.click();
    const slider = document.querySelector<HTMLInputElement>('.lab [name="candidates"]')!;
    slider.value = '1';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await load();
  const result = () =>
    page.locator('.lab').evaluate((lab) => ({
      query: lab.querySelector<HTMLInputElement>('[name="lab-query"]:checked')!.value,
      value: lab.querySelector('[name="candidates"]')!.parentElement!.querySelector('.value')!.textContent,
      flow: [...lab.querySelectorAll('[data-doc]')].map((el) => el.outerHTML),
      details: lab.querySelector('.details')!.textContent,
      cost: lab.querySelector('.cost')!.textContent,
    }));
  await expect(page.locator('.lab [data-doc]').first()).toBeAttached();
  const early = await result();
  expect(early).toMatchObject({ query: '2', value: '1' });
  expect(early.details).toContain('(המסמך הנכון)');
  // אותן בחירות אחרי הטעינה נותנות בדיוק אותה תוצאה.
  const radios = page.locator('[name="lab-query"]');
  await radios.nth(0).check();
  expect((await result()).flow).not.toEqual(early.flow);
  await radios.nth(2).check();
  expect(await result()).toEqual(early);
});

/** blocked: כל גישה זורקת. full: אפשר לקרוא ואי אפשר לכתוב. broken: מה ששמור פגום. */
async function breakStorage(page: Page, how: 'blocked' | 'full' | 'broken') {
  await page.addInitScript(
    ([key, how]) => {
      if (how === 'broken') return localStorage.setItem(key!, '{broken');
      const fail = () => {
        throw new DOMException(how, 'SecurityError');
      };
      if (how === 'full') Storage.prototype.setItem = fail;
      else Object.defineProperty(window, 'localStorage', { get: fail });
    },
    [STORAGE_KEY, how],
  );
}

/** שלושת הרכיבים ששומרים בחירה או טקסט. הפעולות מתוך הדף, מאותה סיבה כמו next. */
const rubricId = '31-design';
const cases = [
  {
    name: 'תפקיד',
    path: './toc/',
    root: 'fieldset',
    old: { track: 'core' },
    oldValue: 'core',
    act: () => document.querySelector<HTMLElement>('#track-ml-engineer')!.click(),
    read: () => document.querySelector<HTMLInputElement>('[name="track"]:checked')!.value,
    value: 'ml-engineer',
    saved: { track: 'ml-engineer' },
    message: '.toc .saving',
  },
  {
    name: 'קוד',
    path: './practice/31-fuse/',
    root: '.editor',
    old: { code: { '31-fuse': 'old = 1' } },
    oldValue: 'old = 1',
    act: () => {
      const editor = document.querySelector('textarea')!;
      editor.value = 'typed = 2';
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    },
    read: () => document.querySelector('textarea')!.value,
    value: 'typed = 2',
    saved: { code: { '31-fuse': 'typed = 2' } },
    message: '.editor .saving',
  },
  {
    name: 'מחוון',
    path: './chapters/31-hybrid-search/',
    root: '.rubric',
    old: { rubric: { [rubricId]: ['questions'] } },
    oldValue: 'questions',
    act: () => document.querySelectorAll<HTMLElement>('.rubric input')[1]!.click(),
    read: () => [...document.querySelectorAll<HTMLInputElement>('.rubric input:checked')].map((box) => box.value).join(),
    value: 'permissions',
    saved: { rubric: { [rubricId]: ['permissions'] } },
    message: '.rubric .saving',
  },
];

for (const { name, path, root, old, oldValue, act, read, value, saved, message } of cases) {
  test.describe(`${name} לפני שהסקריפטים נטענו`, () => {
    async function open(page: Page) {
      const release = await hold(page);
      await page.goto(path, { waitUntil: 'commit' });
      await expect(page.locator(message)).toBeAttached();
      await expect(page.locator(root)).not.toHaveAttribute('data-ready');
      return async () => {
        release();
        await expect(page.locator(root)).toHaveAttribute('data-ready');
      };
    }

    test('נשמר מיד, ונשאר אחרי הטעינה', async ({ page }) => {
      const load = await open(page);
      await page.evaluate(act);
      expect(await stored(page)).toMatchObject(saved);
      await load();
      expect(await page.evaluate(read)).toBe(value);
      expect(await stored(page)).toMatchObject(saved);
    });

    test('מה ששמור מוצג מיד, ושינוי מוקדם מחליף אותו', async ({ page }) => {
      await page.goto('./404.html');
      await page.evaluate(
        ([key, text]) => localStorage.setItem(key!, text!),
        [STORAGE_KEY, JSON.stringify({ version: 1, code: {}, ...old })],
      );
      const load = await open(page);
      expect(await page.evaluate(read)).toBe(oldValue);
      await page.evaluate(act);
      const expected = name === 'מחוון' ? `${oldValue},${value}` : value;
      await load();
      expect(await page.evaluate(read)).toBe(expected);
      await page.reload();
      expect(await page.evaluate(read)).toBe(expected);
    });

    for (const how of ['blocked', 'full', 'broken'] as const) {
      test(`אחסון ${how}: מה שנעשה נשאר על המסך, עם הודעה`, async ({ page }) => {
        const errors: Error[] = [];
        page.on('pageerror', (error) => errors.push(error));
        await breakStorage(page, how);
        const load = await open(page);
        await page.evaluate(act);
        await load();
        expect(await page.evaluate(read)).toBe(value);
        await expect(page.locator(message)).toContainText('לא זמינה');
        if (how === 'broken') {
          expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('{broken');
        }
        expect(errors).toEqual([]);
      });
    }
  });
}

test('קוד שהוקלד מוקדם בלי אחסון חוזר אחרי ראיון, והראיון לא מתערבב איתו', async ({ page }) => {
  await breakStorage(page, 'blocked');
  const release = await hold(page);
  await page.goto('./practice/31-fuse/', { waitUntil: 'commit' });
  await expect(page.locator('.editor .saving')).toBeAttached();
  await page.evaluate(cases[1]!.act);
  release();
  await expect(page.locator('.editor')).toHaveAttribute('data-ready');
  const editor = page.locator('textarea');
  await page.getByRole('button', { name: 'מעבר למצב ראיון' }).click();
  await expect(editor).not.toHaveValue('typed = 2');
  await editor.fill('interview = 3');
  await page.getByRole('button', { name: 'יציאה ממצב ראיון' }).click();
  await expect(editor).toHaveValue('typed = 2');
});

test('אחרי הטעינה, קוד של ראיון לא נשמר גם כקוד של התרגול', async ({ page }) => {
  await page.goto('./practice/31-fuse/');
  await page.getByRole('button', { name: 'מעבר למצב ראיון' }).click();
  await page.locator('textarea').fill('interview = 3');
  expect((await stored(page)).code).toEqual({ '31-fuse:interview': 'interview = 3' });
});
