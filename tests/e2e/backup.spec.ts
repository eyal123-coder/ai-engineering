import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/lib/storage';

const section = (page: Page) => page.locator('.backup');
const button = (page: Page, name: string) => section(page).getByRole('button', { name, exact: true });
const message = (page: Page) => section(page).locator('.message');
const panel = (page: Page) => section(page).locator('.replace');
const raw = (page: Page) => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
const column = (page: Page, name: string) => panel(page).locator(`tbody ${name}`).allTextContents();

const mine = {
  version: 1,
  code: { '31-debug': 'mine' },
  passed: ['31-debug'],
  chapters: { 31: { done: ['why', 'bm25'], step: 'rrf' } },
  current: 31,
  track: 'mlops',
};
const theirs = {
  version: 1,
  code: { '31-fuse': 'theirs', '31-fuse:interview': 'x' },
  passed: ['31-fuse'],
  passedInterview: ['31-fuse', '31-ndcg'],
  chapters: { 31: { done: ['why'], step: 'interview', finished: '2026-12-01' } },
  current: 31,
  track: 'ai-engineer',
  review: { '31-recall-ceiling': { days: 3, due: '2027-01-03' } },
};
const backup = (saved: unknown) => JSON.stringify({ app: 'ai-engineering', exported: '2026-12-20', saved });

async function open(page: Page, saved: object | string = mine) {
  await page.goto('./toc/');
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key!, value!),
    [STORAGE_KEY, typeof saved === 'string' ? saved : JSON.stringify(saved)],
  );
  await page.goto('./');
}
const choose = (page: Page, text: string) =>
  section(page)
    .locator('input[type="file"]')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });

async function download(page: Page, name: string) {
  const event = page.waitForEvent('download');
  await button(page, name).click();
  const file = await event;
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
}

test('ייצוא, מחיקה וייבוא מחזירים את אותו מצב', async ({ page }) => {
  await open(page);
  const { name, text } = await download(page, 'הורדת גיבוי');
  expect(name).toMatch(/^ai-engineering-backup-\d{4}-\d\d-\d\d\.json$/);
  await expect(message(page)).toContainText('הגיבוי ירד');
  await page.evaluate((key) => localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('הנדסת בינה מלאכותית');
  await choose(page, text);
  await button(page, 'להחליף את ההתקדמות').click();
  expect(JSON.parse((await raw(page))!)).toEqual(mine);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ממשיכים בפרק 31');
});

test('סיכום לפני החלפה, גיבוי של המצב הנוכחי, ורק אז החלפה', async ({ page }) => {
  await open(page);
  const before = await raw(page);
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'טעינת גיבוי מקובץ').click();
  await (await chooser).setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup(theirs)) });
  await expect(panel(page).getByRole('heading')).toBeFocused();
  await expect(panel(page)).toContainText('הקובץ נשמר ב־20 בדצמבר 2026');
  expect(await column(page, '.now')).toEqual(['1', '0', '1', '1', '0', 'מסלול MLOps ותשתיות']);
  expect(await column(page, '.file')).toEqual(['1', '1', '2, מהן 2 בראיון', '1', '1', 'מסלול AI Engineer']);
  const { text } = await download(page, 'הורדת גיבוי של המצב הנוכחי');
  expect(JSON.parse(text).saved).toEqual(mine);
  await expect(panel(page)).toBeVisible();
  expect(await raw(page)).toBe(before);

  await button(page, 'להחליף את ההתקדמות').click();
  await expect(message(page)).toHaveText('ההתקדמות הוחלפה במה שהיה בקובץ.');
  await expect(panel(page)).toBeHidden();
  expect(JSON.parse((await raw(page))!)).toEqual(theirs);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('סיימתם את פרק 31');
  await expect(page.locator('.track')).toHaveText('מסלול AI Engineer');
});

test('ביטול לא משנה כלום, ואפשר לבחור שוב את אותו קובץ', async ({ page }) => {
  await open(page);
  const before = await raw(page);
  for (let i = 0; i < 2; i++) {
    await choose(page, backup(theirs));
    await expect(panel(page)).toBeVisible();
    await button(page, 'ביטול').click();
    await expect(panel(page)).toBeHidden();
    await expect(button(page, 'טעינת גיבוי מקובץ')).toBeFocused();
  }
  expect(await raw(page)).toBe(before);
});

test('קובץ ריק מתקדמות מחזיר את הדף למצב של משתמש חדש', async ({ page }) => {
  await open(page);
  await choose(page, backup({ version: 1, code: {} }));
  await button(page, 'להחליף את ההתקדמות').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('הנדסת בינה מלאכותית');
  await expect(page.locator('.hero').getByRole('link', { name: 'להתחיל ללמוד' })).toBeVisible();
  await expect(page.locator('.hero .bar')).toBeHidden();
});

test('קובץ שלא תקין: הודעה, ושום דבר לא משתנה', async ({ page }) => {
  await open(page);
  const before = await raw(page);
  const files: [string, RegExp][] = [
    ['{broken', /לא קובץ גיבוי/],
    ['', /לא קובץ גיבוי/],
    [backup({ ...theirs, version: 2 }), /גרסה אחרת/],
    [backup({ ...theirs, current: 'x' }), /לא תקינים/],
    ['x'.repeat(5_000_001), /גדול מדי/],
  ];
  // קובץ תקין קודם, כדי לוודא שהאישור שלו לא נשאר פתוח.
  await choose(page, backup(theirs));
  await expect(panel(page)).toBeVisible();
  for (const [text, reason] of files) {
    await choose(page, text);
    await expect(message(page)).toHaveText(reason);
    await expect(message(page)).toContainText('ההתקדמות שלכם לא השתנתה.');
    await expect(panel(page)).toBeHidden();
  }
  expect(await raw(page)).toBe(before);
});

