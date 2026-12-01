/**
 * The single source of persistent state: admin overrides, the order counter,
 * order-retry records, admin sessions and login rate limits.
 *
 * In production this runs inside one Cloudflare Durable Object (worker/), whose
 * storage survives restarts and deploys. Locally it runs over a JSON file. All
 * operations are serialized through one queue, and each write is a single
 * multi-key `put`, so concurrent orders can never receive the same number.
 *
 * Deliberately stored: no customer details. An order-retry record holds only a
 * SHA-256 fingerprint of the request, the number, an internal id and expiry.
 */
import { sha256Hex, timingSafeEqual, verifyPassword } from './passwords';

/** The subset of Durable Object storage used here; also implemented by the file/memory stores. */
export type StorageLike = {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(entries: Record<string, unknown>): Promise<void>;
  delete(keys: string[]): Promise<unknown>;
  list<T = unknown>(options: { prefix: string; limit?: number }): Promise<Map<string, T>>;
};

export type CoreConfig = {
  adminUsername?: string;
  adminPasswordHash?: string;
  now?: () => number;
};

export type CoreMessage =
  | { op: 'getState' }
  | { op: 'saveState'; token: string; version: number; state: unknown }
  | { op: 'login'; username: string; password: string; ip: string }
  | { op: 'logout'; token: string }
  | { op: 'session'; token: string }
  | { op: 'commitOrder'; requestId: string; fingerprint: string };

export type CoreResult = { status: number; body: Record<string, unknown> };

export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const ORDER_REQUEST_TTL_MS = 24 * 60 * 60 * 1000;
const IP_MAX_FAILURES = 5;
const IP_WINDOW_MS = 15 * 60 * 1000;
const GLOBAL_MAX_FAILURES = 30;
const GLOBAL_WINDOW_MS = 60 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;

type StoredState = { version: number; state: unknown };
type OrderRecord = { fingerprint: string; number: number; orderId: string; createdAt: string; expires: number };
type LoginRecord = { failures: number; windowStart: number; lockedUntil: number };

