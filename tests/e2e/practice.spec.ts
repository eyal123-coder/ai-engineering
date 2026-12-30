import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { debug, fuse, ndcg } from '../../src/data/tasks-31';
import { STORAGE_KEY } from '../../src/lib/storage';

const chapter = './chapters/31-hybrid-search/';
const tasks = [
  { task: fuse, title: 'שילוב ציונים עם α', anchor: 'task-fuse' },
  { task: debug, title: 'לתקן קוד שעוזר AI כתב', anchor: 'task-debug' },
  { task: ndcg, title: 'NDCG@k מאפס', anchor: 'task-ndcg' },
];
const practice = (id: string) => `./practice/${id}/`;
const editor = (page: Page) => page.locator('.editor textarea');
const inChapter = (page: Page, id: string) => page.locator(`.editor[data-task="${id}"] textarea`);
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

/** Python מדומה: בדיקה עוברת רק כשבקוד כתוב PASS. את Python האמיתי בודקים ב-tasks.spec.ts. */
async function fakePython(context: BrowserContext) {
  const body = `export const loadPyodide = async () => ({
    runPython() {},
    globals: { get: () => (code, tests) => JSON.stringify({
      kind: 'done', output: '',
      results: JSON.parse(tests).map((t, i) => ({ ...t, passed: code.includes('PASS') || i === 0, got: '[]' })),
    }) },
  });`;
  await context.route('**/pyodide.mjs', (route) =>
    route.fulfill({ body, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }),
  );
}

test('מהפרק לדף התרגול ובחזרה, בכל שלוש המשימות', async ({ page }) => {
  for (const [i, { task, title, anchor }] of tasks.entries()) {
    await page.goto('about:blank');
    await page.goto(`${chapter}#${anchor}`);
    const link = page.locator('.task').filter({ has: page.locator(`#${anchor}`) }).getByRole('link', { name: 'פתיחה במצב תרגול' });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/practice/${task.id}/$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.locator('.place')).toHaveText(`פרק 31, משימה ${i + 1} מתוך 3`, { useInnerText: true });
    await expect(page.locator('.context')).toContainText('איפה פוגשים את זה:');
    await expect(editor(page)).toHaveValue(task.starter);
    await expect(page.getByRole('timer')).toHaveText('15:00');
    await page.getByText('הבדיקות (5)').click();
    await expect(page.locator('.tests li:visible')).toHaveCount(5);
    for (const control of await page.locator('button:visible, .bar a').all()) {
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await page.getByRole('link', { name: 'חזרה ללימוד' }).click();
    await expect(page.locator(`#${anchor}`)).toBeInViewport();
  }
});

test('הרמזים נפתחים אחד אחד במקלדת', async ({ page }) => {
  for (const { task } of tasks) {
    await page.goto(practice(task.id));
    const visible = page.locator('.hint:visible');
    await expect(visible).toHaveCount(0);
    const button = page.locator('.hints button');
    await expect(button).toHaveText('הצגת רמז ראשון');
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(visible).toHaveCount(1);
    await expect(button).toHaveText('עוד רמז');
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(visible).toHaveText([/^רמז 1: \S/, /^רמז 2: \S/, /^רמז 3: \S/]);
    await expect(button).toBeHidden();
    await expect(visible.last()).toBeFocused();
  }
});

test('השעון: עצירה, איפוס והודעת סיום של תרגול', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-30T10:00:00') });
  await page.goto(practice(debug.id));
  const button = (name: string) => page.locator('.timer').getByRole('button', { name, exact: true });
  await button('הפעלת השעון').click();
  await page.clock.fastForward('05:00');
  await expect(page.getByRole('timer')).toHaveText(/^(10:00|09:5\d)$/);
  await button('עצירת השעון').click();
  await button('המשך השעון').click();
  await page.clock.fastForward('11:00');
  await expect(page.locator('.timer .over')).toHaveText('הזמן נגמר. הריצו את הבדיקות ובדקו מה עוד חסר.');
  await button('איפוס').click();
  await expect(page.getByRole('timer')).toHaveText('15:00');
});

test('הקוד משותף עם הפרק, גם בחזרה "אחורה"', async ({ page }) => {
  await page.goto(`${chapter}#task-debug`);
  await inChapter(page, debug.id).fill('from chapter');
  await page.goto(practice(debug.id));
  await expect(editor(page)).toHaveValue('from chapter');
  await editor(page).fill('from practice');
  await page.goBack();
  await expect(inChapter(page, debug.id)).toHaveValue('from practice');
  await expect(inChapter(page, fuse.id)).toHaveValue(fuse.starter);
});

