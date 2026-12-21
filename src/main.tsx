import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

/**
 * Offline shell: register the generated service worker for the production web
 * build only. Desktop builds (and file:// or non-secure contexts) never register
 * one, and registration failures are ignored so the app keeps working online.
 */
function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (import.meta.env.MODE === 'desktop') return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const { protocol, hostname } = window.location;
  const secure = protocol === 'https:' || hostname === 'localhost' || hostname === '127.0.0.1';
  if (!secure) return;
  const base = import.meta.env.BASE_URL || '/';
  const swUrl = `${base}sw.js`;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(swUrl, { scope: base }).catch(() => undefined);
  });
}

registerServiceWorker();
