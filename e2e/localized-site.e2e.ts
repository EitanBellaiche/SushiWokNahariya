import { expect, test } from '@playwright/test';

test('localized menus include reciprocal search metadata and translated HTML', async ({ request }) => {
  const base = 'https://www.sushiwoknahariya.com';
  for (const [path, locale, text] of [
    ['/en/', 'en', 'Sushi Delivery in Nahariya'],
    ['/ru/', 'ru', 'Доставка суши в Нагарии'],
  ]) {
    const response = await request.get(path);
    expect(response.ok()).toBeTruthy();
    const html = await response.text();
    expect(html).toContain(`<html lang="${locale}" dir="ltr">`);
    expect(html).toContain(`rel="canonical" href="${base}${path}"`);
    expect(html).toContain(`hreflang="en" href="${base}/en/"`);
    expect(html).toContain(`hreflang="ru" href="${base}/ru/"`);
    expect(html).toContain(`hreflang="x-default" href="${base}/"`);
    expect(html).toContain(`>${text}</h1>`);
    expect(html).not.toContain('src="file:');
  }
  const hebrew = await (await request.get('/')).text();
  expect(hebrew).toContain('סושי כשר ומשלוחים בנהריה');
  expect(hebrew).toContain('הזמינו משלוחי סושי בנהריה');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain(`<loc>${base}/en/</loc>`);
  expect(sitemap).toContain(`<loc>${base}/ru/</loc>`);
});

test('the language chooser uses visible names above the artwork', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/ru/');
  const chooser = page.getByRole('navigation', { name: 'Выберите язык' });
  await expect(chooser.getByText('Выберите язык')).toBeVisible();
  await expect(chooser.getByRole('link')).toHaveText(['עברית', 'English', 'Русский']);
  await expect(chooser.getByRole('link', { name: 'Русский' })).toHaveAttribute('aria-current', 'page');
  const bar = (await chooser.boundingBox())!;
  const artwork = (await page.getByRole('img', { name: 'Ресторан «Суши Вок Нагария»' }).boundingBox())!;
  expect(bar.y + bar.height).toBeLessThanOrEqual(artwork.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
  await chooser.getByRole('link', { name: 'עברית' }).click();
  await expect(page).toHaveURL(new URL('/', page.url()).href);
  await expect(page.getByRole('heading', { level: 1, name: 'משלוחי סושי בנהריה' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'בחרו שפה' }).getByRole('link', { name: 'עברית' }))
    .toHaveAttribute('aria-current', 'page');
});

test('an order configured in English survives switching to Russian', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-08T10:00:00Z'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en/');
  await expect(page.getByRole('status').filter({ hasText: 'We’re moving!' })).toBeVisible();
  await page.getByRole('button', { name: 'Details and options: Pad Thai' }).click();
  const dish = page.getByRole('dialog', { name: 'Pad Thai' });
  await expect(dish.getByText(/Rice noodles stir-fried/)).toBeVisible();
  await dish.getByRole('combobox', { name: 'Choose Extra (required)', exact: true }).click();
  await page.getByRole('option', { name: /^Chicken/ }).click();
  await dish.getByRole('checkbox', { name: 'Without Spring onion' }).check();
  await dish.getByRole('button', { name: /Add to cart.*₪62/ }).click();
  await expect(dish).toBeHidden();

  await page.getByRole('link', { name: 'Русский' }).click();
  await expect(page).toHaveURL(/\/ru\/$/);
  await expect(page.getByRole('status').filter({ hasText: 'Мы переезжаем!' })).toBeVisible();
  await page.getByRole('button', { name: 'Открыть мой заказ' }).click();
  await expect(page.getByText('1× Пад тай')).toBeVisible();
  await expect(page.getByText('Исключить: Зелёный лук')).toBeVisible();
  await expect(page.getByText('Добавка: Курица (+₪10)', { exact: true })).toBeVisible();

  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('sushiwok:cart:v1')!)[0])).toMatchObject({ productId: 'pad-thai', customization: { choice: 'עוף', removedIngredients: ['בצל ירוק'] } });
});

test('legal links stay in the selected language and switch to the equivalent page', async ({ page }) => {
  await page.goto('/ru/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Политика конфиденциальности' })).toBeVisible();
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/privacy$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
  await page.getByRole('link', { name: 'Terms of use and ordering' }).click();
  await expect(page).toHaveURL(/\/en\/terms$/);
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', 'https://www.sushiwoknahariya.com/en/terms');
});

test('mobile order icons follow the reading direction with space before the label', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'The order bar is mobile-only');
  await page.clock.setFixedTime(new Date('2026-11-08T10:00:00Z'));

  const cases = [
    { path: '/', group: 'פעולות הזמנה מהירות', rtl: true },
    { path: '/en/', group: 'Quick ordering actions', rtl: false },
    { path: '/ru/', group: 'Быстрый заказ', rtl: false },
  ];

  for (const { path, group, rtl } of cases) {
    await page.goto(path);
    const links = page.getByRole('group', { name: group }).getByRole('link');
    await expect(links).toHaveCount(2);
    for (const link of await links.all()) {
      const gap = await link.evaluate((button, rtl) => {
        const icon = button.querySelector('svg')!.getBoundingClientRect();
        const label = Array.from(button.childNodes).find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())!;
        const range = document.createRange();
        range.selectNodeContents(label);
        const text = range.getBoundingClientRect();
        return rtl ? icon.left - text.right : text.left - icon.right;
      }, rtl);
      expect(gap).toBeGreaterThanOrEqual(4);
    }
  }
});