test('דף שחוזר מהזיכרון מתעדכן לפני שמקלידים בו', async ({ page }) => {
  // Playwright לא מפעיל את הזיכרון הזה בכל דפדפן, ולכן האירוע נשלח ביד.
  await page.goto(practice(debug.id));
  await editor(page).fill('old');
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...saved, code: { '31-debug': 'new' } }));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  }, STORAGE_KEY);
  await expect(editor(page)).toHaveValue('new');
});

test('שתי לשוניות: העורך מתעדכן, ומחיקה מחזירה את קוד ההתחלה', async ({ page, context }) => {
  await page.goto(`${chapter}#task-debug`);
  const other = await context.newPage();
  await other.goto(practice(debug.id));
  await editor(other).fill('newer');
  await expect(inChapter(page, debug.id)).toHaveValue('newer');
  await inChapter(page, debug.id).fill('newest');
  await expect(editor(other)).toHaveValue('newest');
  await other.getByRole('button', { name: 'להתחיל מחדש' }).click();
  await other.getByRole('button', { name: 'כן, למחוק' }).click();
  await expect(inChapter(page, debug.id)).toHaveValue(debug.starter);
});

test('אתר אחר באותו דומיין שמנקה את האחסון לא מוחק את הקוד שבעורך', async ({ page }) => {
  await page.goto(practice(debug.id));
  await editor(page).fill('my code');
  // כך נראה האירוע כשלשונית אחרת מנקה הכול: בלי מפתח.
  await page.evaluate((key) => {
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
  }, STORAGE_KEY);
  await expect(editor(page)).toHaveValue('my code');
  await editor(page).press('End');
  await page.keyboard.type('!');
  expect((await stored(page)).code[debug.id]).toContain('!');
});

test('קוד שלא נשמר כי אין מקום לא נמחק כשלשונית אחרת שומרת', async ({ page, context }) => {
  await page.goto(practice(debug.id));
  await editor(page).fill('saved');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await editor(page).fill('unsaved');
  await expect(page.locator('.saving')).toContainText('השמירה בדפדפן לא זמינה');
  const event = page.evaluate(() => new Promise<void>((done) => window.addEventListener('storage', () => done())));
  const other = await context.newPage();
  await other.goto(practice(fuse.id));
  await editor(other).fill('other task');
  await event;
  await expect(editor(page)).toHaveValue('unsaved');
});

test('תוצאות, וסימון "עברה" רק כשכל הבדיקות עוברות', async ({ page, context }) => {
  await fakePython(context);
  await page.goto(practice(debug.id));
  const run = page.getByRole('button', { name: 'הרצת הבדיקות' });
  await editor(page).fill('x = 1');
  await run.click();
  await expect(page.locator('.status')).toHaveText('עברו 1 מתוך 5.');
  await expect(page.locator('.results li')).toHaveCount(5);
  expect((await stored(page)).passed).toBeUndefined();
  await editor(page).fill('PASS');
  await run.click();
  await expect(page.locator('.status')).toHaveText('כל 5 הבדיקות עברו.');
  expect((await stored(page)).passed).toEqual(['31-debug']);
  // מחיקת הקוד לא מוחקת את הסימון.
  await page.getByRole('button', { name: 'להתחיל מחדש' }).click();
  await page.getByRole('button', { name: 'כן, למחוק' }).click();
  await expect(editor(page)).toHaveValue(debug.starter);
  expect(await stored(page)).toEqual({ version: 1, code: {}, passed: ['31-debug'] });
});

for (const kind of ['חסום', 'פגום'] as const) {
  test(`localStorage ${kind}: דף התרגול עובד בלי שמירה`, async ({ page, context }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await fakePython(context);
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
    await page.goto(practice(debug.id));
    await expect(page.locator('.saving')).toContainText('השמירה בדפדפן לא זמינה');
    await editor(page).fill('PASS');
    await page.getByRole('button', { name: 'הרצת הבדיקות' }).click();
    await expect(page.locator('.status')).toHaveText('כל 5 הבדיקות עברו.');
    // גם בלי שמירה, כל מצב זוכר את הקוד שלו עד שסוגרים את הדף.
    await page.locator('.mode').click();
    await expect(editor(page)).toHaveValue(debug.starter);
    await editor(page).fill('interview code');
    await page.locator('.mode').click();
    await expect(editor(page)).toHaveValue('PASS');
    await page.locator('.mode').click();
    await page.getByRole('button', { name: 'להמשיך ממנו' }).click();
    await expect(editor(page)).toHaveValue('interview code');
    if (kind === 'פגום') {
      expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('{broken');
    }
    expect(errors).toEqual([]);
  });
}

