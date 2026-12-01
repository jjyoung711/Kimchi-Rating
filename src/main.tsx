import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { AppProvider } from './state/AppContext';
import './styles.css';
import './lib/install';
import { isNativeApp } from './lib/native';

if (isNativeApp) document.documentElement.classList.add('native-app');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);

// Offline support (service worker) and quiet updates: see src/lib/updates.ts.
// The iPhone app already has every file inside it, so it needs no service worker.
if ('serviceWorker' in navigator && import.meta.env.PROD && !isNativeApp) void import('./lib/updates').then((m) => m.startUpdates());
