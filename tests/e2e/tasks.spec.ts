import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { debug, fuse, ndcg } from '../../src/data/tasks-31';
import { STORAGE_KEY } from '../../src/lib/storage';

const path = './chapters/31-hybrid-search/';
const tasks = [
  { anchor: 'task-fuse', file: 'fuse', task: fuse, failing: 5 },
  { anchor: 'task-debug', file: 'debug', task: debug, failing: 4 },
  { anchor: 'task-ndcg', file: 'ndcg', task: ndcg, failing: 5 },
];
const cdn = '**/cdn.jsdelivr.net/**';

const box = (page: Page, anchor: string) => page.locator('.task').filter({ has: page.locator(`#${anchor}`) });
const run = (root: Locator) => root.getByRole('button', { name: 'הרצת הבדיקות' });
const status = (root: Locator) => root.locator('.status');

async function open(page: Page, anchor: string) {
  // כתובת עם # בלבד לא טוענת את הדף מחדש, ולכן עוברים דרך דף ריק.
  await page.goto('about:blank');
  await page.goto(`${path}#${anchor}`);
  return box(page, anchor);
}

test.describe('Python אמיתי', () => {
  test.setTimeout(170_000);

  /**
   * פותח משימה ומריץ קוד. אם Python לא נטען בגלל הרשת, מנסה שוב עד פעמיים.
   * רק תקלת טעינה מפעילה ניסיון נוסף: קוד או בדיקה שגויים נכשלים מיד.
   */
  async function firstRun(page: Page, anchor: string, code: string) {
    for (let attempt = 0; ; attempt++) {
      const root = await open(page, anchor);
      await root.locator('textarea').fill(code);
      await run(root).click();
      try {
        await expect(status(root)).toHaveText(/עברו|נעצר|הקוד לא נטען|קרס|Python לא נטען/, { timeout: 45_000 });
        if (!(await status(root).textContent())!.includes('Python לא נטען')) return root;
      } catch (error) {
        if (attempt === 2) throw error;
      }
      if (attempt === 2) throw new Error('Python לא נטען בשלושה ניסיונות');
    }
  }

  test('קוד ההתחלה נכשל, הפתרון עובר, ושגיאות ופלט מוצגים', async ({ page }) => {
    await firstRun(page, 'task-fuse', fuse.starter);
    for (const { anchor, file, task, failing } of tasks) {
      await page.evaluate((id) => (location.hash = id), anchor);
      const root = box(page, anchor);
      await root.locator('textarea').fill(task.starter);
      await run(root).click();
      await expect(status(root)).toHaveText(`עברו ${5 - failing} מתוך 5.`);
      await expect(root.locator('.results li')).toHaveCount(5);
      await expect(root.locator('.results .failed')).toHaveText(Array(failing).fill('נכשל'));

      await root.locator('textarea').fill(readFileSync(`tests/solutions/31/${file}.py`, 'utf8'));
      await run(root).click();
      await expect(status(root)).toHaveText('כל 5 הבדיקות עברו.');
      await expect(root.locator('.results .passed')).toHaveText(Array(5).fill('עבר'));
    }
    const { passed } = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
    expect(passed).toEqual(['31-fuse', '31-debug', '31-ndcg']);

    const root = box(page, 'task-ndcg');
    await root.locator('textarea').fill('def ndcg_at_k(results, relevance, k)\n    pass');
    await run(root).click();
    await expect(status(root)).toHaveText('הקוד לא נטען, ולכן הבדיקות לא רצו:');
    await expect(root.locator('.results')).toContainText('SyntaxError');

    await root.locator('textarea').fill('def ndcg_at_k(results, relevance, k):\n    print("<b>k</b>", k)\n    return results[99]');
    await run(root).click();
    await expect(status(root)).toHaveText('עברו 0 מתוך 5.');
    await expect(root.locator('.results li').first()).toContainText('IndexError: list index out of range (line 3)');
    await expect(root.locator('.results')).toContainText('<b>k</b> 2');
  });

  test('ראיון: שגיאת תחביר ו-print מוצגים, ושגיאה בתוך בדיקה לא', async ({ page }) => {
    const editor = page.locator('.editor');
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.goto('./practice/31-ndcg/');
      await page.evaluate((key) => localStorage.removeItem(key), STORAGE_KEY);
      await page.reload();
      await page.locator('.mode').click();
      await editor.locator('textarea').fill('def ndcg_at_k(results, relevance, k)\n    pass');
      await run(editor).click();
      await expect(status(editor)).toHaveText(/הקוד לא נטען|Python לא נטען/, { timeout: 45_000 });
      if (!(await status(editor).textContent())!.includes('Python לא נטען')) break;
    }
    await expect(editor.locator('.results')).toContainText('SyntaxError');
    await editor.locator('textarea').fill('def ndcg_at_k(results, relevance, k):\n    print("mine")\n    return results[99]');
    await run(editor).click();
    await expect(status(editor)).toHaveText('עברו 0 מתוך 5.');
    await expect(editor.locator('.results')).toContainText('mine');
    await expect(editor.locator('.results')).not.toContainText('IndexError');
  });

  test('8 השניות נספרות רק מתחילת ההרצה, ולולאה אינסופית נעצרת', async ({ page }) => {
    // טעינה שנמשכת יותר מ-8 שניות לא נחשבת הרצה ארוכה.
    await page.route('**/pyodide.mjs', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 9_000));
      await route.continue();
    });
    const solution = readFileSync('tests/solutions/31/fuse.py', 'utf8');
    const start = Date.now();
    const root = await firstRun(page, 'task-fuse', solution);
    expect(Date.now() - start).toBeGreaterThan(9_000);
    await expect(status(root)).toHaveText('כל 5 הבדיקות עברו.');

    await root.locator('textarea').fill('while True:\n    pass');
    const loop = Date.now();
    await run(root).click();
    await expect(status(root)).toHaveText('מריץ את הבדיקות…');
    await expect(status(root)).toHaveText(/^הקוד רץ יותר מ־8 שניות ונעצר/, { timeout: 12_000 });
    expect(Date.now() - loop).toBeGreaterThan(7_500);
    await expect(run(root)).not.toHaveAttribute('aria-disabled');
    // אחרי העצירה Python נטען מחדש, ואפשר להריץ שוב.
    await page.unroute('**/pyodide.mjs');
    await firstRun(page, 'task-fuse', solution);
    await expect(status(root)).toHaveText('כל 5 הבדיקות עברו.');
  });
});

