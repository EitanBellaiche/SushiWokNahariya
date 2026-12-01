/**
 * JSON-file storage for the local Node server and `npm run dev` (production
 * uses the Durable Object). Every change is written to a temporary file and
 * renamed over the original, so a crash never leaves a half-written file.
 * StateCore serializes all operations, so writes never overlap.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { MemoryStorage } from './storage';

export class FileStorage extends MemoryStorage {
  private loaded: Promise<void> | null = null;

  constructor(private readonly path: string) { super(); }

  private load() {
    this.loaded ??= readFile(this.path, 'utf8').then(
      (text) => { for (const [key, value] of Object.entries(JSON.parse(text) as Record<string, unknown>)) this.data.set(key, value); },
      (error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; },
    );
    return this.loaded;
  }

  private async persist() {
    await mkdir(dirname(this.path), { recursive: true });
    const temporary = `${this.path}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporary, JSON.stringify(Object.fromEntries(this.data)), 'utf8');
    await rename(temporary, this.path);
  }

  async get<T>(key: string) { await this.load(); return super.get<T>(key); }
  async list<T>(options: { prefix: string; limit?: number }) { await this.load(); return super.list<T>(options); }
  async put(entries: Record<string, unknown>) { await this.load(); await super.put(entries); await this.persist(); }
  async delete(keys: string[]) { await this.load(); const n = await super.delete(keys); if (n) await this.persist(); return n; }
}
