import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StateCore, formatOrderNumber } from './state/core';
import { MemoryStorage } from './state/storage';
import { FileStorage } from './state/fileStorage';
import { localStore } from './state/store';
import { hashPassword, verifyPassword } from './state/passwords';
import { handleRequest } from './handler';
import { applyAdminState, defaultAdminState, resolveStoredState, validateAdminState } from '../src/admin/state';
import type { AdminState } from '../src/admin/state';
import { configuredLine } from '../src/dishes/configuration';
import { buildOrderWhatsAppLink } from '../src/cart/whatsapp';
import { getDish } from '../src/dishes/catalog';

const PASSWORD = 'correct horse battery staple';
let passwordHash = '';
const openTime = new Date('2026-11-08T10:00:00Z'); // Sunday 12:00 in Israel
const ORIGIN = 'https://www.sushiwoknahariya.com';

beforeEach(async () => {
  passwordHash ||= await hashPassword(PASSWORD, 10_000);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(openTime);
});
afterEach(() => {
  vi.useRealTimers();
  applyAdminState(defaultAdminState());
});

const commit = (core: StateCore, requestId: string, fingerprint = 'fp') => core.handle({ op: 'commitOrder', requestId, fingerprint });

it('uses the new promo price when stored admin settings contain the former base price', () => {
  const state = defaultAdminState();
  state.items = { 'promo-wok-roll': { price: 69 }, kimchi: { price: 21 } };
  applyAdminState(resolveStoredState(state));
  expect(getDish('promo-wok-roll').numericPrice).toBe(79);
  expect(getDish('kimchi').numericPrice).toBe(21);
  state.items['promo-wok-roll'].price = 85;
  applyAdminState(resolveStoredState(state));
  expect(getDish('promo-wok-roll').numericPrice).toBe(85);
});

describe('sequential order numbers (state core)', () => {
  it('formats numbers as 001 … 999, then 1000', () => {
    expect([1, 2, 3, 42, 999, 1000, 12345].map(formatOrderNumber)).toEqual(['001', '002', '003', '042', '999', '1000', '12345']);
  });

  it('gives 200 concurrent orders the numbers 1–200 with no duplicates or gaps', async () => {
    const core = new StateCore(new MemoryStorage());
    const results = await Promise.all(Array.from({ length: 200 }, (_, i) => commit(core, `request-${String(i).padStart(4, '0')}`)));
    const numbers = results.map((r) => r.body.number as number).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 200 }, (_, i) => i + 1));
    expect(new Set(results.map((r) => r.body.orderId)).size).toBe(200);
  });

  it('does not advance the counter when the same order is retried, even concurrently', async () => {
    const core = new StateCore(new MemoryStorage());
    const retries = await Promise.all(Array.from({ length: 20 }, () => commit(core, 'same-request-1')));
    expect(new Set(retries.map((r) => r.body.number))).toEqual(new Set([1]));
    expect(new Set(retries.map((r) => r.body.orderId)).size).toBe(1);
    expect((await commit(core, 'next-request-1')).body.number).toBe(2);
  });

  it('rejects a reused request id carrying a different order', async () => {
    const core = new StateCore(new MemoryStorage());
    await commit(core, 'request-abc-1', 'first');
    expect((await commit(core, 'request-abc-1', 'second')).status).toBe(409);
  });

  it('keeps counting after a restart and stores no customer details', async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'sushiwok-')), 'state.json');
    const first = new StateCore(new FileStorage(path));
    for (const id of ['restart-aa-1', 'restart-aa-2', 'restart-aa-3']) await commit(first, id);
    const restarted = new StateCore(new FileStorage(path));
    expect((await commit(restarted, 'restart-aa-4')).body.number).toBe(4);
    expect((await commit(restarted, 'restart-aa-2')).body.number).toBe(2);
    const stored = JSON.parse(await readFile(path, 'utf8'));
    expect(stored.orderCounter).toBe(4);
    expect(Object.keys(stored['order-request:restart-aa-1']).sort()).toEqual(['createdAt', 'expires', 'fingerprint', 'number', 'orderId']);
  });
});

