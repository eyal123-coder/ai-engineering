import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/lib/storage';

const path = './chapters/31-hybrid-search/#interview';
const clock = (page: Page) => page.getByRole('timer', { name: 'הזמן שנשאר' });
const button = (page: Page, name: string) => page.locator('.timer').getByRole('button', { name, exact: true });
const rubric = (page: Page) => page.locator('.rubric');
const openRubric = (page: Page) => page.getByText('המחוון: פתחו רק אחרי שסיימתם').click();

test('השעון: הפעלה, עצירה, המשך, איפוס וסיום', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-30T10:00:00') });
  await page.goto(path);
  await expect(clock(page)).toHaveText('35:00');
  await button(page, 'הפעלת השעון').click();
  // fastForward מדמה לשונית ברקע: הזמן עובר, אבל הטיימר פועל פעם אחת.
  await page.clock.fastForward('10:00');
  await expect(clock(page)).toHaveText(/^(25:00|24:5\d)$/);

  await button(page, 'עצירת השעון').click();
  const paused = (await clock(page).textContent())!;
  await page.clock.fastForward('05:00');
  await expect(clock(page)).toHaveText(paused);
  await button(page, 'המשך השעון').click();
  await page.clock.fastForward('30:00');
  await expect(clock(page)).toHaveText('00:00');
  await expect(page.locator('.timer .over')).toHaveText('הזמן נגמר. סכמו במשפט אחד ופתחו את המחוון.');

  await button(page, 'הפעלה מחדש').click();
  await expect(clock(page)).toHaveText(/^(35:00|34:5\d)$/);
  await expect(page.locator('.timer .over')).toBeEmpty();
  await page.clock.fastForward('01:00');
  await button(page, 'איפוס').click();
  await expect(clock(page)).toHaveText('35:00');
  await page.clock.fastForward('01:00');
  await expect(clock(page)).toHaveText('35:00');
  await expect(button(page, 'הפעלת השעון')).toBeVisible();
});

test('המחוון: סגור בהתחלה, סיכום לפי מספר הסימונים, ונשמר אחרי רענון', async ({ page }) => {
  await page.goto(path);
  const boxes = rubric(page).getByRole('checkbox');
  const summary = rubric(page).locator('.summary');
  await expect(rubric(page).locator('details')).not.toHaveAttribute('open');
  await openRubric(page);
  await expect(boxes).toHaveCount(8);
  await expect(summary).toBeEmpty();
  const advice = [
    [3, '3 מתוך 8. חזרו על הפרק'],
    [4, '4 מתוך 8. בסיס טוב'],
    [6, '6 מתוך 8. בסיס טוב'],
    [7, '7 מתוך 8. אתם מוכנים'],
    [8, '8 מתוך 8. אתם מוכנים'],
  ] as const;
  let count = 0;
  for (const [target, text] of advice) {
    for (; count < target; count++) await boxes.nth(count).check();
    await expect(summary).toContainText(text);
  }
  await boxes.first().focus();
  await page.keyboard.press('Space');
  await expect(boxes.first()).not.toBeChecked();
  await expect(boxes.first()).toHaveCSS('outline-style', 'solid');

  await page.reload();
  await openRubric(page);
  await expect(boxes.first()).not.toBeChecked();
  await expect(rubric(page).locator('input:checked')).toHaveCount(7);
  await expect(summary).toContainText('7 מתוך 8.');
  for (const control of await page.locator('.timer button, .rubric label, .rubric summary').all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

test('המחוון עובד גם כשהנתונים השמורים פגומים, ולא דורס אותם', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, '{broken'), STORAGE_KEY);
  await page.goto(path);
  await openRubric(page);
  await rubric(page).getByRole('checkbox').first().check();
  await expect(rubric(page).locator('.summary')).toContainText('1 מתוך 8.');
  await expect(rubric(page).locator('.saving')).toContainText('השמירה בדפדפן לא זמינה');
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('{broken');
});

test.describe('בלי JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('השאלה והמחוון מוצגים, ובמקום השעון יש משפט', async ({ page }) => {
    await page.goto(path);
    await expect(page.getByText('תכננו חיפוש פנימי לחברה')).toBeVisible();
    await expect(page.locator('.timer')).toBeHidden();
    await expect(page.getByText('קצבו לעצמכם 35 דקות')).toBeVisible();
    await openRubric(page);
    await expect(rubric(page).locator('label:visible')).toHaveCount(8);
  });
});
