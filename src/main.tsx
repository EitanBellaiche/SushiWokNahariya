import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { applyAdminState, resolveStoredState } from './admin/state';
import './index.css';
import { direction, getLocale } from './i18n/locale';

const locale = getLocale(window.location.pathname);
document.documentElement.lang = locale;
document.documentElement.dir = direction(locale);

// Apply live prices and availability before enabling the interactive menu.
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
