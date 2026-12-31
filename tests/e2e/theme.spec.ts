import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/lib/storage';

const paths = ['./', './toc/', './chapters/31-hybrid-search/', './practice/31-fuse/', './404.html'];
const button = (page: Page) => page.locator('header .theme');
const raw = (page: Page) => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
const stored = async (page: Page) => JSON.parse((await raw(page))!);

async function shows(page: Page, theme: 'light' | 'dark') {
  const dark = theme === 'dark';
  await expect(page.locator('body')).toHaveCSS('background-color', dark ? 'rgb(22, 19, 46)' : 'rgb(255, 255, 255)');
  await expect(button(page)).toHaveText(dark ? 'מצב בהיר' : 'מצב כהה');
  await expect(button(page)).toHaveAccessibleName(dark ? 'מצב בהיר' : 'מצב כהה');
}
async function save(page: Page, value: string) {
  await page.goto('./404.html');
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [STORAGE_KEY, value]);
}

test('ברירת המחדל בהירה גם במחשב כהה, ולא נשמרת כבחירה', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const path of paths) {
    await page.goto(path);
    await shows(page, 'light');
  }
  expect((await raw(page)) ?? '').not.toContain('theme');
});

test('מקלדת, רענון ומעבר לכל הדפים, בלי לשנות נתונים אחרים', async ({ page }) => {
  const before = { version: 1, code: { '31-fuse': 'x = 1' }, track: 'mlops' };
  await save(page, JSON.stringify(before));
  await page.goto('./toc/');
  await button(page).focus();
  await page.keyboard.press('Enter');
  await shows(page, 'dark');
  await expect(button(page)).toBeFocused();
  await expect(button(page)).toHaveCSS('outline-style', 'solid');
  expect(await stored(page)).toEqual({ ...before, theme: 'dark' });
  await page.reload();
  await shows(page, 'dark');
  for (const path of paths) {
    await page.goto(path);
    await shows(page, 'dark');
  }
  await button(page).focus();
  await page.keyboard.press('Space');
  await shows(page, 'light');
  await page.reload();
  await shows(page, 'light');
});

test('הצבע מוחל לפני שיש מה לצייר', async ({ page }) => {
  await save(page, '{"version":1,"code":{},"theme":"dark"}');
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.body) return;
      observer.disconnect();
      (window as unknown as { first?: string }).first = document.documentElement.dataset.theme;
    }).observe(document, { childList: true, subtree: true });
  });
  for (const path of paths) {
    await page.goto(path);
    expect(await page.evaluate(() => (window as unknown as { first?: string }).first)).toBe('dark');
  }
});

test('עובד ונשמר לפני שהסקריפטים מהרשת נטענו', async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/_astro/*.js', async (route) => {
    await gate;
    await route.continue().catch(() => {});
  });
  await page.goto('./chapters/31-hybrid-search/', { waitUntil: 'commit' });
  await expect(button(page)).toBeVisible();
  await expect(page.locator('.finish')).toBeAttached();
  await expect(page.locator('.chapter')).not.toHaveAttribute('data-ready');
  await page.evaluate(() => document.querySelector<HTMLElement>('header .theme')!.click());
  expect((await stored(page)).theme).toBe('dark');
  release();
  await expect(page.locator('.chapter')).toHaveAttribute('data-ready');
  await shows(page, 'dark');
  expect((await stored(page)).theme).toBe('dark');
});

for (const how of ['blocked', 'full', 'broken'] as const) {
  test(`אחסון ${how}: עובד בדף הנוכחי ולא דורס`, async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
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
    for (const path of paths) {
      await page.goto(path);
      await shows(page, 'light');
      await button(page).click();
      await shows(page, 'dark');
      await button(page).click();
      await shows(page, 'light');
      if (how === 'broken') expect(await raw(page)).toBe('{broken');
    }
    expect(errors).toEqual([]);
  });
}

test('ערך לא מוכר באחסון: האתר בהיר, והכפתור עובד', async ({ page }) => {
  await save(page, '{"version":1,"code":{},"theme":"<b>"}');
  await page.goto('./');
  await shows(page, 'light');
  await button(page).click();
  await shows(page, 'dark');
});

test('לשונית אחרת ודף שחוזר מהזיכרון מתעדכנים', async ({ page, context }) => {
  await page.goto('./toc/');
  const other = await context.newPage();
  await other.goto('./practice/31-fuse/');
  await button(other).click();
  await shows(page, 'dark');
  await page.evaluate((key) => {
    localStorage.setItem(key, '{"version":1,"code":{},"theme":"light"}');
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  }, STORAGE_KEY);
  await shows(page, 'light');
});

test('טעינת גיבוי: המצב שבקובץ מוחל מיד, וגיבוי בלי מצב לא משנה אותו', async ({ page }) => {
  await page.goto('./');
  const load = async (saved: object) => {
    const text = JSON.stringify({ app: 'ai-engineering', exported: '2026-12-20', saved });
    await page
      .locator('.backup input[type="file"]')
      .setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await page.getByRole('button', { name: 'להחליף את ההתקדמות' }).click();
    await expect(page.locator('.backup .message')).toHaveText('ההתקדמות הוחלפה במה שהיה בקובץ.');
  };
  await load({ version: 1, code: {}, theme: 'dark' });
  await shows(page, 'dark');
  await load({ version: 1, code: {}, track: 'mlops' });
  await shows(page, 'dark');
  expect(await stored(page)).toEqual({ version: 1, code: {}, track: 'mlops', theme: 'dark' });
  await page.reload();
  await shows(page, 'dark');
  await load({ version: 1, code: {}, theme: 'light' });
  await shows(page, 'light');
});

test('375px: ראש הבית ותוכן העניינים בשורה אחת, עם טקסט קצר', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const theme of ['light', 'dark']) {
    await save(page, JSON.stringify({ version: 1, code: {}, theme }));
    for (const path of ['./', './toc/', './404.html']) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect((await page.locator('header').boundingBox())!.height).toBeLessThanOrEqual(62);
      expect(await button(page).innerText()).toBe(theme === 'dark' ? 'בהיר' : 'כהה');
      expect((await button(page).boundingBox())!.width).toBeGreaterThanOrEqual(24);
    }
  }
});

for (const width of [320, 375, 1280]) {
  test(`${width}px: גובה 44px, ואין גלילה לרוחב`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await save(page, '{"version":1,"code":{},"track":"mlops","theme":"dark"}');
    for (const path of paths) {
      await page.goto(path);
      await expect(button(page)).toBeInViewport({ ratio: 1 });
      expect((await button(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBeLessThanOrEqual(0);
    }
  });
}

test.describe('בלי JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('הכפתור מוסתר והאתר בהיר', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    for (const path of paths) {
      await page.goto(path);
      await expect(button(page)).toBeHidden();
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    }
  });
});
