import type { StorageLike } from './core';

/** In-memory storage for tests. Values are deep-copied like real storage. */
export class MemoryStorage implements StorageLike {
  readonly data = new Map<string, unknown>();
  async get<T>(key: string) { return structuredClone(this.data.get(key)) as T | undefined; }
  async put(entries: Record<string, unknown>) { for (const [key, value] of Object.entries(entries)) this.data.set(key, structuredClone(value)); }
  async delete(keys: string[]) { let n = 0; for (const key of keys) if (this.data.delete(key)) n += 1; return n; }
  async list<T>({ prefix, limit = Infinity }: { prefix: string; limit?: number }) {
    const result = new Map<string, T>();
    for (const [key, value] of [...this.data].sort(([a], [b]) => a.localeCompare(b))) {
      if (result.size >= limit) break;
      if (key.startsWith(prefix)) result.set(key, structuredClone(value) as T);
    }
    return result;
  }
}