test('Python נטען רק בלחיצה. כשהוא חסום, יש הודעה, העתקה וניסיון נוסף', async ({ page, context, browserName }) => {
  let requests = 0;
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await context.route(cdn, async (route) => {
    requests++;
    await gate;
    await route.abort();
  });
  const root = await open(page, 'task-debug');
  await root.locator('textarea').fill('x = 1');
  expect(requests).toBe(0);
  await run(root).click();
  await expect(status(root)).toHaveText('טוען Python. ההרצה הראשונה יכולה לקחת חצי דקה ואפילו יותר.');
  await expect(page.locator('.run[aria-disabled="true"]')).toHaveCount(3);
  release();
  await expect(status(root)).toHaveText(/^Python לא נטען בדפדפן/);
  await expect(page.locator('.run[aria-disabled]')).toHaveCount(0);
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await root.getByRole('button', { name: 'העתקת הקוד והבדיקות' }).click();
    await expect(root.getByRole('button', { name: 'הועתק' })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/^x = 1\n/);
    for (const { call } of debug.tests) expect(copied).toContain(call);
  }
  await run(root).click();
  await expect(status(root)).toHaveText(/^Python לא נטען בדפדפן/);
  expect(requests).toBeGreaterThanOrEqual(2);
});

test('הקוד נשמר, ו"להתחיל מחדש" מוחק רק אחרי אישור', async ({ page }) => {
  let root = await open(page, 'task-fuse');
  const reset = () => root.getByRole('button', { name: 'להתחיל מחדש' });
  const confirm = () => root.getByRole('group', { name: 'אישור מחיקה' });
  await expect(root.locator('textarea')).toHaveValue(fuse.starter);
  await reset().click();
  await expect(confirm()).toBeHidden();

  await root.locator('textarea').fill('my code');
  await box(page, 'task-ndcg').locator('textarea').evaluate((el: HTMLTextAreaElement) => {
    el.value = 'other';
    el.dispatchEvent(new Event('input'));
  });
  root = await open(page, 'task-fuse');
  await expect(root.locator('textarea')).toHaveValue('my code');

  await reset().click();
  await expect(root.getByRole('button', { name: 'ביטול' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(confirm()).toBeHidden();
  await expect(reset()).toBeFocused();
  await expect(root.locator('textarea')).toHaveValue('my code');

  await reset().click();
  await root.getByRole('button', { name: 'כן, למחוק' }).click();
  await expect(root.locator('textarea')).toHaveValue(fuse.starter);
  root = await open(page, 'task-fuse');
  await expect(root.locator('textarea')).toHaveValue(fuse.starter);
  // המחיקה לא נוגעת במשימות אחרות.
  await expect(box(page, 'task-ndcg').locator('textarea')).toHaveValue('other');
});

for (const kind of ['חסום', 'פגום'] as const) {
  test(`localStorage ${kind}: העורך עובד בלי שמירה`, async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.addInitScript(
      ([key, blocked]) => {
        if (blocked) {
          Object.defineProperty(window, 'localStorage', {
            get() {
              throw new DOMException('blocked', 'SecurityError');
            },
          });
        } else if (location.protocol !== 'about:') localStorage.setItem(key, '{broken');
      },
      [STORAGE_KEY, kind === 'חסום'] as const,
    );
    const root = await open(page, 'task-fuse');
    await expect(root.locator('.saving')).toContainText('השמירה בדפדפן לא זמינה');
    await root.locator('textarea').fill('my code');
    await root.getByRole('button', { name: 'להתחיל מחדש' }).click();
    await root.getByRole('button', { name: 'כן, למחוק' }).click();
    await expect(root.locator('textarea')).toHaveValue(fuse.starter);
    if (kind === 'פגום') {
      expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('{broken');
    }
    expect(errors).toEqual([]);
  });
}

test('העורך במקלדת: הזחה, שורה חדשה, ביטול פעולה ויציאה', async ({ page }) => {
  const root = await open(page, 'task-fuse');
  const editor = root.locator('textarea');
  await editor.fill('');
  await page.keyboard.type('def f():');
  await page.keyboard.press('Enter');
  await page.keyboard.type('x = 1');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(editor).toHaveValue('def f():\n    x = 1\n        ');
  await page.keyboard.press('ControlOrMeta+z');
  // כל דפדפן מבטל מספר אחר של צעדים, אבל ההיסטוריה נשמרת.
  await expect(editor).not.toHaveValue('def f():\n    x = 1\n        ');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await expect(editor).not.toBeFocused();
  await editor.focus();
  await expect(editor).toHaveCSS('outline-style', 'solid');
});

test('קישורים מהבדיקה העצמית, הבדיקות גלויות וגובה הכפתורים', async ({ page }) => {
  for (const [i, name] of ['שילוב ציונים', 'תיקון קוד', 'מימוש NDCG'].entries()) {
    const { anchor, task } = tasks[i]!;
    await page.goto('about:blank');
    await page.goto(path);
    await page.getByText('בדיקה עצמית: אפשר לדלג?').click();
    await page.getByRole('link', { name, exact: true }).click();
    const root = box(page, anchor);
    await expect(page.locator(`#${anchor}`)).toBeFocused();
    await expect(page.locator(`#${anchor}`)).toBeInViewport();
    await expect(root.locator('.context')).toContainText('איפה פוגשים את זה:');
    await root.getByText('הבדיקות (5)').click();
    await expect(root.locator('.tests li')).toHaveCount(5);
    await expect(root.locator('.tests pre').first()).toHaveText(`${task.tests[0]!.call}\n== ${task.tests[0]!.expected}`);
    for (const button of await root.locator('button:visible').all()) {
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  }
});

test.describe('בלי JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('הקוד והבדיקות מוצגים, בלי כפתורים שלא עובדים', async ({ page }) => {
    await page.goto(path);
    for (const { anchor, task } of tasks) {
      const root = box(page, anchor);
      await expect(root.locator('textarea')).toHaveValue(task.starter);
      await expect(root.locator('button:visible')).toHaveCount(0);
      await expect(root.locator('.static')).toBeVisible();
      await root.getByText('הבדיקות (5)').click();
      await expect(root.locator('.tests li:visible')).toHaveCount(5);
    }
  });
});
