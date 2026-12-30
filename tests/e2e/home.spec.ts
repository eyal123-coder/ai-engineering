import { expect, test, type Page } from '@playwright/test';
import { chapters, choices, core } from '../../src/lib/curriculum';
import { STORAGE_KEY } from '../../src/lib/storage';

const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
const cells = (page: Page) => page.locator('[data-chapter]:visible');
const left = (page: Page) => page.locator('.left li:visible');
const hero = (page: Page) => page.locator('.hero');

/** פותח את דף הבית עם נתונים שמורים. */
async function open(page: Page, saved: object) {
  await page.goto('./toc/');
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key!, value!),
    [STORAGE_KEY, JSON.stringify({ version: 1, code: {}, ...saved })],
  );
  await page.goto('./');
}
const middle = { chapters: { 31: { done: ['why', 'bm25'], step: 'rrf' } }, current: 31 };

async function checkNewUser(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('הנדסת בינה מלאכותית');
  await expect(hero(page).getByRole('link', { name: 'להתחיל ללמוד' })).toHaveAttribute('href', /31-hybrid-search\/$/);
  await expect(hero(page).getByRole('link', { name: 'לתוכן העניינים' })).toBeVisible();
  await expect(page.locator('.bar')).toBeHidden();
  await expect(cells(page)).toHaveCount(43);
  await expect(page.locator('.part:visible')).toHaveCount(12);
  await expect(page.locator('.which')).toHaveText('AI Engineer, המסלול המומלץ.');
  await expect(page.getByRole('link', { name: 'לשינוי התפקיד' })).toHaveAttribute('href', /\/toc\/$/);
  await expect(page.locator('.track')).toBeHidden();
  await expect(page.locator('.check:visible')).toHaveCount(0);
  await expect(page.locator('.map a.cell')).toHaveCount(1);
  await expect(page.getByText('פרקים בלי קישור טרם נכתבו.')).toBeVisible();
  await expect(left(page)).toHaveCount(4);
}

