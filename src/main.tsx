import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { applyAdminState, resolveStoredState } from './admin/state';
import './index.css';

/**
 * Admin changes (prices, hidden dishes, hours, settings) are applied before the
 * first render, so the menu never flashes stale prices. If they cannot be
 * loaded, the site shows the menu from code; the order API still enforces the
 * saved changes, so nothing can be ordered at a wrong price.
 */
async function loadAdminChanges() {
  try {
    const response = await fetch('/api/state', { signal: AbortSignal.timeout(3000) });
    if (response.ok) applyAdminState(resolveStoredState((await response.json()).state));
  } catch {
    // Offline or API unavailable: keep the code defaults.
  }
}

loadAdminChanges().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});