describe('admin login and sessions (state core)', () => {
  const core = (now?: () => number) => new StateCore(new MemoryStorage(), { adminUsername: 'owner', adminPasswordHash: passwordHash, now });
  const login = (c: StateCore, password: string, ip = '1.1.1.1', username = 'owner') => c.handle({ op: 'login', username, password, ip });

  it('verifies PBKDF2 hashes and rejects malformed ones', async () => {
    expect(await verifyPassword(PASSWORD, passwordHash)).toBe(true);
    expect(await verifyPassword('wrong', passwordHash)).toBe(false);
    expect(await verifyPassword(PASSWORD, 'plain-text')).toBe(false);
    expect(await verifyPassword(PASSWORD, undefined)).toBe(false);
  });

  it('creates a session for valid credentials and ends it on logout', async () => {
    const c = core();
    expect((await login(c, PASSWORD, '1.1.1.1', 'someone-else')).status).toBe(401);
    const ok = await login(c, PASSWORD);
    expect(ok.status).toBe(200);
    const token = ok.body.token as string;
    expect((await c.handle({ op: 'session', token })).body.valid).toBe(true);
    await c.handle({ op: 'logout', token });
    expect((await c.handle({ op: 'session', token })).body.valid).toBe(false);
  });

  it('locks an IP out after 5 wrong passwords, even for the right password, without blocking other IPs', async () => {
    const c = core();
    for (let i = 0; i < 4; i += 1) expect((await login(c, 'wrong')).status).toBe(401);
    expect((await login(c, 'wrong')).status).toBe(429);
    expect((await login(c, PASSWORD)).status).toBe(429);
    expect((await login(c, PASSWORD, '2.2.2.2')).status).toBe(200);
  });

  it('expires sessions after 12 hours', async () => {
    let now = Date.now();
    const c = core(() => now);
    const token = (await login(c, PASSWORD)).body.token as string;
    now += 12 * 60 * 60 * 1000 + 1;
    expect((await c.handle({ op: 'session', token })).body.valid).toBe(false);
  });

  it('requires a session and the current version to save', async () => {
    const c = core();
    expect((await c.handle({ op: 'saveState', token: 'x'.repeat(43), version: 0, state: {} })).status).toBe(401);
    const token = (await login(c, PASSWORD)).body.token as string;
    expect((await c.handle({ op: 'saveState', token, version: 0, state: { a: 1 } })).body.version).toBe(1);
    expect((await c.handle({ op: 'saveState', token, version: 0, state: { a: 2 } })).status).toBe(409);
  });

  it('refuses to log anyone in until credentials are configured', async () => {
    expect((await new StateCore(new MemoryStorage()).handle({ op: 'login', username: 'a', password: 'b', ip: 'x' })).status).toBe(503);
  });
});

