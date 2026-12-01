/**
 * Request handler for the Node server (server/index.mjs) and the Vite dev
 * middleware. State is kept in a JSON file (STATE_FILE, default
 * .data/sushiwok-state.json); admin credentials come from ADMIN_USERNAME and
 * ADMIN_PASSWORD_HASH. Production on Cloudflare uses the Durable Object instead.
 */
import { resolve } from 'node:path';
import { handleRequest } from './handler';
import { FileStorage } from './state/fileStorage';
import { localStore } from './state/store';
import type { StateStore } from './state/store';

let store: StateStore | null = null;

function nodeStore(): StateStore {
  store ??= localStore(new FileStorage(resolve(process.env.STATE_FILE || '.data/sushiwok-state.json')), {
    adminUsername: process.env.ADMIN_USERNAME,
    adminPasswordHash: process.env.ADMIN_PASSWORD_HASH,
  });
  return store;
}

export function handleNodeRequest(request: Request): Promise<Response> {
  return handleRequest(request, nodeStore());
}
