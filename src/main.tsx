import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { AppProvider } from './state/AppContext';
import './styles.css';
import './lib/install';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);

// Offline support (service worker). Updates install quietly; the diary is in IndexedDB and is never touched by updates.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register')
    .then(({ registerSW }) =>
      registerSW({
        immediate: true,
        // A phone app left open for days still picks up new versions: check when it comes back to the screen, and hourly.
        onRegisteredSW(_url, reg) {
          if (!reg) return;
          const check = () => {
            if (navigator.onLine) void reg.update().catch(() => undefined);
          };
          document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
          window.setInterval(check, 60 * 60 * 1000);
        },
      }),
    )
    .catch(() => undefined);
}