describe('admin API and server-side enforcement', () => {
  function setup() {
    const store = localStore(new MemoryStorage(), { adminUsername: 'owner', adminPasswordHash: passwordHash });
    const call = (path: string, init: RequestInit & { cookie?: string } = {}) => handleRequest(new Request(`${ORIGIN}${path}`, {
      ...init, headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...(init.cookie ? { Cookie: init.cookie } : {}), ...(init.headers as object) },
    }), store);
    async function login() {
      const response = await call('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: 'owner', password: PASSWORD }) });
      return response.headers.get('set-cookie')!.split(';')[0];
    }
    async function save(cookie: string, change: (state: AdminState) => void) {
      const current = await (await call('/api/state')).json();
      const state = structuredClone(current.state);
      change(state);
      return call('/api/admin/state', { method: 'PUT', cookie, body: JSON.stringify({ version: current.version, state }) });
    }
    function order(line: ReturnType<typeof configuredLine>, customer: Record<string, unknown> = {}, expectedSubtotal = line.unitPrice * line.quantity) {
      return call('/api/orders', { method: 'POST', body: JSON.stringify({
        requestId: crypto.randomUUID(), expectedSubtotal,
        items: [{ ...line, lineId: 'l1' }],
        customer: { name: 'לקוח', phone: '0501234567', fulfillment: 'pickup', paymentMethod: 'cash', ...customer },
      }) });
    }
    return { call, login, save, order };
  }

  it('sets a secure HttpOnly SameSite=Strict session cookie and protects every admin action', async () => {
    const { call, login, save } = setup();
    const cookie = await login();
    const response = await call('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: 'owner', password: PASSWORD }) });
    expect(response.headers.get('set-cookie')).toMatch(/^__Host-sw_admin=[\w-]{40,}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=43200; Secure$/);
    expect((await (await call('/api/admin/session', { cookie })).json()).authenticated).toBe(true);
    expect((await save('', (s) => { s.ordersPaused = true; })).status).toBe(401);
    expect((await save('__Host-sw_admin=forged-token-forged-token-forged-token', (s) => { s.ordersPaused = true; })).status).toBe(401);
    expect((await call('/api/admin/state', { method: 'PUT', cookie, headers: { Origin: 'https://evil.example' }, body: '{}' })).status).toBe(403);
    expect((await call('/api/admin/login', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}' })).status).toBe(403);
    expect((await save(cookie, (s) => { s.ordersPaused = true; })).status).toBe(200);
    await call('/api/admin/logout', { method: 'POST', cookie });
    expect((await save(cookie, (s) => { s.ordersPaused = false; })).status).toBe(401);
  });

  it('enforces admin price changes on the server and ignores the browser price', async () => {
    const { login, save, order } = setup();
    const cookie = await login();
    expect((await save(cookie, (s) => { s.items['pad-thai'] = { price: 60 }; })).status).toBe(200);
    // A cart priced before the change is rejected rather than charged the old price.
    expect((await order(configuredLine('pad-thai', { choice: 'עוף' }, 1), {}, 62)).status).toBe(400);
    const accepted = await (await order(configuredLine('pad-thai', { choice: 'עוף' }, 1), {}, 70)).json();
    expect(accepted.items[0].unitPrice).toBe(70);
    expect(accepted.total).toBe(70);
  });

  it('hides and restores dishes, and refuses orders for hidden dishes', async () => {
    const { call, login, save, order } = setup();
    const cookie = await login();
    const line = configuredLine('edamame', {}, 1);
    await save(cookie, (s) => { s.items.edamame = { hidden: true }; });
    expect((await (await call('/api/state')).json()).state.items.edamame.hidden).toBe(true);
    const rejected = await order(line);
    expect(rejected.status).toBe(400);
    expect((await rejected.json()).error).toBe('המנה אינה קיימת בתפריט');
    await save(cookie, (s) => { delete s.items.edamame; });
    expect((await order(line)).status).toBe(200);
  });

  it('stops and resumes orders immediately, without using up order numbers', async () => {
    const { login, save, order } = setup();
    const cookie = await login();
    const line = configuredLine('kimchi', {}, 1);
    const first = await (await order(line)).json();
    await save(cookie, (s) => { s.ordersPaused = true; });
    const paused = await order(line);
    expect(paused.status).toBe(400);
    expect((await paused.json()).error).toBe('המסעדה סגורה להזמנות');
    await save(cookie, (s) => { s.ordersPaused = false; });
    const next = await (await order(line)).json();
    expect(Number(next.orderNumber)).toBe(Number(first.orderNumber) + 1);
    const message = new URL(buildOrderWhatsAppLink(next)).searchParams.get('text')!;
    expect(message).toContain(`*הזמנה #${next.orderNumber}*`);
    expect(message).not.toContain(next.orderId);
  });

  it('applies opening hours, closed days, switched-off options and business settings on the server', async () => {
    const { login, save, order } = setup();
    const cookie = await login();
    await save(cookie, (s) => { s.hours[0] = { closed: false, open: '13:00', close: '22:00' }; });
    expect((await order(configuredLine('kimchi', {}, 1))).status).toBe(400); // Sunday 12:00
    await save(cookie, (s) => { s.hours[0] = { closed: false, open: '11:00', close: '22:00' }; s.items.gyoza = { disabledOptions: ['בקר'] }; });
    expect((await order(configuredLine('gyoza', { units: ['עוף', 'עוף', 'עוף', 'עוף'] }, 1))).status).toBe(200);
    applyAdminState(defaultAdminState());
    expect((await order(configuredLine('gyoza', { units: ['בקר', 'עוף', 'עוף', 'עוף'] }, 1))).status).toBe(400);
    await save(cookie, (s) => { s.business = { ...s.business, minOrder: 50, deliveryFee: 25, pickupEnabled: false }; });
    expect((await (await order(configuredLine('kimchi', {}, 1), { fulfillment: 'delivery', address: 'הרצל 1', deliveryZone: 'nahariya' })).json()).error).toBe('מינימום להזמנה הוא ₪50');
    expect((await (await order(configuredLine('kimchi', {}, 3))).json()).error).toBe('איסוף עצמי אינו זמין כרגע. ניתן לבחור משלוח');
    const delivery = await (await order(configuredLine('kimchi', {}, 3), { fulfillment: 'delivery', address: 'הרצל 1', deliveryZone: 'nahariya' })).json();
    expect(delivery.deliveryFee).toBe(25);
    expect(delivery.total).toBe(85);
  });

  it('rejects invalid admin data with a clear message', async () => {
    const { login, save } = setup();
    const cookie = await login();
    const cases: [(s: AdminState) => void, string][] = [
      [(s) => { s.items['no-such-dish'] = { price: 1 }; }, 'מנה לא מוכרת'],
      [(s) => { s.items['pad-thai'] = { price: -5 }; }, 'מחיר פאד תאי חייב להיות מספר שלם בין 0 ל-10000'],
      [(s) => { s.items['salmon-combo'] = { disabledOptions: ['סלמון נא', 'סלמון אפוי'] }; }, 'בקומבינציית סלמון (18 יח׳) חייבת להישאר לפחות אפשרות אחת פעילה מכל בחירה'],
      [(s) => { s.business.deliveryEnabled = false; s.business.pickupEnabled = false; }, 'יש להשאיר פעיל לפחות משלוח או איסוף עצמי'],
      [(s) => { s.hours[2] = { closed: false, open: '23:00', close: '11:00' }; }, 'ביום שלישי שעת הסגירה חייבת להיות אחרי שעת הפתיחה'],
      [(s) => { s.business.phone = 'abc'; }, 'מספר הטלפון לא תקין (לדוגמה 052-8205470)'],
    ];
    for (const [change, message] of cases) {
      const response = await save(cookie, change);
      expect(response.status).toBe(400);
      expect((await response.json()).error).toBe(message);
    }
  });

  it('rejects a save based on stale data instead of overwriting newer changes', async () => {
    const { call, login } = setup();
    const cookie = await login();
    const { version, state } = await (await call('/api/state')).json();
    const put = (body: unknown) => call('/api/admin/state', { method: 'PUT', cookie, body: JSON.stringify(body) });
    expect((await put({ version, state: { ...state, closedMessage: 'ראשון' } })).status).toBe(200);
    const conflict = await put({ version, state: { ...state, closedMessage: 'שני' } });
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).state.closedMessage).toBe('ראשון');
  });

  it('falls back to the code defaults for stored data that no longer matches the menu', () => {
    const state = validateAdminState({ ...defaultAdminState(), items: { 'removed-dish': { price: 5 }, kimchi: { price: 25 } } }, true);
    expect(state.items).toEqual({ kimchi: { price: 25 } });
  });
});
