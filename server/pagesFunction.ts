import { handleRequest } from './handler';
import { durableObjectStore } from './state/store';
import type { DurableObjectNamespaceLike } from './state/store';

/**
 * Cloudflare Pages Function for every /api/* route. All persistent state lives
 * in the `sushiwok-state` Worker's Durable Object, bound to the Pages project as
 * STATE (see worker/README.md). Without that binding the API refuses to run,
 * rather than hand out order numbers that would not be persisted.
 */
type Env = { STATE?: DurableObjectNamespaceLike };

export const onRequest = ({ request, env }: { request: Request; env: Env }) => {
  if (!env.STATE) {
    return Response.json({ error: 'מערכת ההזמנות אינה זמינה כרגע. נא להתקשר למסעדה.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  return handleRequest(request, durableObjectStore(env.STATE));
};