const mode = (page: Page) => page.locator('.mode');
const run = (page: Page) => page.getByRole('button', { name: 'הרצת הבדיקות' });
const key = `${debug.id}:interview`;

test('מצב ראיון: בלי רמזים ופרטי בדיקות, והכול חוזר ביציאה', async ({ page, context }) => {
  await fakePython(context);
  await page.goto(practice(debug.id));
  await editor(page).fill('practice code');
  await run(page).click();
  await expect(page.locator('.results li')).toHaveCount(5);
  await page.locator('.hints button').click();
  await page.getByRole('button', { name: 'הפעלת השעון' }).click();

  await mode(page).focus();
  await page.keyboard.press('Enter');
  await expect(mode(page)).toHaveText('יציאה ממצב ראיון');
  await expect(mode(page)).toBeFocused();
  await expect(editor(page)).toHaveValue(debug.starter);
  await expect(page.locator('.place')).toHaveText('מצב ראיון', { useInnerText: true });
  await expect(page.getByRole('heading', { name: 'דברו בקול' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText('15:00');
  await expect(page.getByRole('button', { name: 'הפעלת השעון' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'חזרה ללימוד' })).toBeHidden();
  await expect(page.locator('.hints')).toBeHidden();
  for (const button of await page.locator('button:visible').all()) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }

  /** שום שם, קריאה או תוצאה של בדיקה לא מוצגים. */
  const noDetails = async () => {
    const text = await page.locator('body').innerText();
    for (const { name, call, expected } of debug.tests) {
      for (const detail of [name, call, `expected: ${expected}`]) expect(text).not.toContain(detail);
    }
    await expect(page.locator('.results li')).toHaveCount(0);
  };
  await noDetails();
  await run(page).click();
  await expect(page.locator('.status')).toHaveText('עברו 1 מתוך 5.');
  await noDetails();
  await editor(page).fill('PASS');
  await run(page).click();
  await expect(page.locator('.status')).toHaveText('כל 5 הבדיקות עברו.');
  await noDetails();
  expect(await stored(page)).toEqual({
    version: 1,
    code: { [debug.id]: 'practice code', [key]: 'PASS' },
    passedInterview: [debug.id],
  });

  await mode(page).click();
  await expect(mode(page)).toHaveText('מעבר למצב ראיון');
  await expect(editor(page)).toHaveValue('practice code');
  await expect(page.locator('.status')).toBeEmpty();
  await expect(page.locator('.hint:visible')).toHaveCount(1);
  await expect(page.getByText('הבדיקות (5)')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'דברו בקול' })).toBeHidden();
});

test('רענון באמצע ראיון: קוד התרגול לא נפגע, ואפשר להמשיך, לבטל או להתחיל מחדש', async ({ page }) => {
  await page.goto(practice(debug.id));
  await editor(page).fill('practice code');
  await mode(page).click();
  await editor(page).fill('interview code');
  await page.reload();
  await expect(editor(page)).toHaveValue('practice code');

  const choice = page.getByRole('group', { name: 'קוד מראיון קודם' });
  await mode(page).click();
  await expect(choice.getByRole('button', { name: 'להמשיך ממנו' })).toBeFocused();
  await expect(editor(page)).toHaveValue('practice code');
  await choice.getByRole('button', { name: 'ביטול' }).click();
  await expect(choice).toBeHidden();
  await expect(mode(page)).toBeFocused();
  await expect(mode(page)).toHaveText('מעבר למצב ראיון');

  await mode(page).click();
  await choice.getByRole('button', { name: 'להמשיך ממנו' }).click();
  await expect(editor(page)).toHaveValue('interview code');
  await mode(page).click();
  await mode(page).click();
  await choice.getByRole('button', { name: 'למחוק אותו ולהתחיל מחדש' }).click();
  await expect(choice).toBeHidden();
  await expect(editor(page)).toHaveValue(debug.starter);
  expect((await stored(page)).code).toEqual({ [debug.id]: 'practice code' });

  // הפרק מציג רק את קוד התרגול.
  await editor(page).fill('second interview');
  await page.goto(`${chapter}#task-debug`);
  await expect(inChapter(page, debug.id)).toHaveValue('practice code');
});