test('משתמש חדש', async ({ page }) => {
  await page.goto('./');
  await checkNewUser(page);
  await expect(page.locator('#map')).toHaveText('0 מתוך 43 פרקים במסלול');
  await expect(page.locator('.outside')).toBeHidden();
  // ברירת המחדל לא נשמרת כבחירה.
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
  await expect(page.locator('.unsaved')).toBeHidden();
  await hero(page).getByRole('link', { name: 'להתחיל ללמוד' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^פרק 31/);
});

test('ממשיכים מהצעד שבו עצרו, גם אחרי חזרה "אחורה"', async ({ page }) => {
  await open(page, middle);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ממשיכים בפרק 31');
  await expect(hero(page).locator('.text')).toContainText('עצרתם בצעד 3 מתוך 7: מיזוג עם RRF.');
  expect(await page.locator('.bar span').evaluateAll((all) => all.map(({ className }) => className))).toEqual([
    'done', 'done', 'now', '', '', '', '',
  ]);
  await expect(page.locator('[data-chapter="31"]')).toHaveText(/הפרק הנוכחי/);
  await hero(page).getByRole('link', { name: 'להמשיך ללמוד' }).click();
  await expect(page.locator('.step.current')).toHaveAttribute('id', 'rrf');
  // replace לא מוסיף להיסטוריה, ולכן "אחורה" חוזר ישר לדף הבית ולא עובר דרך צעד 3.
  await page.evaluate(() => location.replace('#rerank'));
  await expect(page.locator('.step.current')).toHaveAttribute('id', 'rerank');
  await page.goBack();
  await expect(hero(page).locator('.text')).toContainText('עצרתם בצעד 4 מתוך 7: Reranking.');
});

test('פרק שהסתיים: סימן, טקסט ומספר', async ({ page }) => {
  await open(page, { chapters: { 31: { done: ['why'], step: 'interview', finished: '2026-12-30' } }, current: 31 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('סיימתם את פרק 31');
  await expect(hero(page).getByRole('link', { name: 'לחזור על הפרק' })).toBeVisible();
  await expect(page.locator('#map')).toHaveText('1 מתוך 43 פרקים במסלול');
  const cell = page.locator('[data-chapter="31"]');
  await expect(cell.locator('.check')).toBeVisible();
  await expect(cell.getByRole('link')).toHaveAccessibleName(/^31\s*: Hybrid Search.*הושלם, הפרק הנוכחי$/);
  await expect(cell.locator('.cell')).toHaveCSS('background-color', 'rgb(255, 208, 46)');
});

test('המפה לפי כל תפקיד', async ({ page }) => {
  for (const { id, title, extra } of choices) {
    await open(page, { track: id });
    const expected = chapters.map(({ number }) => number).filter((n) => core.includes(n) || extra.includes(n));
    expect(await cells(page).evaluateAll((all) => all.map((li) => Number((li as HTMLElement).dataset.chapter)))).toEqual(
      expected,
    );
    await expect(page.locator('#map')).toHaveText(`0 מתוך ${expected.length} פרקים במסלול`);
    await expect(page.locator('.track')).toHaveText(id === 'core' ? title : `מסלול ${title}`);
    await expect(page.locator('.which')).toHaveText(id === 'core' ? 'הליבה בלבד.' : `מסלול ${title}.`);
    for (const part of await page.locator('.part:visible').all()) expect(await part.locator('li:visible').count()).toBeGreaterThan(0);
  }
  await open(page, { track: 'all' });
  await expect(cells(page)).toHaveCount(63);
  await expect(page.locator('#map')).toHaveText('0 מתוך 63 פרקים');
  await expect(page.locator('.which')).toHaveText('כל הפרקים.');
  await expect(page.locator('.track')).toBeHidden();
  await open(page, { track: 'gone' });
  await expect(cells(page)).toHaveCount(43);
  await expect(page.locator('.which')).toHaveText('AI Engineer, המסלול המומלץ.');
});

test('שינוי התפקיד מדף הבית לא מוחק התקדמות', async ({ page }) => {
  await open(page, { ...middle, passed: ['31-fuse'] });
  await page.getByRole('link', { name: 'לשינוי התפקיד' }).click();
  await page.getByRole('radio', { name: 'Data Scientist' }).check();
  await page.goto('./');
  await expect(page.locator('#map')).toHaveText('0 מתוך 44 פרקים במסלול');
  await expect(page.locator('.track')).toHaveText('מסלול Data Scientist');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ממשיכים בפרק 31');
  expect(await stored(page)).toEqual({ version: 1, code: {}, ...middle, passed: ['31-fuse'], track: 'data-scientist' });
});

test('פרק שהסתיים מחוץ למסלול מוזכר בשורה נפרדת', async ({ page }) => {
  await open(page, { chapters: { 31: { done: [], finished: '2026-12-30' } }, current: 31 });
  await expect(page.locator('.outside')).toBeHidden();
  // הפרק המוכן היחיד הוא בליבה ושייך לכל מסלול, ולכן הבדיקה מוציאה אותו מהמסלולים.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('[data-chapter="31"]')!.dataset.choices = '';
    document.dispatchEvent(new Event('progress-replaced'));
  });
  await expect(page.locator('#map')).toHaveText('0 מתוך 42 פרקים במסלול');
  await expect(page.locator('.outside')).toHaveText('ועוד פרק אחד שסיימתם מחוץ למסלול.');
});

test('"מה נשאר לתרגל": תרגול, ראיון, סימולציה והכול הושלם', async ({ page }) => {
  // passed הוא גם הסימון הישן, מלפני ההפרדה בין תרגול לראיון.
  await open(page, { ...middle, passed: ['31-fuse', '31-debug'], passedInterview: ['31-debug'] });
  await expect(left(page)).toHaveCount(3);
  const fuse = page.locator('[data-task="31-fuse"]');
  await expect(fuse.locator('.note')).toHaveText('עברה בתרגול, נסו בראיון');
  await expect(page.locator('[data-task="31-debug"]')).toBeHidden();
  await expect(page.locator('[data-task="31-ndcg"] .note')).toHaveText('פרק 31, משימת קוד 3');
  await expect(hero(page).getByRole('link', { name: 'לתרגל קוד' })).toHaveAttribute('href', /\/practice\/31-ndcg\/$/);
  await fuse.getByRole('link').click();
  await expect(page).toHaveURL(/\/practice\/31-fuse\/$/);

  await page.goto('./');
  await page.locator('[data-rubric="31-design"]').getByRole('link').click();
  await expect(page.locator('.step:visible .rubric[data-rubric="31-design"]')).toHaveCount(1);

  const ids = ['31-fuse', '31-debug', '31-ndcg'];
  await open(page, { ...middle, passedInterview: ids, rubric: { '31-design': ['cost'] } });
  await expect(left(page)).toHaveCount(0);
  await expect(page.getByText('סיימתם את כל התרגול שמוכן כרגע.')).toBeVisible();
});

test('הדף מתעדכן כשלומדים בלשונית אחרת', async ({ page, context }) => {
  await open(page, middle);
  const other = await context.newPage();
  await other.goto('./chapters/31-hybrid-search/#hebrew');
  await expect(hero(page).locator('.text')).toContainText('עצרתם בצעד 5 מתוך 7');
});

test('מפתחות של אתרים אחרים באותו דומיין לא משתנים, וכל מפתח שלנו מתחיל בשם הפרויקט', async ({ page }) => {
  const others = { 'other-site': 'x', progress: '{"version":1}', theme: 'dark' };
  await page.goto('./toc/');
  await page.evaluate((entries) => Object.entries(entries).forEach(([k, v]) => localStorage.setItem(k, v)), others);
  // עוברים בכל המקומות ששומרים או מוחקים.
  await page.getByRole('radio', { name: 'AI Engineer' }).check();
  await page.goto('./chapters/31-hybrid-search/#interview');
  await page.getByRole('button', { name: 'סיימתי את הפרק' }).click();
  await page.getByText('המחוון: פתחו רק אחרי שסיימתם').click();
  await page.locator('.rubric').getByRole('checkbox').first().check();
  await page.goto('./practice/31-debug/');
  for (let i = 0; i < 2; i++) {
    await page.locator('textarea').fill('mine');
    await page.getByRole('button', { name: 'להתחיל מחדש' }).click();
    await page.getByRole('button', { name: 'כן, למחוק' }).click();
    await page.locator('.mode').click();
  }
  await page.goto('./');
  const saved = await page.evaluate(() => ({ ...localStorage }));
  expect(saved).toMatchObject(others);
  const ours = Object.keys(saved).filter((key) => !(key in others));
  expect(ours).toEqual([STORAGE_KEY]);
  for (const key of ours) expect(key).toMatch(/^ai-engineering/);
  expect((await stored(page)).chapters[31].finished).toBeTruthy();
});

for (const kind of ['חסום', 'פגום'] as const) {
  test(`localStorage ${kind}: מוצג הדף של משתמש חדש, עם הודעה`, async ({ page }) => {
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
    await page.goto('./');
    await checkNewUser(page);
    await expect(page.locator('.unsaved')).toContainText('השמירה בדפדפן לא זמינה');
    await expect(page.locator('.review')).toBeHidden();
    await expect(page.locator('.backup')).toBeVisible({ visible: kind === 'פגום' });
    if (kind === 'פגום') {
      expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('{broken');
    }
    expect(errors).toEqual([]);
  });
}

for (const width of [375, 1280]) {
  for (const dark of [false, true]) {
    test(`${width}px, ${dark ? 'כהה' : 'בהיר'}: אין גלילה לרוחב, ואזורי לחיצה של 44px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const saved of [{}, { ...middle, track: 'model-development' }]) {
        await open(page, saved);
        if (dark) await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
        for (const link of await page.locator('.links a, .choose a, .left a:visible').all()) {
          expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        }
        // הלחיצה תופסת גם 6px מעל הריבוע, כי האזור גדול ממנו.
        const cell = (await page.locator('a.cell').boundingBox())!;
        const area = await page.locator('a.cell').evaluate((element) => {
          const { width: w, height: h } = getComputedStyle(element, '::after');
          return [parseFloat(w), parseFloat(h)];
        });
        expect(Math.min(...area)).toBeGreaterThanOrEqual(44);
        await page.locator('a.cell').scrollIntoViewIfNeeded();
        const top = (await page.locator('a.cell').boundingBox())!;
        const hit = await page.evaluate(
          ([x, y]) => document.elementFromPoint(x!, y!)?.className,
          [top.x + cell.width / 2, top.y - 6],
        );
        expect(hit).toContain('cell');
      }
    });
  }
}

test.describe('בלי JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('הדף של משתמש חדש, עם כל הקישורים', async ({ page }) => {
    await page.goto('./');
    await checkNewUser(page);
    await expect(page.locator('#map')).toHaveText('43 פרקים במסלול');
    await expect(page.locator('.backup')).toBeHidden();
    await expect(page.locator('.review')).toBeHidden();
  });
});
