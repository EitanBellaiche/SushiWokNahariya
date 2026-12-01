import { StateCore } from './core';
import type { CoreConfig, CoreMessage, CoreResult, StorageLike } from './core';

/** How the API reaches the state core: in-process locally, or through the Durable Object in production. */
export type StateStore = { call(message: CoreMessage): Promise<CoreResult> };

export function localStore(storage: StorageLike, config: CoreConfig): StateStore {
  const core = new StateCore(storage, config);
  return { call: (message) => core.handle(message) };
}

/** Minimal shape of a Durable Object namespace binding, so this file needs no Cloudflare type package. */
export type DurableObjectNamespaceLike = {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(input: string, init?: RequestInit): Promise<Response> };
};

/** All state lives in one Durable Object instance, so every operation is serialized in one place. */
export function durableObjectStore(namespace: DurableObjectNamespaceLike): StateStore {
  const stub = namespace.get(namespace.idFromName('sushiwok-main'));
  return {
    async call(message) {
      const response = await stub.fetch('https://state.internal/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message) });
      return { status: response.status, body: await response.json() as Record<string, unknown> };
    },
  };
}
