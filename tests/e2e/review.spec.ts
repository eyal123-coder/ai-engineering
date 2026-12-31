import { expect, test, type Page } from '@playwright/test';
import { questions as everyQuestion, reviewQuestions as questions } from '../../src/data/questions';
import { STORAGE_KEY } from '../../src/lib/storage';

const review = (page: Page) => page.locator('.review');
const status = (page: Page) => page.locator('.review .status');
const asked = (page: Page) => page.locator('.ask:visible');
const button = (page: Page, name: string) => review(page).getByRole('button', { name, exact: true });
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
const day = (page: Page, date: string) => page.clock.setFixedTime(new Date(`${date}T10:00`));

async function open(page: Page, saved: object) {
  await page.goto('./toc/');
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key!, value!),
    [STORAGE_KEY, JSON.stringify({ version: 1, code: {}, ...saved })],
  );
  await page.goto('./');
}
const finished = { chapters: { 31: { done: [], step: 'interview', finished: '2026-12-30' } }, current: 31 };

async function answer(page: Page, name: 'ידעתי' | 'לא ידעתי') {
  await button(page, 'הצגת התשובה').click();
  await button(page, name).click();
}

test('מסיום הפרק ועד סוף החזרה של היום', async ({ page }) => {
  await day(page, '2026-12-30');
  await page.goto('./');
  await expect(status(page)).toHaveText(/^שאלות מפרק שסיימתם יופיעו כאן/);
  await page.goto('./chapters/31-hybrid-search/#interview');
  await page.getByRole('button', { name: 'סיימתי את הפרק' }).click();
  await page.goto('./');
  await expect(status(page)).toHaveText('אין שאלות להיום. החזרה הבאה ב־31 בדצמבר 2026.');
  await expect(page.locator('.review .card')).toBeHidden();

  await day(page, '2026-12-31');
  await page.reload();
  await expect(status(page)).toHaveText('שאלה 1 מתוך 6');
  await expect(asked(page)).toHaveText(questions[0]!.title);
  await expect(page.locator('.answer:visible')).toHaveCount(0);
  await expect(button(page, 'ידעתי')).toBeHidden();
  await button(page, 'הצגת התשובה').click();
  await expect(page.locator('.answer:visible')).toContainText('הם לא באותה סקאלה');
  await button(page, 'ידעתי').click();
  await expect(asked(page)).toHaveText(questions[1]!.title);
  await expect(page.locator('.answer:visible')).toHaveCount(0);
  await answer(page, 'לא ידעתי');
  expect((await stored(page)).review).toEqual({
    [questions[0]!.id]: { days: 3, due: '2027-01-03' },
    [questions[1]!.id]: { days: 1, due: '2027-01-01' },
  });

  await page.reload();
  await expect(status(page)).toHaveText('שאלה 1 מתוך 4');
  await expect(asked(page)).toHaveText(questions[2]!.title);
  for (let i = 0; i < 3; i++) await answer(page, 'ידעתי');
  await expect(status(page)).toHaveText('שאלה 4 מתוך 4');
  await answer(page, 'לא ידעתי');
  await expect(status(page)).toHaveText('סיימתם להיום. ידעתם 3 מתוך 4. מה שלא ידעתם יחזור מחר.');
  await expect(status(page)).toBeFocused();
  await expect(page.locator('.review .card')).toBeHidden();

  await day(page, '2027-01-01');
  await page.reload();
  await expect(status(page)).toHaveText('שאלה 1 מתוך 2');
});

test('באיחור התאריך הבא נספר מהיום, ואחרי 30 יום ממשיכים כל 30', async ({ page }) => {
  await day(page, '2027-02-20');
  const later = Object.fromEntries(questions.map(({ id }) => [id, { days: 3, due: '2027-06-01' }]));
  await open(page, {
    ...finished,
    review: { ...later, [questions[4]!.id]: { days: 7, due: '2027-01-10' }, [questions[1]!.id]: { days: 30, due: '2027-02-01' } },
  });
  // מה שמחכה יותר זמן מופיע ראשון.
  await expect(asked(page)).toHaveText(questions[4]!.title);
  await answer(page, 'ידעתי');
  await answer(page, 'ידעתי');
  await expect(status(page)).toHaveText('סיימתם להיום. ידעתם 2 מתוך 2.');
  const { review: saved } = await stored(page);
  expect(saved[questions[4]!.id]).toEqual({ days: 14, due: '2027-03-06' });
  expect(saved[questions[1]!.id]).toEqual({ days: 30, due: '2027-03-22' });
});

