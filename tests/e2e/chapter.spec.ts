import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/lib/storage';

const path = './chapters/31-hybrid-search/';
const steps = [
  ['why', 'למה שני חיפושים'],
  ['bm25', 'BM25'],
  ['rrf', 'מיזוג עם RRF'],
  ['rerank', 'Reranking'],
  ['hebrew', 'חיפוש בעברית'],
  ['measure', 'מדידה וטעויות'],
  ['interview', 'ראיון ומשימת בית'],
] as const;

const step = (page: Page, id: string) => page.locator(`section#${id}`);
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function checkQuestions(page: Page, open: (id: string) => Promise<unknown>) {
  for (const [id] of steps.slice(0, 6)) {
    await open(id);
    const question = step(page, id).locator('.question:not(.guess)');
    const radios = question.getByRole('radio');
    const why = question.locator('.why');
    await expect(radios).toHaveCount(3);
    await expect(why).toHaveCount(3);
    await expect(question.locator('input:checked')).toHaveCount(0);
    await expect(question.locator('.why:visible')).toHaveCount(0);
    await expect(question.locator('.hint')).toBeVisible();
    for (const i of [0, 1, 2]) {
      await radios.nth(i).check();
      await expect(question.locator('input:checked')).toHaveCount(1);
      await expect(question.locator('.why:visible')).toHaveCount(1);
      await expect(why.nth(i)).toBeVisible();
      await expect(why.nth(i)).toHaveText(/^\s*(נכון|עוד לא)\. \S/);
      await expect(question.locator('.hint')).toBeHidden();
      await expect(question.locator('.option').nth(i)).toHaveCSS('background-color', 'rgb(27, 23, 64)');
      const options = (await question.locator('.options').boundingBox())!;
      expect((await why.nth(i).boundingBox())!.y).toBeGreaterThanOrEqual(options.y + options.height);
      expect((await question.locator('.option').nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(why.filter({ hasText: /^\s*נכון\./ })).toHaveCount(1);
  }
  // כל שאלה שמרה את הבחירה שלה.
  await expect(page.locator('.question:not(.guess) input:checked')).toHaveCount(6);
}

async function checkSelfTest(page: Page) {
  const box = step(page, 'why').locator('> details.reveal');
  await expect(box).not.toHaveAttribute('open');
  await expect(box.locator('details').first()).toBeHidden();
  await box.locator('> summary').click();
  await expect(box.locator('details:visible')).toHaveCount(3);
  await expect(box.locator('details[open]')).toHaveCount(0);
}

test('כל צעד ברשימה קיים בדף, באותו סדר', async ({ page }) => {
  await page.goto(path);
  expect(await page.locator('.step').evaluateAll((all) => all.map(({ id }) => id))).toEqual(steps.map(([id]) => id));
  await expect(page.locator('aside li a')).toHaveText(steps.map(([, name]) => name));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('פרק 31: Hybrid Search ו־Reranking');
});

test('מעבר בין כל הצעדים, עם מצב, פוקוס ו"אחורה"', async ({ page }) => {
  await page.goto(path);
  for (const [i, [id]] of steps.entries()) {
    await expect(page.locator('.step:visible')).toHaveCount(1);
    await expect(step(page, id)).toBeVisible();
    await expect(page.locator('.position')).toHaveText(`צעד ${i + 1} מתוך 7`);
    await expect(page.locator('.bar .done')).toHaveCount(i);
    await expect(page.getByText('הושלם', { exact: true })).toHaveCount(i);
    await expect(page.locator('[aria-current="step"]')).toHaveText(steps[i]![1]);
    await expect(page.locator('.neighbors')).toBeVisible({ visible: i === 6 });
    // כל הצעדים מתחילים באותו גובה כמו רשימת הצד.
    const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
    expect(await top('.step.current')).toBeCloseTo(await top('aside'), 0);
    if (i > 0) await expect(step(page, id).locator('h2')).toBeFocused();
    const next = page.getByRole('link', { name: 'לצעד הבא' });
    if (i < 6) await next.click();
    else await expect(next).toBeHidden();
  }
  await page.goBack();
  await expect(step(page, 'measure')).toBeVisible();
  await page.reload();
  await expect(step(page, 'measure')).toBeVisible();
  // ששת הצעדים שהושלמו נשמרו, והנוכחי מסומן "עכשיו".
  await expect(page.getByText('הושלם', { exact: true })).toHaveCount(5);
});

const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

test('ההתקדמות נשמרת לצד קוד ומחוון ישנים, וכניסה בלי # לא מוחקת את המקום', async ({ page }) => {
  const old = { version: 1, code: { '31-fuse': 'x = 1' }, rubric: { '31-design': ['cost'] } };
  await page.goto('./toc/');
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [STORAGE_KEY, JSON.stringify(old)]);
  await page.goto(path);
  await expect.poll(() => stored(page)).toEqual({ ...old, chapters: { 31: { done: [], step: 'why' } }, current: 31 });
  await page.getByRole('link', { name: 'לצעד הבא' }).click();
  await page.getByRole('link', { name: 'לצעד הבא' }).click();
  const chapters = { 31: { done: ['why', 'bm25'], step: 'rrf' } };
  await expect.poll(() => stored(page)).toEqual({ ...old, chapters, current: 31 });

  await page.goto('./toc/');
  await page.goto(path);
  await expect(step(page, 'why')).toBeVisible();
  await expect(page.locator('li.done')).toHaveText([/BM25/]);
  await page.locator('.skip').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#content$/);
  expect((await stored(page)).chapters).toEqual(chapters);

  // קישור לאמצע צעד שומר את הצעד שמכיל אותו.
  await page.goto('./toc/');
  await page.goto(`${path}#task-debug`);
  await expect.poll(async () => (await stored(page)).chapters[31].step).toBe('measure');
});

test('"סיימתי את הפרק": רק בצעד האחרון, נשמר עם תאריך, ואפשר לבטל', async ({ page }) => {
  await page.goto(path);
  const finish = page.getByRole('button', { name: 'סיימתי את הפרק' });
  const cancel = page.getByRole('button', { name: 'ביטול הסיום' });
  await expect(finish).toBeHidden();
  await page.locator('aside a[href="#interview"]').click();
  expect((await finish.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await finish.focus();
  await page.keyboard.press('Enter');
  await expect(cancel).toBeFocused();
  await expect(page.getByText(/^סיימתם את הפרק ב־\d+ ב\S+ \d{4}\.$/)).toBeVisible();
  const progress = async () => (await stored(page)).chapters[31];
  expect(await progress()).toEqual({
    done: ['interview'],
    step: 'interview',
    finished: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
  });
  await page.reload();
  await expect(cancel).toBeVisible();
  await page.locator('aside a[href="#why"]').click();
  await expect(page.locator('li.done')).toHaveText([/ראיון ומשימת בית/]);
  await page.locator('aside a[href="#interview"]').click();
  await cancel.click();
  await expect(finish).toBeVisible();
  expect(await progress()).toEqual({ done: [], step: 'interview' });
});

const showAll = (page: Page) => page.getByRole('button', { name: 'הצגת כל הפרק' });
const showSteps = (page: Page) => page.getByRole('button', { name: 'צעד אחר צעד' });
/** המרחק של ראש הצעד מראש החלון. */
const topOf = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);

for (const width of [375, 1280]) {
  test(`${width}px: "הצגת כל הפרק", רשימה, "אחורה" וחזרה לצעד שרואים`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${path}#rrf`);
    expect((await showAll(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await showAll(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.step:visible')).toHaveCount(7);
    await expect(step(page, 'rrf').locator('h2')).toBeFocused();
    await expect(step(page, 'rrf').locator('h2')).toBeInViewport();
    await expect(page.locator('.position')).toHaveText('כל הפרק, 7 צעדים');
    await expect(page.locator('.bar')).toBeHidden();
    await expect(page.getByRole('link', { name: 'לצעד הבא' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'סיימתי את הפרק' })).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toHaveCount(0);
    await expect(page.getByText('עכשיו', { exact: true })).toHaveCount(0);
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    // הרשימה והכפתור נשארים על המסך, והרשימה גוללת למקום בלי להסתיר את הכותרת.
    const summary = page.getByText('כל הצעדים', { exact: true });
    const pick = async (name: string) => {
      if (width === 375) await summary.click();
      await page.locator('aside').getByRole('link', { name, exact: true }).click();
    };
    await pick('מדידה וטעויות');
    await expect(page).toHaveURL(/#measure$/);
    await expect(step(page, 'measure').locator('h2')).toBeInViewport();
    await expect(showSteps(page)).toBeInViewport();
    if (width === 375) {
      await expect(page.locator('aside ol')).toBeHidden();
      const bar = (await page.locator('aside').boundingBox())!;
      expect(await topOf(page, '#measure')).toBeGreaterThanOrEqual(bar.y + bar.height);
    }
    // אותו צעד שוב, אחרי שגללו ממנו: הכתובת לא משתנה, והרשימה עדיין מחזירה אליו.
    await page.evaluate(() => document.querySelector('#why')!.scrollIntoView());
    await pick('מדידה וטעויות');
    await expect(step(page, 'measure').locator('h2')).toBeInViewport();
    if (width === 375) await expect(page.locator('aside ol')).toBeHidden();

    await page.goBack();
    await expect(page).toHaveURL(/#rrf$/);
    await expect(step(page, 'rrf').locator('h2')).toBeInViewport();
    await expect(page.locator('.step:visible')).toHaveCount(7);

    // חוזרים לצעד שגללו אליו, ולא לצעד שבכתובת.
    await page.evaluate(() => document.querySelector('#hebrew')!.scrollIntoView());
    // פוקוס על הכפתור שנשאר למעלה לא מזיז את הדף.
    const before = await topOf(page, '#hebrew');
    await showSteps(page).focus();
    expect(await topOf(page, '#hebrew')).toBeCloseTo(before, 0);
    await page.keyboard.press('Enter');
    await expect(page.locator('.step:visible')).toHaveCount(1);
    await expect(step(page, 'hebrew').locator('h2')).toBeFocused();
    await expect(page).toHaveURL(/#hebrew$/);
    await expect.poll(async () => (await stored(page)).chapters[31]).toEqual({ done: [], step: 'hebrew' });
    await showAll(page).click();
    await page.reload();
    await expect(page.locator('.step:visible')).toHaveCount(1);
  });
}

test('כל הפרק: קישור לאמצע צעד, המעבדה והעורך', async ({ page }) => {
  await page.goto(path);
  // במקלדת, כי WebKit לא מעביר פוקוס לכפתור בלחיצת עכבר.
  await showAll(page).focus();
  await page.keyboard.press('Enter');
  await expect(showSteps(page)).toBeFocused();
  await step(page, 'rrf').getByRole('link', { name: 'במעבדה' }).click();
  await expect(page.locator('#lab')).toBeInViewport();
  await page.locator('[name="lab-query"]').nth(2).check();
  await expect(page.locator('.lab .details')).toContainText('(המסמך הנכון)');
  expect(await page.locator('.flow path').count()).toBeGreaterThan(0);
  const editor = page.locator('textarea').first();
  await editor.fill('x = 1');
  await expect.poll(async () => Object.values((await stored(page)).code)).toEqual(['x = 1']);
});

test('כל הפרק: גלילה לא נשמרת, וסיום בלי צעדים מסומנים מוצג כגמור בכל האתר', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00'));
  await page.goto(path);
  await expect(page.locator('.finish')).toBeAttached();
  await showAll(page).click();
  for (const [id] of steps) {
    await page.evaluate((id) => document.getElementById(id)!.scrollIntoView(), id);
    await expect(step(page, id).locator('h2')).toBeInViewport();
  }
  const progress = async () => (await stored(page)).chapters[31];
  expect(await progress()).toEqual({ done: [], step: 'why' });
  await page.getByRole('button', { name: 'סיימתי את הפרק' }).click();
  await expect(page.getByText(/^סיימתם את הפרק ב־/)).toBeVisible();
  expect(await progress()).toEqual({ done: [], step: 'why', finished: '2026-12-30' });
  await expect(page.locator('li.done')).toHaveCount(0);

  // יום אחרי הסיום: ראש הדף, המפה והחזרות.
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00'));
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('סיימתם את פרק 31');
  await expect(page.locator('.hero .text')).not.toContainText('צעד');
  await expect(page.locator('.hero .bar .done')).toHaveCount(7);
  await expect(page.locator('#map')).toHaveText('1 מתוך 43 פרקים במסלול');
  await expect(page.locator('[data-chapter="31"] .check')).toBeVisible();
  await expect(page.locator('.review .status')).toHaveText(/^שאלה 1 מתוך \d+$/);

  await page.goto(path);
  await showAll(page).click();
  await page.getByRole('button', { name: 'ביטול הסיום' }).click();
  expect(await progress()).toEqual({ done: [], step: 'why' });
});

for (const width of [320, 375, 1280]) {
  test(`${width}px: "הפרק הושלם" בכל הצעדים ובשני המצבים, עד "ביטול הסיום"`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${path}#interview`);
    const label = page.getByText('הפרק הושלם', { exact: true });
    const cancel = page.getByRole('button', { name: 'ביטול הסיום' });
    await expect(page.locator('.finish')).toBeVisible();
    await expect(label).toHaveCount(0);
    await page.getByRole('button', { name: 'סיימתי את הפרק' }).click();
    await expect(label).toBeVisible();
    await page.reload();
    for (const [i, [id]] of steps.entries()) {
      await page.evaluate((id) => (location.hash = id), id);
      await expect(page.locator('.position')).toHaveText(`צעד ${i + 1} מתוך 7 הפרק הושלם`);
      await expect(label).toBeVisible();
    }
    // הפס והצעדים לא השתנו.
    await expect(page.locator('li.done')).toHaveCount(0);
    await expect(page.locator('.bar .now')).toHaveCount(1);

    await showAll(page).click();
    await expect(label).toBeInViewport({ ratio: 1 });
    await expect(showSteps(page)).toBeInViewport({ ratio: 1 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    if (width < 910) expect((await page.locator('aside').boundingBox())!.height).toBeLessThanOrEqual(64);
    await cancel.click();
    await expect(label).toHaveCount(0);
    await showSteps(page).click();
    await expect(page.locator('.position')).toHaveText(/^צעד \d מתוך 7\s*$/);
  });
}

for (const kind of ['חסום', 'פגום'] as const) {
  test(`localStorage ${kind}: הפרק עובד בלי שמירה`, async ({ page }) => {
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
    await page.goto(path);
    await expect(page.locator('.unsaved')).toContainText('השמירה בדפדפן לא זמינה');
    for (let i = 0; i < 6; i++) await page.getByRole('link', { name: 'לצעד הבא' }).click();
    await expect(page.getByText('הושלם', { exact: true })).toHaveCount(6);
    await page.getByRole('button', { name: 'סיימתי את הפרק' }).click();
    await expect(page.getByRole('button', { name: 'ביטול הסיום' })).toBeVisible();
    await showAll(page).click();
    await expect(page.locator('.step:visible')).toHaveCount(7);
    await showSteps(page).click();
    await expect(page.locator('.step:visible')).toHaveCount(1);
    if (kind === 'פגום') {
      expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('{broken');
    }
    expect(errors).toEqual([]);
  });
}

test('כתובת ישירה, רשימת הצד במקלדת וקישור בין צעדים', async ({ page }) => {
  await page.goto(`${path}#bm25`);
  await expect(page.locator('.step:visible')).toHaveAttribute('id', 'bm25');
  await step(page, 'bm25').getByRole('link', { name: 'צעד על חיפוש בעברית' }).click();
  await expect(page.locator('.step:visible')).toHaveAttribute('id', 'hebrew');
  const link = page.getByRole('link', { name: 'מיזוג עם RRF' });
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.step:visible')).toHaveAttribute('id', 'rrf');
  await expect(step(page, 'rrf').locator('h2')).toBeFocused();
});

test('שאלות הסיום', async ({ page }) => {
  await page.goto(path);
  await checkQuestions(page, (id) => page.locator(`aside a[href="#${id}"]`).click());
});

test('המעבדה: בחירת שאלה, מחוונים, תחיליות ומדדים', async ({ page }) => {
  await page.goto(`${path}#lab`);
  const lab = page.locator('.lab');
  const list = (stage: string) => lab.locator(`[data-stage="${stage}"] button`);
  const metrics = (stage: string) => lab.locator(`[data-metrics="${stage}"] td`);
  await expect(lab.locator('.details')).toContainText('קוד E-4012 (המסמך הנכון).');
  await expect(lab.locator('.details')).toContainText('מקום 4');
  await expect(list('bm25')).toHaveText(['קוד E-4012']);
  await expect(metrics('vector')).toHaveText(['0.83', '0.79']);
  await expect(metrics('rrf')).toHaveText(['1.00', '0.81']);
  await expect(metrics('rerank')).toHaveText(['1.00', '1.00']);

  await expect(lab.locator('.cost')).toContainText('עד 20 אלפיות שנייה');
  await expect(lab.locator('.cost')).toContainText('MRR של 1.00');

  // צעד 5: הורדת תחיליות מוסיפה מסמכי שגיאה.
  await lab.getByRole('checkbox', { name: 'להוריד תחיליות בעברית ב־BM25' }).check();
  await expect(list('bm25')).toHaveCount(4);
  await lab.getByRole('checkbox').uncheck();

  // צעד 3: מסמך שגוי שנמצא בשתי הרשימות עוקף את הנכון.
  await lab.getByRole('radio', { name: 'איך מחזירים קובץ שמחקתי בטעות' }).check();
  await expect(list('rrf').first()).toHaveText('מחיקה לצמיתות');
  await expect(list('rrf').nth(1)).toHaveText('סל המיחזור');
  await expect(list('rrf').nth(1)).toHaveAccessibleName('מקום 2: סל המיחזור, המסמך הנכון');
  await expect(list('rerank').first()).toHaveText('סל המיחזור');

  // צעד 4: עם מועמד אחד ה-Reranker לא משנה את הסדר.
  await lab.getByRole('slider', { name: 'מועמדים ל־Reranker' }).fill('1');
  expect(await list('rerank').allTextContents()).toEqual(await list('rrf').allTextContents());
  await expect(metrics('rerank')).toHaveText(['1.00', '0.81']);
  await expect(lab.locator('.cost')).toContainText('עד 4 אלפיות שנייה');
  await expect(lab.locator('.cost')).toContainText('MRR של 0.81 אחרי ה־Reranker, לעומת 0.81 אחרי RRF');
  await expect(lab.locator('button.skipped')).toHaveCount((await list('rrf').count()) - 1);
  await expect(list('rerank').nth(1)).toHaveAccessibleName(/לא הועבר ל־Reranker$/);

  await lab.getByRole('radio', { name: 'הקבצים לא מסתנכרנים' }).check();
  await expect(lab.locator('[data-stage="bm25"]')).toContainText('אין אף מילה משותפת');
  await lab.getByRole('slider', { name: 'משקל וקטורי' }).fill('0');
  await expect(lab.locator('[data-stage="rrf"]')).toContainText('אין תוצאות');
});

test('המעבדה: בחירת מסמך במקלדת, קווים וגובה 44px', async ({ page }) => {
  await page.goto(`${path}#lab`);
  const lab = page.locator('.lab');
  const first = lab.locator('[data-stage="rrf"] button').nth(1);
  const name = (await first.textContent())!;
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(first).toBeFocused();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(lab.locator('.details')).toContainText(`${name}.`);
  await expect(lab.locator('path.selected').first()).toBeAttached();
  for (const control of await lab.locator('button, .queries label, .strip, [type="range"]').all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  // הקווים צמודים לכפתורים גם אחרי שינוי רוחב.
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(async () => {
      const line = (await lab.locator('path').first().boundingBox())!;
      const column = (await lab.locator('[data-stage="rrf"] ol').boundingBox())!;
      expect(Math.abs(line.x - (column.x + column.width))).toBeLessThanOrEqual(4);
    }).toPass();
  }
});

test('המעבדה בטלפון: המקום של המסמך הנכון מתעדכן ליד המחוונים', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(`${path}#lab`);
  const lab = page.locator('.lab');
  const places = lab.locator('.places');
  const candidates = lab.getByRole('slider', { name: 'מועמדים ל־Reranker' });
  await lab.getByRole('radio', { name: 'איך מחזירים קובץ שמחקתי בטעות' }).check();
  await expect(places).toHaveText('המסמך הנכון: ב־RRF מקום 2, ב־Reranker מקום 1.');
  // בחירת מסמך אחר לא משנה את השורה.
  await lab.locator('[data-stage="rrf"] button').first().click();
  await expect(places).toContainText('ב־RRF מקום 2');
  await candidates.fill('1');
  await expect(places).toHaveText('המסמך הנכון: ב־RRF מקום 2, ב־Reranker מקום 2.');
  await lab.getByRole('slider', { name: 'משקל וקטורי' }).fill('0');
  await expect(places).toHaveText('המסמך הנכון: ב־RRF לא נמצא, ב־Reranker לא נמצא.');
  // שלושת המחוונים והשורה נכנסים יחד במסך אחד.
  await lab.getByRole('slider', { name: 'משקל וקטורי' }).evaluate((el) => el.closest('label')!.scrollIntoView());
  await expect(candidates).toBeInViewport({ ratio: 1 });
  await expect(places).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(places).toBeHidden();
});

test('קישורים למעבדה מצעדים 1, 3, 4 ו-5, וחזרה', async ({ page }) => {
  for (const id of ['why', 'rrf', 'rerank', 'hebrew']) {
    await page.goto(`${path}#${id}`);
    await step(page, id).getByRole('link', { name: 'במעבדה' }).click();
    const heading = page.getByRole('heading', { name: 'מעבדה: עקבו אחרי המסמך הנכון' });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
    expect((await heading.boundingBox())!.y).toBeLessThan(100);
    await expect(page.locator('.position')).toHaveText('צעד 1 מתוך 7');
    await page.goBack();
    await expect(step(page, id)).toBeVisible();
  }
});

test('המחוונים בצעד RRF: ציונים, שוויון ומנצח', async ({ page }) => {
  await page.goto(`${path}#rrf`);
  const box = step(page, 'rrf').locator('.sliders');
  const rank = box.getByRole('slider', { name: 'המקום של א׳ בשתי הרשימות' });
  const k = box.getByRole('slider', { name: 'k', exact: true });
  const bar = async (doc: string) => (await box.locator(`[data-doc="${doc}"] i`).boundingBox())!.width;
  await expect(box.locator('.score')).toHaveText(['0.0308', '0.0164']);
  await expect(box.locator('.verdict')).toHaveText('מסמך א׳ מנצח: ההסכמה חזקה מהמקום הראשון.');
  expect((await bar('single')) / (await bar('both'))).toBeCloseTo(65 / 122, 2);

  await k.fill('3');
  await expect(box.locator('.value')).toHaveText(['5', '3']);
  await expect(box.locator('.score')).toHaveText(['0.2500', '0.2500']);
  await expect(box.locator('.verdict')).toHaveText('שוויון מדויק.');

  // Home מביא למינימום בשני הדפדפנים, בלי תלות בכיוון הדף.
  await k.focus();
  await page.keyboard.press('Home');
  await expect(k).toHaveValue('1');
  await expect(k).toHaveCSS('outline-style', 'solid');
  await expect(box.locator('.score')).toHaveText(['0.3333', '0.5000']);
  await expect(box.locator('.verdict')).toHaveText('מסמך ב׳ מנצח: עם k נמוך, המקום הראשון חזק מההסכמה.');
  await expect(box.locator('.static')).toBeHidden();
  for (const slider of [rank, k]) expect((await slider.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test('שאלת סיום במקלדת, עם פוקוס גלוי', async ({ page }) => {
  await page.goto(`${path}#rrf`);
  const radios = step(page, 'rrf').locator('.question:not(.guess)').getByRole('radio');
  await radios.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(radios.nth(1)).toBeChecked();
  await expect(radios.nth(1)).toBeFocused();
  await expect(radios.nth(1).locator('+ span')).toHaveCSS('outline-style', 'solid');
  await expect(step(page, 'rrf').locator('.why:visible')).toHaveText(/^\s*עוד לא\./);
});

test('בדיקה עצמית: קטע אחד סגור בראש צעד 1, בעכבר ובמקלדת', async ({ page }) => {
  await page.goto(path);
  await checkSelfTest(page);
  await page.reload();
  const summary = page.getByText('בדיקה עצמית: אפשר לדלג?');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(step(page, 'why').locator('> details.reveal')).toHaveAttribute('open');
});

test('פרק מוכן: מופיע במנועי חיפוש, בלי "טיוטה", וההערה על המודלים נשארת', async ({ page }) => {
  await page.goto(path);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.getByText('טיוטה.')).toHaveCount(0);
  await expect(step(page, 'why')).toContainText('איפה פוגשים את זה:');
  await expect(step(page, 'rerank')).toContainText('המודלים האמיתיים עוד לא הורצו');
});

test('אין קודים של תווי כיוון או תגיות כטקסט גלוי', async ({ page }) => {
  for (const address of [path, './toc/', './']) {
    await page.goto(address);
    const text = (await page.locator('body').textContent())!;
    expect(text).not.toMatch(/\\u200[a-f0-9]|&(rlm|lrm|#\w+);|<\/?(bdi|mark)/i);
  }
});

test('העתקת קוד', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'הרשאת לוח קיימת רק ב-Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`${path}#rrf`);
  await step(page, 'rrf').getByRole('button', { name: 'העתקה' }).click();
  await expect(step(page, 'rrf').getByRole('button', { name: 'הועתק' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^from collections import defaultdict\n/);
});

for (const width of [375, 1280]) {
  for (const dark of [false, true]) {
    test(`${width}px, ${dark ? 'כהה' : 'בהיר'}: אין גלילה לרוחב, וגודל הכותרת`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const [id] of steps) {
        await page.goto(`${path}#${id}`);
        if (dark) await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
        await expect(step(page, id).locator('h2')).toHaveCSS('font-size', width === 375 ? '34px' : '40px');
        for (const details of await page.locator('.step.current details').all()) {
          await details.evaluate((element) => ((element as HTMLDetailsElement).open = true));
        }
        expect(await overflow(page)).toBe(0);
      }
    });
  }
}

test('בטלפון רשימת הצעדים סגורה, ונפתחת בעכבר ובמקלדת', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(path);
  const list = page.locator('aside ol');
  const summary = page.getByText('כל הצעדים', { exact: true });
  await expect(page.locator('.position')).toHaveText('צעד 1 מתוך 7');
  await expect(page.locator('.bar')).toBeVisible();
  await expect(list).toBeHidden();
  await expect(step(page, 'why').locator('h2')).toBeInViewport();
  expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await summary.click();
  await expect(list.locator('a:visible')).toHaveCount(7);
  await list.getByRole('link', { name: 'Reranking' }).click();
  await expect(step(page, 'rerank')).toBeVisible();
  await expect(page.locator('.position')).toHaveText('צעד 4 מתוך 7');
  await expect(list).toBeHidden();
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(list).toBeVisible();
});

test('במחשב הרשימה תמיד פתוחה, גם אחרי שינוי רוחב', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(path);
  const list = page.locator('aside ol');
  const summary = page.getByText('כל הצעדים', { exact: true });
  await expect(list).toBeVisible();
  await expect(summary).toBeHidden();
  // 909 הוא הרוחב האחרון שבו הרשימה מעל התוכן, ו-910 הראשון שבו היא לצידו.
  for (const [width, beside] of [[909, false], [910, true]] as const) {
    await page.setViewportSize({ width, height: 800 });
    await expect(list).toBeVisible({ visible: beside });
    await expect(summary).toBeVisible({ visible: !beside });
    const aside = (await page.locator('aside').boundingBox())!;
    const body = (await page.locator('.chapter > .body').boundingBox())!;
    expect(body.y < aside.y + aside.height).toBe(beside);
  }
});

test.describe('בלי JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const width of [375, 1280]) {
    test(`${width}px: רשימת הצעדים מוצגת`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.locator('aside li a:visible')).toHaveCount(7);
    });
  }

  test('כל הצעדים ברצף, ובלי פקדים שלא עובדים', async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('.step:visible')).toHaveCount(7);
    await expect(page.locator('.neighbors')).toBeVisible();
    await expect(page.getByRole('link', { name: 'לצעד הבא' })).toBeHidden();
    await expect(page.locator('.bar')).toBeHidden();
    await expect(page.locator('.finish')).toBeHidden();
    await expect(page.locator('.mode')).toBeHidden();
    await expect(page.locator('.copy')).toHaveCount(0);
    await page.locator('aside a[href="#hebrew"]').click();
    await expect(step(page, 'hebrew').locator('h2')).toBeInViewport();
  });

  test('במקום המחוונים והמעבדה מוצג משפט הסבר', async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('.lab .live')).toBeHidden();
    await expect(page.locator('.lab .static')).toBeVisible();
    await expect(page.locator('.lab [data-metrics="rrf"] td')).toHaveText(['1.00', '0.81']);
    await expect(page.locator('.sliders input:visible')).toHaveCount(0);
    await expect(page.locator('.sliders .static')).toBeVisible();
  });

  test('שאלות הסיום והבדיקה העצמית עובדות', async ({ page }) => {
    await page.goto(path);
    await checkQuestions(page, async () => {});
    await checkSelfTest(page);
  });
});

test('התקלה הפותחת מופיעה לפני הבדיקה העצמית', async ({ page }) => {
  await page.goto(path);
  const opening = (await page.getByText('נציגת תמיכה מחפשת').boundingBox())!;
  const selfTest = (await step(page, 'why').locator('> details.reveal').boundingBox())!;
  expect(opening.y + opening.height).toBeLessThanOrEqual(selfTest.y);
});

for (const javaScriptEnabled of [true, false]) {
  test(`ניחוש בראש ארבעה צעדים, קצר ועם הסבר לכל תשובה${javaScriptEnabled ? '' : ', בלי JavaScript'}`, async ({ browser }) => {
    const page = await (await browser.newContext({ javaScriptEnabled })).newPage();
    for (const id of ['bm25', 'rerank', 'hebrew', 'measure']) {
      await page.goto(`${path}#${id}`);
      const guess = step(page, id).locator('h2 + .guess');
      await expect(guess.getByRole('heading')).toHaveText('ניחוש קצר');
      await expect(guess.locator('.hint')).toContainText('אפשר גם לדלג');
      const radios = guess.getByRole('radio');
      const count = await radios.count();
      expect([2, 3]).toContain(count);
      const texts = new Set<string>();
      for (let i = 0; i < count; i++) {
        expect((await guess.locator('.option').nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await radios.nth(i).check();
        await expect(guess.locator('.why:visible')).toHaveCount(1);
        texts.add((await guess.locator('.why:visible').textContent())!);
      }
      expect(texts.size).toBe(count);
      expect([...texts].filter((text) => text.trim().startsWith('נכון.'))).toHaveLength(1);
    }
    await page.context().close();
  });
}

test('נקודות עצירה בצעדים הארוכים, והסיכום מחזיר לכל צעד', async ({ page }) => {
  await page.goto(`${path}#measure`);
  await expect(page.locator('.pause:visible')).toHaveCount(2);
  await page.goto(`${path}#interview`);
  await expect(page.locator('.pause:visible')).toHaveCount(2);
  const links = step(page, 'interview').locator('#עכשיו-אתם-יודעים + ul a');
  expect(await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual(
    steps.slice(0, 6).map(([id]) => `#${id}`),
  );
  await links.nth(2).click();
  await expect(step(page, 'rrf')).toBeVisible();
});
