import { useTranslation } from '../i18n/LocaleContext';
import React from 'react';
import { getStoreStatus } from '../data/hours';
import type { StoreStatus } from '../data/hours';
import { applyScheduleState, resolveStoredState } from '../admin/state';

const REFRESH_MS = 2 * 60_000;

/**
 * Re-derives store open/closed status periodically so the UI updates live across
 * an opening/closing boundary, and re-reads the admin's hours and pause switch
 * so an open page notices "stop orders" without a refresh (the server enforces
 * it immediately either way).
 */
export function useStoreStatus(): StoreStatus {
  const t = useTranslation();
  const [status, setStatus] = React.useState<StoreStatus>(() => getStoreStatus(undefined, t));

  React.useEffect(() => {
    const tick = () => setStatus(getStoreStatus(undefined, t));
    const refresh = async () => {
      try {
        const response = await fetch('/api/state', { signal: AbortSignal.timeout(5000) });
        if (response.ok) applyScheduleState(resolveStoredState((await response.json()).state));
      } catch {
        // Keep the last known schedule.
      }
      tick();
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    const statusTimer = setInterval(tick, 30_000);
    const refreshTimer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(statusTimer); clearInterval(refreshTimer); document.removeEventListener('visibilitychange', onVisible); };
  }, [t]);

  return status;
}