test('"ביטול הסיום" מסתיר את השאלות ושומר את ההתקדמות, וסיום חוזר ממשיך', async ({ page }) => {
  await day(page, '2027-01-05');
  // כולל שאלה שכבר לא קיימת באתר: גם היא לא נמחקת.
  const saved = {
    ...Object.fromEntries(questions.map(({ id }) => [id, { days: 14, due: '2027-01-19' }])),
    [questions[3]!.id]: { days: 7, due: '2027-01-04' },
    '31-removed': { days: 3, due: '2027-01-01' },
  };
  await open(page, { ...finished, review: saved });
  await expect(status(page)).toHaveText('שאלה 1 מתוך 1');

  await page.goto('./chapters/31-hybrid-search/#interview');
  await page.getByRole('button', { name: 'ביטול הסיום' }).click();
  await page.goto('./');
  await expect(status(page)).toHaveText(/^שאלות מפרק שסיימתם יופיעו כאן/);
  await expect(page.locator('.review .card')).toBeHidden();
  expect((await stored(page)).review).toEqual(saved);

  await page.goto('./chapters/31-hybrid-search/#interview');
  await page.getByRole('button', { name: 'סיימתי את הפרק' }).click();
  await page.goto('./');
  await expect(status(page)).toHaveText('שאלה 1 מתוך 1');
  await expect(asked(page)).toHaveText(questions[3]!.title);
  await answer(page, 'ידעתי');
  expect((await stored(page)).review).toEqual({ ...saved, [questions[3]!.id]: { days: 14, due: '2027-01-19' } });
});

test('מקלדת: הפוקוס עובר לתשובה, ואז לשאלה הבאה', async ({ page }) => {
  await day(page, '2026-12-31');
  await open(page, finished);
  await button(page, 'הצגת התשובה').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.answer:visible')).toBeFocused();
  await button(page, 'ידעתי').focus();
  await page.keyboard.press('Enter');
  await expect(asked(page)).toBeFocused();
  await expect(asked(page)).toHaveText(questions[1]!.title);
});

test('מענה בלשונית אחת מתעדכן בשנייה, ותשובה פתוחה לא נסגרת', async ({ page, context }) => {
  await open(page, finished);
  const other = await context.newPage();
  for (const tab of [page, other]) await day(tab, '2026-12-31');
  await other.goto('./');
  await page.reload();
  await expect(status(page)).toHaveText('שאלה 1 מתוך 6');
  await button(page, 'הצגת התשובה').click();
  await answer(other, 'ידעתי');
  await expect(asked(page)).toHaveText(questions[1]!.title);
  await button(page, 'הצגת התשובה').click();
  // שינוי שלא קשור לשאלה הזאת.
  await other.goto('./chapters/31-hybrid-search/#rrf');
  await expect(page.locator('.hero .bar .now')).toHaveCount(0);
  await expect(page.locator('.answer:visible')).toHaveCount(1);
  await expect(asked(page)).toHaveText(questions[1]!.title);
});

test('שמירה שנכשלת באמצע: יש הודעה, והשאלה נשארת', async ({ page }) => {
  await day(page, '2026-12-31');
  await open(page, finished);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await answer(page, 'ידעתי');
  await expect(page.locator('.failed')).toHaveText(/^התשובה לא נשמרה/);
  await expect(status(page)).toHaveText('שאלה 1 מתוך 6');
  await expect(asked(page)).toHaveText(questions[0]!.title);
});

test('רשומת חזרה פגומה נחשבת כשאלה חדשה', async ({ page }) => {
  await day(page, '2026-12-31');
  await open(page, { ...finished, review: { [questions[0]!.id]: { days: 'x' } } });
  await expect(status(page)).toHaveText('שאלה 1 מתוך 6');
});

