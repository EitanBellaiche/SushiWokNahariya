/**
 * `sushiwok-state` Worker: hosts the single Durable Object that stores the
 * admin changes, the order counter, admin sessions and login rate limits.
 *
 * It has no public route (workers_dev and preview URLs are off); only the Pages
 * project reaches it, through its STATE Durable Object binding.
 */
import { StateCore } from '../../server/state/core';
import type { StorageLike } from '../../server/state/core';

type Env = { ADMIN_USERNAME?: string; ADMIN_PASSWORD_HASH?: string };
type DurableObjectStateLike = { storage: StorageLike };

export class SushiWokState {
  private readonly core: StateCore;

  constructor(state: DurableObjectStateLike, env: Env) {
    this.core = new StateCore(state.storage, { adminUsername: env.ADMIN_USERNAME, adminPasswordHash: env.ADMIN_PASSWORD_HASH });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return new Response('Not found', { status: 404 });
    let message: unknown;
    try { message = await request.json(); } catch { return Response.json({ error: 'בקשה לא תקינה' }, { status: 400 }); }
    const result = await this.core.handle(message);
    return Response.json(result.body, { status: result.status });
  }
}

export default {
  fetch(): Response {
    return new Response('Not found', { status: 404 });
  },
};