const ok = (body: Record<string, unknown>): CoreResult => ({ status: 200, body });
const error = (status: number, message: string, extra: Record<string, unknown> = {}): CoreResult => ({ status, body: { error: message, ...extra } });

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export class StateCore {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly storage: StorageLike, private readonly config: CoreConfig = {}) {}

  private now() {
    return this.config.now?.() ?? Date.now();
  }

  /** Runs operations one at a time, in arrival order. */
  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  handle(message: unknown): Promise<CoreResult> {
    return this.exclusive(async () => {
      const m = message as CoreMessage;
      switch (m?.op) {
        case 'getState': return this.getState();
        case 'saveState': return this.saveState(m);
        case 'login': return this.login(m);
        case 'logout': return this.logout(m.token);
        case 'session': return ok({ valid: await this.validSession(m.token) });
        case 'commitOrder': return this.commitOrder(m);
        default: return error(400, 'פעולה לא מוכרת');
      }
    });
  }

  private async getState(): Promise<CoreResult> {
    const stored = await this.storage.get<StoredState>('adminState');
    return ok({ version: stored?.version ?? 0, state: stored?.state ?? null });
  }

  private async saveState(m: Extract<CoreMessage, { op: 'saveState' }>): Promise<CoreResult> {
    if (!(await this.validSession(m.token))) return error(401, 'נדרשת התחברות מחדש');
    const stored = await this.storage.get<StoredState>('adminState');
    const current = stored?.version ?? 0;
    // Optimistic concurrency: a save based on an older version is rejected, never silently overwritten.
    if (m.version !== current) return error(409, 'הנתונים עודכנו בינתיים ממקום אחר. הנתונים העדכניים נטענו, בצעו את השינוי שוב.', { version: current, state: stored?.state ?? null });
    const next: StoredState = { version: current + 1, state: m.state };
    await this.storage.put({ adminState: next });
    return ok({ version: next.version, state: next.state });
  }

  private sessionKey(token: string) {
    return sha256Hex(token).then((hash) => `session:${hash}`);
  }

  private async validSession(token: unknown): Promise<boolean> {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return false;
    const key = await this.sessionKey(token);
    const session = await this.storage.get<{ expires: number }>(key);
    if (!session) return false;
    if (session.expires <= this.now()) { await this.storage.delete([key]); return false; }
    return true;
  }

  private async logout(token: unknown): Promise<CoreResult> {
    if (typeof token === 'string' && token.length <= 100) await this.storage.delete([await this.sessionKey(token)]);
    return ok({ loggedOut: true });
  }

  private async login(m: Extract<CoreMessage, { op: 'login' }>): Promise<CoreResult> {
    const now = this.now();
    const ipKey = `login-ip:${String(m.ip).slice(0, 64)}`;
    const ip = (await this.storage.get<LoginRecord>(ipKey)) ?? { failures: 0, windowStart: now, lockedUntil: 0 };
    const global = (await this.storage.get<LoginRecord>('login-global')) ?? { failures: 0, windowStart: now, lockedUntil: 0 };
    const lockedUntil = Math.max(ip.lockedUntil, global.lockedUntil);
    if (lockedUntil > now) return error(429, 'יותר מדי ניסיונות התחברות. נסו שוב מאוחר יותר.', { retryAfter: Math.ceil((lockedUntil - now) / 1000) });
    if (!this.config.adminUsername || !this.config.adminPasswordHash) return error(503, 'מערכת הניהול עדיין לא הוגדרה (חסרים משתני סביבה)');

    const encoder = new TextEncoder();
    const [given, expected] = await Promise.all([sha256Hex(String(m.username ?? '')), sha256Hex(this.config.adminUsername)]);
    const userOk = timingSafeEqual(encoder.encode(given), encoder.encode(expected));
    const passwordOk = await verifyPassword(String(m.password ?? '').slice(0, 200), this.config.adminPasswordHash);

    if (!userOk || !passwordOk) {
      for (const [record, windowMs, max] of [[ip, IP_WINDOW_MS, IP_MAX_FAILURES], [global, GLOBAL_WINDOW_MS, GLOBAL_MAX_FAILURES]] as const) {
        if (now - record.windowStart > windowMs) { record.failures = 0; record.windowStart = now; }
        record.failures += 1;
        if (record.failures >= max) record.lockedUntil = now + LOCK_MS;
      }
      await this.storage.put({ [ipKey]: ip, 'login-global': global });
      if (ip.lockedUntil > now || global.lockedUntil > now) return error(429, 'יותר מדי ניסיונות התחברות. נסו שוב בעוד 15 דקות.', { retryAfter: LOCK_MS / 1000 });
      return error(401, 'שם משתמש או סיסמה שגויים');
    }

    const token = randomToken();
    const expires = now + SESSION_TTL_MS;
    await this.storage.delete([ipKey]);
    await this.storage.put({ [await this.sessionKey(token)]: { expires } });
    await this.removeExpired('session:', (value: { expires: number }) => value.expires <= now);
    return ok({ token, expires });
  }

  private async commitOrder(m: Extract<CoreMessage, { op: 'commitOrder' }>): Promise<CoreResult> {
    if (typeof m.requestId !== 'string' || !/^[\w-]{10,100}$/.test(m.requestId) || typeof m.fingerprint !== 'string' || m.fingerprint.length > 128) return error(400, 'בקשה לא תקינה');
    const now = this.now();
    const key = `order-request:${m.requestId}`;
    const existing = await this.storage.get<OrderRecord>(key);
    if (existing && existing.expires > now) {
      // The same order retried: return the number it already received, without counting it again.
      if (existing.fingerprint !== m.fingerprint) return error(409, 'מזהה הבקשה כבר בשימוש');
      return ok({ number: existing.number, orderId: existing.orderId, createdAt: existing.createdAt, replay: true });
    }
    const number = ((await this.storage.get<number>('orderCounter')) ?? 0) + 1;
    const record: OrderRecord = { fingerprint: m.fingerprint, number, orderId: crypto.randomUUID(), createdAt: new Date(now).toISOString(), expires: now + ORDER_REQUEST_TTL_MS };
    // Counter and retry record are written together, atomically.
    await this.storage.put({ orderCounter: number, [key]: record });
    if (number % 25 === 0) await this.removeExpired('order-request:', (value: OrderRecord) => value.expires <= now);
    return ok({ number, orderId: record.orderId, createdAt: record.createdAt, replay: false });
  }

  private async removeExpired<T>(prefix: string, expired: (value: T) => boolean) {
    const entries = await this.storage.list<T>({ prefix, limit: 500 });
    const keys = [...entries].filter(([, value]) => expired(value)).map(([key]) => key);
    // Durable Object storage accepts at most 128 keys per delete.
    for (let i = 0; i < keys.length; i += 128) await this.storage.delete(keys.slice(i, i + 128));
  }
}

/** "001" … "999", then "1000" and onwards. */
export function formatOrderNumber(number: number): string {
  return String(number).padStart(3, '0');
}
