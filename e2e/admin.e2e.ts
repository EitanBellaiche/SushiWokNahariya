import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';

// Each project has its own admin server and state file (see playwright.config.ts).
test.use({ baseURL: undefined });
const base = (project: string) => `http://127.0.0.1:${project === 'mobile' ? 4179 : 4178}`;

async function login(page: Page, password = E2E_ADMIN.password) {
  await page.getByRole('textbox', { name: 'שם משתמש' }).fill(E2E_ADMIN.username);
  await page.getByLabel('סיסמה').fill(password);
  await page.getByRole('button', { name: 'כניסה' }).click();
}

test('admin: login, pause/resume, prices, hiding, notice and logout', async ({ page, context }, testInfo) => {
  const url = base(testInfo.project.name);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const shot = (name: string) => page.screenshot({ path: `/tmp/sushi-admin-${name}-${testInfo.project.name}.png`, fullPage: false });

  await page.goto(`${url}/admin`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await login(page, 'wrong-password');
  await expect(page.getByText('שם משתמש או סיסמה שגויים')).toBeVisible();
  await login(page);
  await expect(page.getByRole('tab', { name: 'שעות והזמנות' })).toBeVisible();
  await shot('hours');

  // The session survives a refresh (HttpOnly cookie).
  await page.reload();
  await expect(page.getByRole('tab', { name: 'תפריט' })).toBeVisible();

  // Stop orders: customers see the pause, and the server refuses orders.
  await page.getByRole('button', { name: 'עצירת קבלת הזמנות' }).click();
  await expect(page.getByText('קבלת ההזמנות הופסקה', { exact: true })).toBeVisible();
  const customer = await context.newPage();
  await customer.goto(url);
  await expect(customer.getByText(/קבלת ההזמנות הופסקה זמנית/).first()).toBeVisible();
  await page.getByRole('button', { name: 'חידוש קבלת הזמנות' }).click();
  await expect(page.getByText('קבלת ההזמנות חודשה')).toBeVisible();

  // Closed day + hours edit, then discard with "ביטול".
  await page.getByRole('checkbox', { name: 'יום שני פתוח' }).uncheck();
  await expect(page.getByText('יש שינויים שעדיין לא נשמרו')).toBeVisible();
  await page.getByRole('button', { name: 'ביטול' }).click();
  await expect(page.getByRole('checkbox', { name: 'יום שני פתוח' })).toBeChecked();

  // Menu: search, change a price, hide a dish.
  await page.getByRole('tab', { name: 'תפריט' }).click();
  await page.getByRole('searchbox', { name: 'חיפוש מנה' }).fill('קימצ');
  await page.getByRole('button', { name: 'עריכת קימצ׳י' }).click();
  await page.getByRole('spinbutton', { name: 'מחיר (₪)' }).fill('27');
  await shot('menu');
  await page.getByRole('searchbox', { name: 'חיפוש מנה' }).fill('אדממה');
  await page.getByRole('checkbox', { name: 'הצגת אדממה באתר' }).uncheck();
  await page.getByRole('button', { name: 'שמירת השינויים' }).click();
  await expect(page.getByText('השינויים נשמרו ויופיעו באתר')).toBeVisible();

  // Settings: a notice at the top of the site and a delivery fee.
  await page.getByRole('tab', { name: 'הגדרות העסק' }).click();
  await page.getByRole('textbox', { name: 'נוסח ההודעה' }).fill('הודעת בדיקה לבית העסק');
  await page.getByRole('spinbutton', { name: 'מחיר משלוח בנהריה (₪)' }).fill('25');
  await shot('settings');
  await page.getByRole('button', { name: 'שמירת השינויים' }).click();
  await expect(page.getByText('השינויים נשמרו ויופיעו באתר')).toBeVisible();

  await customer.reload();
  await expect(customer.getByText('הודעת בדיקה לבית העסק')).toBeVisible();
  await expect(customer.getByRole('button', { name: 'פרטים והתאמה: קימצ׳י', exact: true })).toContainText('₪27');
  await expect(customer.getByRole('button', { name: 'פרטים והתאמה: אדממה', exact: true })).toHaveCount(0);

  // Restore the hidden dish from the "hidden dishes" filter.
  await page.getByRole('tab', { name: 'תפריט' }).click();
  await page.getByRole('button', { name: 'מנות מוסתרות (1)' }).click();
  await page.getByRole('checkbox', { name: 'הצגת אדממה באתר' }).check();
  await page.getByRole('button', { name: 'שמירת השינויים' }).click();
  await expect(page.getByText('השינויים נשמרו ויופיעו באתר')).toBeVisible();
  await customer.reload();
  await expect(customer.getByRole('button', { name: 'פרטים והתאמה: אדממה', exact: true })).toBeVisible();
  await customer.screenshot({ path: `/tmp/sushi-admin-site-${testInfo.project.name}.png` });

  // Logout: the session no longer works.
  await page.getByRole('button', { name: 'התנתקות' }).click();
  await expect(page.getByRole('button', { name: 'כניסה' })).toBeVisible();
  const response = await page.request.put(`${url}/api/admin/state`, { headers: { 'Content-Type': 'application/json', Origin: url }, data: { version: 0, state: {} } });
  expect(response.status()).toBe(401);
  expect(errors).toEqual([]);
});
