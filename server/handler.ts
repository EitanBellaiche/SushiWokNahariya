import { prepareOrder } from './orders';
import { applyAdminState, resolveStoredState, validateAdminState } from '../src/admin/state';
import { formatOrderNumber, SESSION_TTL_MS } from './state/core';
import { sha256Hex } from './state/passwords';
import { localStore } from './state/store';
import type { StateStore } from './state/store';
import { MemoryStorage } from './state/storage';

/*
 * Routes:
 *   GET  /api/state         public: admin changes (hours, pause, menu, business settings)
 *   POST /api/orders        validate + price an order, assign the next sequential number
 *   POST /api/admin/login   POST /api/admin/logout   GET /api/admin/session
 *   PUT  /api/admin/state   save admin changes (session required)
 *
 * WhatsApp remains the restaurant's receiving channel; no orders or customer
 * details are stored. Each caller passes its store (Durable Object in
 * production, a JSON file locally). The in-memory fallback is for tests only.
 */
let testStore: StateStore | null = null;
function fallbackStore() {
  testStore ??= localStore(new MemoryStorage(), {});
  return testStore;
}

const NO_STORE = { 'Cache-Control': 'no-store' };
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { ...NO_STORE, ...headers } });

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const COOKIE_SECURE = '__Host-sw_admin';
const COOKIE_LOCAL = 'sw_admin';

function sessionToken(request: Request): string {
  const cookies = Object.fromEntries((request.headers.get('cookie') ?? '').split(';').map((part) => {
    const index = part.indexOf('=');
    return [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }));
  return cookies[COOKIE_SECURE] ?? cookies[COOKIE_LOCAL] ?? '';
}

/** HttpOnly, SameSite=Strict, and Secure with the __Host- prefix on HTTPS. Plain HTTP is only used for local development. */
function sessionCookie(request: Request, token: string, maxAgeSeconds: number): string {
  const secure = new URL(request.url).protocol === 'https:';
  return `${secure ? COOKIE_SECURE : COOKIE_LOCAL}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new HttpError(415, 'פורמט לא תקין');
  const raw = await request.text();
  if (raw.length > 100_000) throw new HttpError(413, 'הבקשה גדולה מדי');
  let input: unknown;
  try { input = JSON.parse(raw); } catch { throw new HttpError(400, 'בקשה לא תקינה'); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, 'בקשה לא תקינה');
  return input as Record<string, unknown>;
}

async function loadState(store: StateStore) {
  const result = await store.call({ op: 'getState' });
  if (result.status !== 200) throw new HttpError(503, 'לא ניתן לטעון את הגדרות המסעדה כרגע');
  return { version: Number(result.body.version), state: resolveStoredState(result.body.state) };
}

async function handleOrder(request: Request, store: StateStore): Promise<Response> {
  const input = await readJson(request);
  if (typeof input.requestId !== 'string' || !/^[\w-]{10,100}$/.test(input.requestId)) throw new HttpError(400, 'מזהה בקשה לא תקין');
  const { state } = await loadState(store);
  // Apply and price synchronously, so no other request can change the shared menu in between.
  applyAdminState(state);
  const order = prepareOrder(input);
  const fingerprint = await sha256Hex(JSON.stringify([input.items, input.customer, input.expectedSubtotal]));
  // The counter only moves once the order passed validation, and a retry of the same request reuses its number.
  const committed = await store.call({ op: 'commitOrder', requestId: input.requestId, fingerprint });
  if (committed.status !== 200) throw new HttpError(committed.status === 409 ? 400 : 503, String(committed.body.error ?? 'לא ניתן לאמת את ההזמנה כרגע'));
  return json({ ...order, orderNumber: formatOrderNumber(Number(committed.body.number)), orderId: committed.body.orderId, createdAt: committed.body.createdAt });
}

async function handleAdmin(request: Request, store: StateStore, path: string): Promise<Response> {
  const origin = request.headers.get('origin');
  if (request.method !== 'GET' && origin !== new URL(request.url).origin) throw new HttpError(403, 'מקור לא מורשה');

  if (path === '/api/admin/login' && request.method === 'POST') {
    const input = await readJson(request);
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const result = await store.call({ op: 'login', username: String(input.username ?? ''), password: String(input.password ?? ''), ip });
    if (result.status !== 200) {
      const retry = result.body.retryAfter ? { 'Retry-After': String(result.body.retryAfter) } : undefined;
      return json({ error: result.body.error }, result.status, retry);
    }
    return json({ authenticated: true }, 200, { 'Set-Cookie': sessionCookie(request, String(result.body.token), SESSION_TTL_MS / 1000) });
  }
  if (path === '/api/admin/logout' && request.method === 'POST') {
    await store.call({ op: 'logout', token: sessionToken(request) });
    return json({ authenticated: false }, 200, { 'Set-Cookie': sessionCookie(request, '', 0) });
  }
  if (path === '/api/admin/session' && request.method === 'GET') {
    const result = await store.call({ op: 'session', token: sessionToken(request) });
    return json({ authenticated: result.body.valid === true });
  }
  if (path === '/api/admin/state' && request.method === 'PUT') {
    const input = await readJson(request);
    const token = sessionToken(request);
    // Checked before validation, so an unauthenticated caller learns nothing about the data.
    const session = await store.call({ op: 'session', token });
    if (session.body.valid !== true) throw new HttpError(401, 'נדרשת התחברות מחדש');
    let state;
    try { state = validateAdminState(input.state); } catch (error) { throw new HttpError(400, error instanceof Error ? error.message : 'נתונים לא תקינים'); }
    const result = await store.call({ op: 'saveState', token, version: Number(input.version), state });
    if (result.status === 409) return json({ error: result.body.error, version: result.body.version, state: resolveStoredState(result.body.state) }, 409);
    if (result.status !== 200) throw new HttpError(result.status, String(result.body.error));
    return json({ version: result.body.version, state });
  }
  throw new HttpError(404, 'לא נמצא');
}

export async function handleRequest(request: Request, store: StateStore = fallbackStore()): Promise<Response> {
  const path = new URL(request.url).pathname;
  try {
    if (path === '/api/state') {
      if (request.method !== 'GET') return json({ error: 'פעולה לא נתמכת' }, 405, { Allow: 'GET' });
      return json(await loadState(store));
    }
    if (path.startsWith('/api/admin/')) return await handleAdmin(request, store, path);
    if (path !== '/api/orders') return json({ error: 'לא נמצא' }, 404);
    if (request.method !== 'POST') return json({ error: 'פעולה לא נתמכת' }, 405, { Allow: 'POST' });
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return json({ error: 'מקור לא מורשה' }, 403);
    return await handleOrder(request, store);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    return json({ error: error instanceof Error ? error.message : 'לא ניתן לאמת את ההזמנה כרגע' }, 400);
  }
}