test('תגית script בקובץ לא רצה: בקוד היא מוצגת כטקסט, ובכל שדה אחר הקובץ נדחה', async ({ page }) => {
  const attack = '<script>window.hacked = true</script><img src="x" onerror="window.hacked = true">';
  const clean = async () => {
    expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
  };
  await open(page);
  const before = await raw(page);
  for (const bad of [
    { ...theirs, track: attack },
    { ...theirs, passed: [attack] },
    { ...theirs, code: { [attack]: 'x' } },
    { ...theirs, chapters: { 31: { done: [attack], step: attack } } },
    { ...theirs, [attack]: attack },
  ]) {
    await choose(page, backup(bad));
    await expect(message(page)).toContainText('לא תקינים');
    await expect(message(page)).not.toContainText('script');
    await clean();
  }
  await choose(page, attack);
  await expect(message(page)).toContainText('לא קובץ גיבוי');
  await clean();
  expect(await raw(page)).toBe(before);

  await choose(page, backup({ ...theirs, code: { '31-fuse': attack } }));
  await expect(panel(page)).toBeVisible();
  await button(page, 'להחליף את ההתקדמות').click();
  await expect(message(page)).toContainText('הוחלפה');
  await clean();
  await page.goto('./practice/31-fuse/');
  await expect(page.locator('textarea')).toHaveValue(attack);
  await clean();
  await page.goto('./chapters/31-hybrid-search/');
  await expect(page.locator('.editor[data-task="31-fuse"] textarea')).toHaveValue(attack);
  await clean();
});

test('"כל הפרקים" שנבחר מופיע בסיכום', async ({ page }) => {
  await open(page);
  await choose(page, backup({ ...theirs, track: 'all' }));
  await expect(panel(page)).toBeVisible();
  expect((await column(page, '.file')).at(-1)).toBe('כל הפרקים');
});

test('תפקיד עם שם של שדה מובנה לא מוצג', async ({ page }) => {
  await open(page);
  await choose(page, backup({ ...theirs, track: 'constructor' }));
  expect((await column(page, '.file')).at(-1)).toBe('לא נבחר');
  await button(page, 'להחליף את ההתקדמות').click();
  await expect(page.locator('.track')).toBeHidden();
  await expect(page.locator('#map')).toHaveText('1 מתוך 43 פרקים במסלול');
});

test('שמירה שנכשלת: המצב הקודם נשאר, ואפשר לנסות שוב', async ({ page }) => {
  await open(page);
  const before = await raw(page);
  await choose(page, backup(theirs));
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    let failed = false;
    Storage.prototype.setItem = function (key, value) {
      if (failed) return original.call(this, key, value);
      failed = true;
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await button(page, 'להחליף את ההתקדמות').click();
  await expect(message(page)).toContainText('ההתקדמות הקודמת נשארה');
  expect(await raw(page)).toBe(before);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ממשיכים בפרק 31');
  await button(page, 'להחליף את ההתקדמות').click();
  expect(JSON.parse((await raw(page))!)).toEqual(theirs);
});

test('מכסה אמיתית של הדפדפן: קובץ גדול מדי לשמירה לא פוגע במצב הקודם', async ({ page }) => {
  await open(page);
  const before = await raw(page);
  // ממלאים את האחסון של הדומיין, כמו אתר אחר שתפס את המקום.
  await page.evaluate(() => {
    let size = 4_000_000;
    let i = 0;
    while (size > 1000) {
      try {
        localStorage.setItem(`other-${i++}`, 'x'.repeat(size));
      } catch {
        size = Math.floor(size / 2);
      }
    }
  });
  await choose(page, backup({ ...theirs, code: { '31-fuse': 'y'.repeat(200_000) } }));
  await button(page, 'להחליף את ההתקדמות').click();
  await expect(message(page)).toContainText('ההתקדמות הקודמת נשארה');
  expect(await raw(page)).toBe(before);
});

test('נתונים שמורים פגומים: גיבוי כמו שהם, ואפשר לשחזר מקובץ', async ({ page }) => {
  await open(page, '{broken');
  await choose(page, backup(theirs));
  await expect(panel(page)).toContainText('אי אפשר לקרוא את מה ששמור עכשיו');
  expect(await column(page, '.now')).toEqual(Array(6).fill('?'));
  expect((await download(page, 'הורדת גיבוי של המצב הנוכחי')).text).toBe('{broken');
  await expect(message(page)).toContainText('ירד כמו שהוא');
  expect(await raw(page)).toBe('{broken');
  await button(page, 'להחליף את ההתקדמות').click();
  expect(JSON.parse((await raw(page))!)).toEqual(theirs);
  await expect(page.locator('.unsaved')).toBeHidden();
});

for (const width of [375, 1280]) {
  for (const dark of [false, true]) {
    test(`${width}px, ${dark ? 'כהה' : 'בהיר'}: הסיכום נכנס, והכפתורים בגובה 44px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      if (dark) await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      await choose(page, backup(theirs));
      await expect(panel(page)).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBe(0);
      const buttons = await section(page).getByRole('button').all();
      expect(buttons).toHaveLength(5);
      for (const each of buttons) expect((await each.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    });
  }
}
