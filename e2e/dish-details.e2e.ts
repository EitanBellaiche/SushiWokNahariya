import { test, expect } from '@playwright/test';
import { configuredLine } from '../src/dishes/configuration';
import { getStoreStatus } from '../src/data/hours';
import { prepareOrder } from '../server/orders';

process.env.TZ = 'Asia/Jerusalem';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-08T10:00:00Z'));
  await page.goto('/');
});

test('dish card, live price, focus, internal scrolling and menu position', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const card = page.getByRole('button', { name: 'פרטים והתאמה: פאד תאי', exact: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await card.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const position = await page.evaluate(() => window.scrollY);
  await card.getByRole('img').click();
  const dialog = page.getByRole('dialog', { name: 'פאד תאי', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(dialog).toHaveCSS('background-image', 'none');
  await expect(dialog.getByRole('img', { name: 'פאד תאי', exact: true })).toBeVisible();
  await expect.poll(() => dialog.getByRole('img').evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(300);
  await page.screenshot({ path: `/tmp/sushi-dish-${testInfo.project.name}.png` });
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await dialog.getByRole('combobox', { name: 'בחירת תוספת (חובה)' }).click();
  await page.getByRole('option', { name: /^עוף/ }).click();
  await dialog.getByRole('checkbox', { name: 'ללא בצל ירוק' }).check();
  await dialog.getByRole('textbox', { name: 'בקשות מיוחדות למנה' }).fill('בלי חריף');
  await expect(dialog.getByRole('button', { name: /הוסף לסל.*₪62/ })).toBeVisible();
  const footer = await dialog.getByRole('button', { name: /הוסף לסל/ }).boundingBox();
  expect(footer!.y + footer!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(Math.abs(await page.evaluate(() => window.scrollY) - position)).toBeLessThan(3);
  expect(errors).toEqual([]);
});

test('sauces update the price per roll and survive cart editing and reload', async ({ page }, testInfo) => {
  const card = page.getByRole('button', { name: 'פרטים והתאמה: ספייסי סלמון (8 יח׳)', exact: true });
  await card.click();
  let dialog = page.getByRole('dialog', { name: 'ספייסי סלמון (8 יח׳)', exact: true });
  const sauces = dialog.getByRole('group', { name: 'בחירת רטבים' });
  await expect(sauces.getByRole('status')).toHaveText('נותרו 3 רטבים בחינם לרול');
  const add = dialog.getByRole('button', { name: /הוסף לסל/ });
  await expect(add).toContainText('₪56');
  for (const [index, name] of ['ספייסי מיונז', 'טריאקי', 'סויה', 'גינגר', 'ווסאבי'].entries()) {
    await sauces.getByRole('checkbox', { name, exact: true }).check();
    await expect(add).toContainText(`₪${[56, 56, 56, 58, 60][index]}`);
    await expect(sauces.getByRole('status')).toHaveText(`נותרו ${Math.max(0, 2 - index)} רטבים בחינם לרול`);
  }
  await dialog.getByRole('button', { name: 'הוסף כמות' }).click();
  await expect(add).toContainText('₪120');
  await sauces.getByRole('checkbox', { name: 'סויה', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `/tmp/sushi-roll-sauces-${testInfo.project.name}.png` });
  await dialog.getByRole('checkbox', { name: 'ללא מלפפון' }).check();
  await dialog.getByRole('textbox', { name: 'בקשות מיוחדות למנה' }).fill('לחתוך ל-10 יחידות');
  await add.click();
  await expect(dialog).toBeHidden();
  await page.reload();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('sushiwok:cart:v1')!));
  expect(stored).toHaveLength(1);
  expect(stored[0].notes).toBe('לחתוך ל-10 יחידות');
  expect(stored[0].customization.removedIngredients).toEqual(['מלפפון']);
  // Header and mobile bar expose different entry buttons; use the header control.
  await page.locator('header').getByRole('button', { name: /עגלה|הזמנה|סל/ }).last().click();
  await expect(page.getByText('רטבים: ספייסי מיונז, טריאקי, סויה, גינגר, ווסאבי', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'עריכת ספייסי סלמון (8 יח׳)' }).click();
  dialog = page.getByRole('dialog', { name: 'ספייסי סלמון (8 יח׳)', exact: true });
  await expect(dialog.getByRole('checkbox', { name: 'ללא מלפפון' })).toBeChecked();
  await expect(dialog.getByRole('textbox', { name: 'בקשות מיוחדות למנה' })).toHaveValue('לחתוך ל-10 יחידות');
  await expect(dialog.getByRole('checkbox', { name: 'ווסאבי', exact: true })).toBeChecked();
  await dialog.getByRole('checkbox', { name: 'ווסאבי', exact: true }).uncheck();
  await dialog.getByRole('textbox', { name: 'בקשות מיוחדות למנה' }).fill('בלי חריף');
  await dialog.getByRole('button', { name: /שמירת השינויים.*₪116/ }).click();
  await expect(dialog).toBeHidden();
  const edited = await page.evaluate(() => JSON.parse(localStorage.getItem('sushiwok:cart:v1')!));
  expect(edited[0].lineId).toBe(stored[0].lineId);
  expect(edited[0].notes).toBe('בלי חריף');
  expect(edited[0]).toMatchObject({ unitPrice: 58, quantity: 2 });
  expect(edited[0].customization.rollSauces[0]).toHaveLength(4);
});

test('build-your-own roll has a black dialog and sauce pricing', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'בחרו רול מאקי והוסיפו להזמנה', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'מאקי (הרכבה אישית)', exact: true });
  await expect(dialog).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(dialog).toHaveCSS('background-image', 'none');
  const sauces = dialog.getByRole('group', { name: 'בחירת רטבים' });
  for (const name of ['ספייסי מיונז', 'טריאקי', 'סויה', 'גינגר']) {
    await sauces.getByRole('checkbox', { name, exact: true }).check();
  }
  await expect(dialog.getByRole('button', { name: /הוסף לסל.*₪28/ })).toBeVisible();
  await page.screenshot({ path: `/tmp/sushi-build-sauces-${testInfo.project.name}.png` });
});

