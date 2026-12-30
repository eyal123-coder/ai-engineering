import { expect, test } from '@playwright/test';

test('הדף בעברית ומימין לשמאל', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('body')).toHaveCSS('direction', 'rtl');
  await page.goto('./chapters/31-hybrid-search/#bm25');
  await expect(page.locator('.step.current pre').first()).toHaveCSS('direction', 'ltr');
});

const themes = [
  { name: 'מחשב בהיר', system: 'light', dark: false },
  { name: 'מחשב כהה, האתר נשאר בהיר', system: 'dark', dark: false },
  { name: 'data-theme="dark" במחשב בהיר', system: 'light', dark: true },
] as const;

for (const width of [375, 1280]) {
  for (const { name, system, dark } of themes) {
    test(`${width}px, ${name}: צבעים, ואין גלילה לרוחב`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme: system });
      for (const path of ['./', './404.html']) {
        await page.goto(path);
        if (dark) await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
        const html = page.locator('html');
        const body = page.locator('body');
        await expect(html).toHaveCSS('color-scheme', dark ? 'dark' : 'light');
        await expect(body).toHaveCSS('background-color', dark ? 'rgb(22, 19, 46)' : 'rgb(255, 255, 255)');
        await expect(body).toHaveCSS('color', dark ? 'rgb(241, 239, 251)' : 'rgb(27, 23, 64)');
        if (path === './404.html') {
          await expect(page.locator('.button-primary')).toHaveCSS('background-color', 'rgb(255, 208, 46)');
          await expect(page.locator('.button-primary')).toHaveCSS('color', 'rgb(27, 23, 64)');
        }
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
      }
    });
  }
}

test('הראש צהוב בדף הבית, ולבן עם קו תחתון בשאר הדפים', async ({ page }) => {
  const header = page.locator('header');
  await page.goto('./');
  await expect(header).toHaveCSS('background-color', 'rgb(255, 208, 46)');
  await expect(header).toHaveCSS('border-bottom-width', '0px');
  await page.goto('./404.html');
  await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(header).toHaveCSS('border-bottom-width', '1px');
  await expect(header).toHaveCSS('border-bottom-color', 'rgb(220, 217, 234)');
});

test('הגופנים נטענים מהאתר עצמו', async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('./chapters/31-hybrid-search/#bm25');
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts]
      .filter((font) => font.status === 'loaded')
      .map((font) => font.family.replaceAll('"', ''));
  });
  expect(new Set(loaded)).toEqual(new Set(['Suez One', 'Assistant', 'Source Code Pro']));
  const external = requests.filter(
    (address) => !address.startsWith(baseURL!) && !address.startsWith('data:'),
  );
  expect(external).toEqual([]);
});

test('כל קישור פנימי כולל base ומוביל לדף קיים', async ({ page, request }) => {
  for (const path of ['./', './404.html', './toc/', './chapters/31-hybrid-search/', './practice/31-fuse/']) {
    await page.goto(path);
    const links = await page
      .locator('a[href]')
      .evaluateAll((all) => all.map((a) => ({ raw: a.getAttribute('href')!, full: (a as HTMLAnchorElement).href })));
    expect(links.length).toBeGreaterThan(0);
    for (const { raw, full } of links) {
      if (raw.startsWith('#')) {
        await expect(page.locator(raw)).toHaveCount(1);
      } else if (raw.startsWith('https://')) {
        // קישור חיצוני נבדק ביד, כדי שהבדיקות לא ייפלו בגלל אתר אחר.
        expect(new URL(raw).origin).not.toBe(new URL(page.url()).origin);
      } else {
        expect(raw).toMatch(/^\/ai-engineering\//);
        expect((await request.get(full)).status()).toBe(200);
      }
    }
  }
});

test('פוקוס מקלדת גלוי, וקישור הדילוג עובד', async ({ page, browserName }) => {
  // ב-Safari על Mac, ‏Tab מדלג על קישורים כברירת מחדל. Option+Tab כולל אותם.
  const tab = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
  await page.goto('./');
  await page.keyboard.press(tab);
  const skip = page.getByRole('link', { name: 'דילוג לתוכן' });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS('outline-style', 'solid');
  await expect(skip).toHaveCSS('outline-width', '3px');
  expect((await skip.boundingBox())!.height).toBeGreaterThan(30);
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});

test.describe('בלי JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('התוכן והעיצוב מוצגים', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('הנדסת בינה מלאכותית');
    await expect(page.locator('h1')).toHaveCSS('font-family', /Suez One/);
  });
});