test('בראיון, "להתחיל מחדש" ולשונית אחרת לא נוגעים בקוד הלא נכון', async ({ page, context }) => {
  await page.goto(practice(debug.id));
  await editor(page).fill('practice code');
  await mode(page).click();
  await editor(page).fill('interview code');
  const other = await context.newPage();
  await other.goto(practice(debug.id));
  await editor(other).fill('newer practice');
  await expect(editor(page)).toHaveValue('interview code');
  await page.getByRole('button', { name: 'להתחיל מחדש' }).click();
  await page.getByRole('button', { name: 'כן, למחוק' }).click();
  await expect(editor(page)).toHaveValue(debug.starter);
  await mode(page).click();
  await expect(editor(page)).toHaveValue('newer practice');
});

test('תוצאה של הרצה מהתרגול לא מוצגת אחרי המעבר לראיון', async ({ page, context }) => {
  await fakePython(context);
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await context.route('**/pyodide.mjs', async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto(practice(debug.id));
  await run(page).click();
  await expect(page.locator('.status')).toHaveText(/^טוען Python/);
  await mode(page).click();
  release();
  await expect(run(page)).not.toHaveAttribute('aria-disabled');
  await expect(page.locator('.status')).toBeEmpty();
  await expect(page.locator('.results')).toBeEmpty();
});

test('ראיון בלי Python: מעתיקים רק את הקוד', async ({ page, context, browserName }) => {
  await context.route('**/cdn.jsdelivr.net/**', (route) => route.abort());
  await page.goto(practice(debug.id));
  await mode(page).click();
  await editor(page).fill('x = 1');
  await run(page).click();
  await expect(page.locator('.status')).toHaveText(
    'Python לא נטען בדפדפן. נסו שוב, או העתיקו את הקוד והריצו במחשב.',
  );
  await expect(page.getByRole('button', { name: 'העתקת הקוד והבדיקות' })).toHaveCount(0);
  const copy = page.getByRole('button', { name: 'העתקת הקוד', exact: true });
  await expect(copy).toBeVisible();
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await copy.click();
    await expect(page.getByRole('button', { name: 'הועתק' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('x = 1');
  }
});

for (const width of [375, 1280]) {
  for (const dark of [false, true]) {
    test(`${width}px, ${dark ? 'כהה' : 'בהיר'}: אין גלילה לרוחב, והקוד לצד ההוראות רק במחשב`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const { task } of tasks) {
        await page.goto(practice(task.id));
        if (dark) await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
        for (let i = 0; i < 3; i++) await page.locator('.hints button').click();
        await page.getByText('הבדיקות (5)').click();
        const overflow = () =>
          page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(await overflow()).toBe(0);
        const text = (await page.locator('.instructions').boundingBox())!;
        const code = (await page.locator('.code').boundingBox())!;
        expect(code.y === text.y).toBe(width === 1280);
        if (width === 1280) expect(code.x).toBeLessThan(text.x);
        await mode(page).click();
        expect(await overflow()).toBe(0);
        await editor(page).fill('x');
        await mode(page).click();
        await mode(page).click();
        await expect(page.locator('.choice')).toBeVisible();
        expect(await overflow()).toBe(0);
      }
    });
  }
}

test.describe('בלי JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('ההוראות, הקוד והרמזים מוצגים, בלי כפתורים שלא עובדים', async ({ page }) => {
    for (const { task } of tasks) {
      await page.goto(practice(task.id));
      await expect(editor(page)).toHaveValue(task.starter);
      await expect(page.locator('button:visible')).toHaveCount(0);
      await expect(page.getByText('קצבו לעצמכם 15 דקות')).toBeVisible();
      await expect(page.locator('.hints details')).toHaveCount(3);
      await expect(page.locator('.hints details p:visible')).toHaveCount(0);
      await page.getByText('רמז 1', { exact: true }).click();
      await expect(page.locator('.hints details p:visible')).toHaveCount(1);
    }
  });
});