test('opening artwork, ordering links and the temporary notice on the home page', async ({ page }) => {
  const notice = page.getByText('מתחדשים בשבילכם! ב־01.01.2027 עוברים לסניף החדש שלנו – הרצל 65, נהריה.', { exact: true });
  await expect(notice).toBeVisible();
  const artwork = page.getByRole('img', { name: 'Sushi Wok Nahariya – הטעם האסייתי של נהריה' });
  await expect.poll(() => artwork.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(1199);
  const artworkBounds = (await artwork.boundingBox())!;
  const noticeBounds = (await page.getByRole('status').filter({ hasText: 'מתחדשים בשבילכם!' }).boundingBox())!;
  await expect(page.getByRole('link', { name: 'לתפריט ולהזמנה' })).toHaveCount(0);
  const viewport = page.viewportSize()!;
  expect(artworkBounds.y).toBeCloseTo(noticeBounds.y + noticeBounds.height, 0);
  expect(artworkBounds.height).toBeCloseTo(artworkBounds.width * 1312 / 1199, 0);
  if (viewport.width < 900) {
    expect(artworkBounds.x).toBe(0);
    expect(artworkBounds.width).toBe(viewport.width);
  } else {
    expect(artworkBounds.x + artworkBounds.width / 2).toBeCloseTo(viewport.width / 2, 0);
    expect(artworkBounds.y + artworkBounds.height).toBeLessThan(viewport.height);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth)).toBe(true);

  const header = page.locator('header');
  const menuButton = header.getByRole('button', { name: 'פתיחת תפריט ניווט' });
  const phone = header.getByRole('link', { name: /התקשרות אל/ });
  const cartButton = header.getByRole('button', { name: 'פתיחת ההזמנה שלי' });
  await expect(phone).toHaveAttribute('href', 'tel:+972528205470');
  const [menuBounds, phoneBounds, cartBounds] = await Promise.all([menuButton.boundingBox(), phone.boundingBox(), cartButton.boundingBox()]);
  expect(menuBounds!.x).toBeLessThan(phoneBounds!.x);
  expect(phoneBounds!.x).toBeLessThan(cartBounds!.x);
  expect(menuBounds!.y).toBeGreaterThan(artworkBounds.y);
  await menuButton.click();
  const drawer = page.getByRole('navigation', { name: 'ניווט נייד' });
  await drawer.getByRole('link', { name: 'מבצעים', exact: true }).click();
  await expect(page).toHaveURL(/#promotions$/);
  await expect(drawer).toBeHidden();

  await menuButton.click();
  await drawer.getByRole('link', { name: 'תפריט', exact: true }).click();
  await expect(page).toHaveURL(/#menu-top$/);
  await expect(drawer).toBeHidden();

  const promo = page.getByRole('region', { name: 'מבצעים', exact: true });
  const shortcuts = page.getByRole('navigation', { name: 'קיצורי דרך לקטגוריות' });
  const categoryBar = page.getByRole('navigation', { name: 'ניווט בין קטגוריות התפריט' });
  for (const nav of [categoryBar, shortcuts]) {
    await expect(nav.getByRole('link').first()).toHaveText('מנות פתיחה');
    await expect(nav.locator('a[href="#kids"] + a[href="#promotions"]')).toHaveText('מבצעים');
  }
  await expect(promo.and(page.locator('#kids + #promotions'))).toHaveCount(1);
  const row = promo.getByRole('button', { name: /^הוספה לסל:/ });
  await expect(row).toContainText('₪79');
  await row.click();
  const dialog = page.getByRole('dialog', { name: 'מוקפץ לבחירה + רול בהרכבה עצמית' });
  for (const name of ['אבוקדו', 'מלפפון', 'בטטה']) {
    await dialog.getByRole('checkbox', { name, exact: true }).check();
  }
  await dialog.getByRole('button', { name: /הוסף לסל.*₪79/ }).click();
  await expect(dialog).toBeHidden();
  await expect(cartButton).toContainText('1');
  await cartButton.click();
  const cart = page.locator('.MuiDrawer-paper').filter({ has: page.getByRole('button', { name: 'סגירת עגלה' }) });
  await expect(cart.getByText('₪79', { exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'סגירת עגלה' }).click();

  // Midnight in Israel at the end of opening day.
  await page.clock.setFixedTime(new Date('2027-01-01T21:59:59Z'));
  await page.reload();
  await expect(notice).toBeVisible();
  await page.clock.setFixedTime(new Date('2027-01-01T22:00:00Z'));
  await page.reload();
  await expect(notice).toHaveCount(0);
  await expect(promo.getByRole('button', { name: /^הוספה לסל:/ })).toBeVisible();
});

test('mobile controls cover scrolling menu content', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile');
  await page.setViewportSize({ width: 430, height: 932 });
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const headerBar = page.getByRole('banner').getByRole('button', { name: 'פתיחת תפריט ניווט' }).locator('..');
  const categoryBar = page.getByRole('navigation', { name: 'ניווט בין קטגוריות התפריט' });
  const orderBar = page.getByRole('group', { name: 'פעולות הזמנה מהירות' });
  await expect(headerBar).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

  await categoryBar.getByRole('link', { name: 'מנות פתיחה', exact: true }).click();
  await expect(page).toHaveURL(/#starters$/);

  for (const bar of [headerBar, categoryBar, orderBar]) {
    await expect(bar).toHaveCSS('background-color', 'rgb(10, 9, 8)');
    await expect(bar).toBeInViewport({ ratio: 1 });
  }
  const headerBounds = (await headerBar.boundingBox())!;
  const categoryBounds = (await categoryBar.boundingBox())!;
  const orderBounds = (await orderBar.boundingBox())!;
  expect(headerBounds.y).toBe(0);
  expect(categoryBounds.y).toBe(headerBounds.height);
  expect(orderBounds.y + orderBounds.height).toBe(932);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(headerBar).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test('promo upgrades reach the server pricing, order summary and WhatsApp message', async ({ page }) => {
  let sentUrl = '';
  await page.exposeFunction('captureOrderUrl', (url: string) => { sentUrl = url; });
  await page.evaluate(() => {
    const capture = (window as Window & { captureOrderUrl(url: string): void }).captureOrderUrl;
    window.open = () => ({ location: { set href(url: string) { capture(url); } }, close() {} }) as unknown as Window;
  });
  await page.route('**/api/orders', async (route) => {
    const order = prepareOrder(route.request().postDataJSON(), new Date('2026-11-08T10:00:00Z'), '001');
    await route.fulfill({ json: { ...order, orderId: 'promo-preview-order' } });
  });

  await page.getByRole('button', { name: /^הוספה לסל: מוקפץ/ }).click();
  const dish = page.getByRole('dialog', { name: 'מוקפץ לבחירה + רול בהרכבה עצמית' });
  await expect(dish.getByText('רול I/O כלול במבצע')).toBeVisible();
  for (const [label, option] of [
    ['בחירת מוקפץ', /^סמוקי נודלס/], ['תוספת למוקפץ', /^בקר/],
    ['בסיס הרול', /^דג/], ['בחירת דג', /^טונה אדומה/], ['מעטפה בתוספת תשלום', /^טונה\s/],
    ['ציפוי בתוספת תשלום', /^טיגון פנקו/],
  ] as const) {
    await dish.getByRole('combobox', { name: new RegExp(`^${label}`) }).click();
    await page.getByRole('option', { name: option }).click();
  }
  for (const vegetable of ['אבוקדו', 'מלפפון']) {
    await dish.getByRole('checkbox', { name: vegetable, exact: true }).check();
  }
  const sauces = dish.getByRole('group', { name: 'בחירת רטבים' });
  for (const sauce of ['ספייסי מיונז', 'טריאקי', 'סויה', 'גינגר']) {
    await sauces.getByRole('checkbox', { name: sauce, exact: true }).check();
  }
  // Base + beef + fish upgrade + red tuna + wrap + panko + one extra sauce.
  const total = 79 + 15 + 5 + 3 + 12 + 5 + 2;
  await dish.getByRole('button', { name: new RegExp(`הוסף לסל.*₪${total}`) }).click();
  await page.locator('header').getByRole('button', { name: 'פתיחת ההזמנה שלי' }).click();
  await page.getByRole('button', { name: 'מעבר לפרטי הזמנה' }).click();
  await page.getByRole('textbox', { name: 'שם מלא' }).fill('לקוח בדיקה');
  await page.getByRole('textbox', { name: 'מספר טלפון' }).fill('0501234567');
  await page.getByRole('radio', { name: 'איסוף עצמי', exact: true }).check();
  await page.getByRole('radio', { name: 'מזומן', exact: true }).check();
  await page.getByRole('button', { name: 'שליחת ההזמנה ב-WhatsApp' }).click();
  await expect(page.getByText(`סה״כ: ₪${total}`, { exact: true })).toBeVisible();
  await expect.poll(() => sentUrl).toContain('https://wa.me/');
  const message = new URL(sentUrl).searchParams.get('text');
  expect(message).toContain(`*מחיר: ₪${total}*`);
  expect(message).toContain(`*סה״כ לתשלום: ₪${total}*`);
});

test('a fish sushi sandwich allows two vegetables and disables a third', async ({ page }) => {
  await page.getByRole('button', { name: 'בחרו רול סנדוויץ׳ סושי והוסיפו להזמנה', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'סנדוויץ׳ סושי (הרכבה אישית)', exact: true });
  const vegetables = dialog.getByRole('group', { name: 'בחרו עד 2 תוספות (לפחות אחת)' });
  await vegetables.getByRole('checkbox', { name: 'אבוקדו', exact: true }).check();
  await vegetables.getByRole('checkbox', { name: 'מלפפון', exact: true }).check();
  await expect(vegetables.getByRole('checkbox', { name: 'בטטה', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: /הוסף לסל.*₪47/ }).click();
  await expect(dialog).toBeHidden();
});

test('closed-store browsing keeps ordering blocked', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-06T10:00:00Z'));
  await page.reload();
  await page.getByRole('button', { name: 'פרטים והתאמה: פאד תאי', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'פאד תאי', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: /הוסף לסל/ })).toBeDisabled();
});

test('production API derives prices and preserves notes', async ({ request }) => {
  const body = {
    requestId: crypto.randomUUID(),
    items: [{ ...configuredLine('pad-thai', { choice: 'עוף', removedIngredients: ['גזר'] }, 1, 'בלי חריף'), lineId: 'browser-test', unitPrice: 1 }],
    customer: { name: 'בדיקת מערכת', phone: '0501234567', fulfillment: 'pickup', paymentMethod: 'cash' }, expectedSubtotal: 62,
  };
  for (const endpoint of ['/api/orders', 'http://127.0.0.1:4177/api/orders']) {
  const response = await request.post(endpoint, { data: body });
  const result = await response.json();
  if (getStoreStatus().open) {
    expect(response.status()).toBe(200);
    expect(result.total).toBe(62);
    expect(result.items[0].notes).toBe('בלי חריף');
    expect(result.items[0].options).toContain('ללא גזר');
  } else {
    expect(response.status()).toBe(400);
    expect(result.error).toBe('המסעדה סגורה להזמנות');
  }
  }
});

test('new dishes, gyoza fillings, a single photo notice and the updated address', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const name of ['אדממה', 'פטריות בטמפורה', 'גיוזה (4 יח׳)', 'קריספי מלפפון ועוף', 'נודלס פטריות', 'ספייסי ווק']) {
    await expect(page.getByRole('button', { name: `פרטים והתאמה: ${name}`, exact: true })).toBeVisible();
  }
  await expect(page.getByText('התמונה להמחשה בלבד')).toHaveCount(0);
  await expect(page.getByText('התמונות להמחשה בלבד', { exact: true })).toHaveCount(1);

  const card = page.getByRole('button', { name: 'פרטים והתאמה: גיוזה (4 יח׳)', exact: true });
  await card.click();
  const dialog = page.getByRole('dialog', { name: 'גיוזה (4 יח׳)', exact: true });
  await dialog.getByRole('button', { name: 'הוסף מילוי בקר' }).click();
  await dialog.getByRole('button', { name: 'הוסף מילוי בקר' }).click();
  await dialog.getByRole('button', { name: 'הוסף מילוי עוף' }).click();
  await dialog.getByRole('button', { name: 'הוסף מילוי בטטה' }).click();
  await expect(dialog.getByRole('button', { name: 'הוסף מילוי פטריות' })).toBeDisabled();
  await page.screenshot({ path: `/tmp/sushi-gyoza-${testInfo.project.name}.png` });
  await dialog.getByRole('button', { name: /הוסף לסל.*₪39/ }).click();
  await expect(dialog).toBeHidden();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('sushiwok:cart:v1')!));
  expect(stored[0]).toMatchObject({ productId: 'gyoza', unitPrice: 39, options: ['מילוי: בקר ×2, עוף ×1, בטטה ×1'] });

  await page.goto('/accessibility');
  await expect(page.getByText(/הרצל 65, נהריה/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('updated dish photos load in the correct menu rows and dialogs', async ({ page }) => {
  const dishes = [
    ['#starters', 'קריספי מלפפון ועוף', 'crispy-cucumber-chicken'],
    ['#wok', 'סמוקי נודלס', 'smoky-noodles'],
    ['#wok', 'נודלס פטריות', 'mushroom-noodles'],
    ['#wok', 'ספייסי ווק', 'spicy-wok'],
    ['#specials', 'טייגר רול (8 יח\')', 'tiger-roll'],
    ['#combos', 'קומבינציית סלמון (18 יח׳)', 'salmon-combo'],
    ['#combos', 'קומבנציית הקלאסית (24 יח׳)', 'classic-combo'],
  ];
  for (const [category, name, asset] of dishes) {
    const card = page.locator(category).getByRole('button', { name: `פרטים והתאמה: ${name}`, exact: true });
    await expect(card).toHaveCount(1);
    await card.scrollIntoViewIfNeeded();
    const thumbnail = card.getByRole('img');
    await expect(thumbnail).toHaveAttribute('src', new RegExp(`/${asset}(?:-[\\w-]+)?\\.webp$`));
    await expect.poll(() => thumbnail.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(1200);
    const thumbnailSrc = (await thumbnail.getAttribute('src'))!;
    await thumbnail.click();
    const dialog = page.getByRole('dialog', { name, exact: true });
    const photo = dialog.getByRole('img', { name, exact: true });
    await expect(photo).toBeVisible();
    await expect(photo).toHaveAttribute('src', thumbnailSrc);
    await expect.poll(() => photo.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(1200);
    await dialog.getByRole('button', { name: 'סגירת פרטי מנה' }).click();
    await expect(dialog).toBeHidden();
  }
});

test('both December additions show the supplied descriptions and can be ordered', async ({ page }, testInfo) => {
  const tigerName = 'טייגר רול (8 יח\')';
  const comboName = 'קומבנציית הקלאסית (24 יח׳)';
  await page.locator('#specials').getByRole('button', { name: `פרטים והתאמה: ${tigerName}`, exact: true }).click();
  const tiger = page.getByRole('dialog', { name: tigerName, exact: true });
  await expect(tiger.getByText('אבוקדו, מלפפון ובטטה עטופים בסלמון צרוב, טריאקי לימון ובצל ירוק.', { exact: true })).toBeVisible();
  await expect(tiger.getByRole('button', { name: /הוסף לסל.*₪52/ })).toBeEnabled();
  await page.screenshot({ path: `/tmp/sushi-tiger-roll-${testInfo.project.name}.png` });
  const sauces = tiger.getByRole('group', { name: 'בחירת רטבים' });
  for (const name of ['ספייסי מיונז', 'טריאקי', 'סויה', 'גינגר']) {
    await sauces.getByRole('checkbox', { name, exact: true }).check();
  }
  await tiger.getByRole('button', { name: /הוסף לסל.*₪54/ }).click();
  await expect(tiger).toBeHidden();

  await page.locator('#combos').getByRole('button', { name: `פרטים והתאמה: ${comboName}`, exact: true }).click();
  const combo = page.getByRole('dialog', { name: comboName, exact: true });
  for (const description of ['8 יח׳ רול סלמון, אבוקדו וקנפיו.', '8 יח׳ רול סלמון בטמפורה ומלפפון.', '8 יח׳ מאקי אבוקדו.']) {
    await expect(combo.getByText(description)).toBeVisible();
  }
  await expect(combo.getByRole('group', { name: /רטבים לרול/ })).toHaveCount(3);
  await page.screenshot({ path: `/tmp/sushi-classic-combo-${testInfo.project.name}.png` });
  await combo.getByRole('button', { name: /הוסף לסל.*₪96/ }).click();
  await expect(combo).toBeHidden();
  const items = await page.evaluate(() => JSON.parse(localStorage.getItem('sushiwok:cart:v1')!));
  expect(items).toMatchObject([
    { productId: 'tiger-roll', name: tigerName, unitPrice: 54, quantity: 1 },
    { productId: 'classic-combo', name: comboName, unitPrice: 96, quantity: 1 },
  ]);
  await page.locator('header').getByRole('button', { name: /עגלה|הזמנה|סל/ }).last().click();
  await expect(page.getByRole('button', { name: 'עריכת ' + comboName, exact: true })).toBeVisible();
});

test('promotions come immediately after kids in the menu and navigation', async ({ page }) => {
  const categoryIds = ['starters', 'poke', 'wok', 'specials', 'sushibox', 'build', 'combos', 'nigiri', 'kids', 'promotions', 'trays', 'sauces', 'drinks'];
  const nav = page.getByRole('navigation', { name: 'ניווט בין קטגוריות התפריט' });
  await expect(nav.getByRole('link')).toHaveCount(categoryIds.length);
  expect(await nav.getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href'))))
    .toEqual(categoryIds.map((id) => '#' + id));

  const menuSections = page.locator('#menu-top > section[id]');
  expect(await menuSections.evaluateAll((sections) => sections.map((section) => section.id))).toEqual(categoryIds);
  await nav.getByRole('link', { name: 'מנות ילדים', exact: true }).click();
  await expect(page).toHaveURL(/#kids$/);
  await expect(page.locator('#kids')).toBeInViewport();
});
