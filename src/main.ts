/** Entry point: start the app and register the service worker (offline use). */
import { App } from './app.ts';

function start(): void {
  const root = document.getElementById('app');
  if (!root) return;
  new App(root);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    const register = () =>
      navigator.serviceWorker.register('./sw.js').catch(() => {
        /* offline support unavailable; the app still works online */
      });
    if (document.readyState === 'complete') void register();
    else window.addEventListener('load', () => void register());
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