test('כל השאלות מופיעות בפרק, ולכל שאלת ראיון כל החלקים', async ({ page }) => {
  await page.goto('./chapters/31-hybrid-search/');
  const summaries = await page.locator('#why .reveal summary').allTextContents();
  await page.goto('./chapters/31-hybrid-search/#interview');
  for (const question of everyQuestion) {
    if (question.kind === 'self') {
      expect(summaries).toContain(question.title);
      continue;
    }
    const item = page.locator(`[data-interview="${question.id}"]`);
    await expect(item.getByRole('heading', { level: 4 })).toHaveText(question.title);
    await expect(item.locator('.level')).toHaveText(
      `רמה: ${question.level === 'junior' ? 'ג׳וניור' : 'יתרון'}${question.tradeoff ? ', פשרה בין חלופות' : ''}`,
    );
    // הרמז נפתח בלי לחשוף את התשובה.
    await item.getByText('רמז', { exact: true }).click();
    await expect(item.locator('li:visible')).toHaveCount(0);
    await item.getByText('מה תשובה טובה כוללת').click();
    await expect(item.locator('li:visible')).toHaveCount(question.points.length);
    await expect(item.getByText('טעות נפוצה:')).toBeVisible();
    await expect(item.getByText('שאלת המשך:')).toBeVisible();
  }
});

test('שאלת ראיון בחזרה: המצב מוצג עם השאלה, והתשובה והטעות רק אחרי לחיצה', async ({ page }) => {
  await day(page, '2026-12-31');
  const later = Object.fromEntries(questions.map(({ id }) => [id, { days: 3, due: '2027-06-01' }]));
  await open(page, { ...finished, review: { ...later, '31-reranker-latency': { days: 3, due: '2026-12-31' } } });
  await expect(status(page)).toHaveText('שאלה 1 מתוך 1');
  await expect(page.locator('.from:visible')).toHaveText(/^\s*פרק 31,\s+שאלת ראיון, רמה: יתרון\s*$/);
  await expect(page.locator('.scenario:visible')).toContainText('100 מועמדים');
  await expect(page.locator('.review li:visible')).toHaveCount(0);
  await button(page, 'הצגת התשובה').click();
  await expect(page.locator('.review li:visible')).toHaveCount(6);
  await expect(page.locator('.review li:visible .note')).toHaveText([/מקור: Elastic/, /מקור:/, /מקור:/, /מקור:/, '(שיקול הנדסי)', /מקור:/]);
  await expect(page.locator('.answer:visible')).toContainText('להקטין את N בלי לבדוק');
});

for (const width of [375, 1280]) {
  for (const dark of [false, true]) {
    test(`${width}px, ${dark ? 'כהה' : 'בהיר'}: השאלה והכפתורים נכנסים, ובגובה 44px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await day(page, '2026-12-31');
      await open(page, finished);
      if (dark) await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      for (let i = 0; i < questions.length; i++) {
        expect((await button(page, 'הצגת התשובה').boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await button(page, 'הצגת התשובה').click();
        const overflow = () =>
          page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(await overflow()).toBe(0);
        for (const name of ['ידעתי', 'לא ידעתי']) {
          expect((await button(page, name).boundingBox())!.height).toBeGreaterThanOrEqual(44);
        }
        await button(page, 'ידעתי').click();
      }
    });
  }
}

test('בטלפון החזרה מופיעה מיד אחרי ראש הדף, לפני המפה. במחשב היא לצד המפה', async ({ page }) => {
  await day(page, '2026-12-31');
  await open(page, finished);
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
  for (const width of [375, 768]) {
    await page.setViewportSize({ width, height: 800 });
    const [hero, first, map, left] = [await box('.hero'), await box('.review'), await box('.map'), await box('.left')];
    expect(first.y).toBeGreaterThanOrEqual(hero.y + hero.height);
    expect(first.y - (hero.y + hero.height)).toBeLessThan(60);
    expect(map.y).toBeGreaterThanOrEqual(first.y + first.height);
    expect(left.y).toBeGreaterThanOrEqual(map.y + map.height);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  const [first, map, left] = [await box('.review'), await box('.map'), await box('.left')];
  expect(first.y).toBe(map.y);
  expect(first.x + first.width).toBeLessThan(map.x);
  expect(left.x).toBe(first.x);
  expect(left.y - (first.y + first.height)).toBe(40);
  // כשהחזרה מוסתרת, התרגול עולה לראש הטור.
  await page.locator('.review').evaluate((section) => ((section as HTMLElement).hidden = true));
  expect((await box('.left')).y).toBe(map.y);
});
