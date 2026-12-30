import { expect, test, type Page } from '@playwright/test';
import { chapters, choices, core, projects } from '../../src/lib/curriculum';
import { STORAGE_KEY } from '../../src/lib/storage';

const hit = 'rgb(255, 229, 136)';

/** מספרי הפרקים שמוצגת בהם המילה, ומספרי הפרקים עם רקע ההדגשה. */
function marked(page: Page) {
  return page.locator('[data-chapter]').evaluateAll((rows, color) => {
    const numbers = (list: Element[]) => list.map((row) => Number((row as HTMLElement).dataset.chapter));
    const withWord = (word: string) =>
      numbers(rows.filter((row) => (row as HTMLElement).innerText.split(/\s+/).includes(word)));
    return {
      core: withWord('ליבה'),
      extra: withWord('התמחות'),
      highlighted: numbers(rows.filter((row) => getComputedStyle(row).backgroundColor === color)),
    };
  }, hit);
}

async function checkChoices(page: Page) {
  await page.goto('./toc/');
  expect(await marked(page)).toEqual({ core: [], extra: [], highlighted: [] });
  await expect(page.locator('.summary:visible')).toHaveText('63 פרקים, מהם 38 בליבה המשותפת.');
  for (const { title, extra, summary } of choices) {
    await page.getByRole('radio', { name: title, exact: true }).check();
    await expect(page.locator('.summary:visible')).toHaveText(summary);
    expect(await marked(page)).toEqual({
      core,
      extra,
      highlighted: [...core, ...extra].sort((a, b) => a - b),
    });
  }
  await page.getByRole('radio', { name: 'כל הפרקים' }).check();
  expect(await marked(page)).toEqual({ core: [], extra: [], highlighted: [] });
}

test('63 פרקים, קישור ו"מוכן" רק לפרק 31, ומשפט אחד מעל הרשימה', async ({ page }) => {
  await page.goto('./toc/');
  const rows = page.locator('[data-chapter]');
  await expect(rows).toHaveCount(63);
  for (const [i, { title }] of chapters.entries()) {
    const text = (await rows.nth(i).textContent())!.replaceAll('\u200f', '');
    expect(text).toContain(title);
  }
  await expect(rows.locator('a')).toHaveCount(1);
  await expect(page.getByText('מוכן', { exact: true })).toHaveCount(1);
  const ready = page.locator('[data-chapter="31"]');
  await expect(ready).toContainText('מוכן');
  expect((await ready.getByRole('link').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const height = async (number: number) => (await page.locator(`[data-chapter="${number}"]`).boundingBox())!.height;
  expect(await height(31)).toBeCloseTo(await height(30), 0);
  const note = page.getByText('פרקים בלי קישור טרם נכתבו');
  await expect(note).toHaveCount(1);
  expect((await note.boundingBox())!.y).toBeLessThan((await rows.first().boundingBox())!.y);
  await expect(page.getByText('טרם נכתב', { exact: true })).toHaveCount(0);
  await ready.getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('פרק 31: Hybrid Search ו־Reranking');
});

test('חמישה פרויקטים עם שם, טווח ותיאור', async ({ page }) => {
  await page.goto('./toc/');
  const items = page.locator('.projects li');
  await expect(items).toHaveCount(5);
  for (const [i, { title, description, fromChapter, toChapter }] of projects.entries()) {
    const item = items.nth(i);
    await expect(item.getByRole('heading')).toHaveText(title);
    await expect(item).toContainText(`${fromChapter}–${toChapter}`);
    await expect(item).toContainText(description);
  }
});

test('כל תפקיד מסמן בדיוק את הפרקים שלו', ({ page }) => checkChoices(page));

test('התפקיד שנבחר נשמר אחרי רענון, ותפקיד לא מוכר לא משנה כלום', async ({ page }) => {
  await page.goto('./toc/');
  await page.getByRole('radio', { name: 'AI Engineer' }).check();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'AI Engineer' })).toBeChecked();
  await expect(page.locator('.summary:visible')).toHaveText('43 פרקים: 38 בליבה ועוד 5 בהתמחות.');
  await page.getByRole('radio', { name: 'כל הפרקים' }).check();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'כל הפרקים' })).toBeChecked();
  await page.evaluate((key) => localStorage.setItem(key, '{"version":1,"code":{},"track":"gone"}'), STORAGE_KEY);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'כל הפרקים' })).toBeChecked();
  await expect(page.locator('.toc .saving')).toBeHidden();
});

for (const kind of ['חסום', 'פגום'] as const) {
  test(`localStorage ${kind}: הבחירה עובדת בלי שמירה`, async ({ page }) => {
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
    await checkChoices(page);
    await expect(page.locator('.toc .saving')).toContainText('השמירה בדפדפן לא זמינה');
    if (kind === 'פגום') {
      expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('{broken');
    }
    expect(errors).toEqual([]);
  });
}

test('בחירה במקלדת, פוקוס גלוי וגובה 44px', async ({ page }) => {
  await page.goto('./toc/');
  const first = page.getByRole('radio', { name: 'כל הפרקים' });
  await first.focus();
  await page.keyboard.press('ArrowDown');
  const second = page.getByRole('radio', { name: 'הליבה בלבד' });
  await expect(second).toBeChecked();
  await expect(second).toBeFocused();
  await expect(second.locator('+ span')).toHaveCSS('outline-style', 'solid');
  await expect(second.locator('+ span')).toHaveCSS('outline-width', '3px');
  await expect(second).toHaveAccessibleDescription('38 פרקים שכל תפקיד צריך.');
  for (const label of await page.locator('.options label').all()) {
    expect((await label.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  expect((await page.locator('header nav a').boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

for (const width of [375, 1280]) {
  for (const dark of [false, true]) {
    test(`${width}px, ${dark ? 'כהה' : 'בהיר'}: אין גלילה לרוחב`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('./toc/');
      if (dark) await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      await page.getByRole('radio', { name: 'פיתוח מודלים' }).check();
      await expect(page.locator('[data-chapter="0"]')).toHaveCSS(
        'background-color',
        dark ? 'rgb(90, 74, 18)' : hit,
      );
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
    });
  }
}

test.describe('בלי JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('הרשימה מוצגת והבחירה עובדת', async ({ page }) => {
    await page.goto('./toc/');
    await expect(page.locator('[data-chapter]:visible')).toHaveCount(63);
    await page.getByRole('radio', { name: 'AI Engineer' }).check();
    await expect(page.locator('.summary:visible')).toHaveText('43 פרקים: 38 בליבה ועוד 5 בהתמחות.');
    await expect(page.locator('.kind:visible')).toHaveCount(43);
    await expect(page.locator('[data-chapter="32"]')).toHaveCSS('background-color', hit);
    await expect(page.locator('[data-chapter="56"]')).not.toHaveCSS('background-color', hit);
  });
});
