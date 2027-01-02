import { useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Home } from './screens/Home';
import { EntryForm } from './screens/EntryForm';
import { EntryDetail } from './screens/EntryDetail';
import { Settings } from './screens/Settings';
import { About } from './screens/About';
import { Privacy, Terms } from './screens/Legal';
import { AuthCallback } from './screens/AuthCallback';
import { PublicRanking } from './screens/PublicRanking';
import { CommunityDetail } from './screens/CommunityDetail';
import { Splash } from './screens/Splash';
import { InstallGuide } from './screens/InstallGuide';
import { KimchiBoard } from './screens/KimchiBoard';
import { SignIn } from './screens/SignIn';
import { supabaseConfigured } from './lib/supabase';
import { Toasts } from './components/Toasts';
import { useApp } from './state/AppContext';
import { loadCatalog } from './state/catalog';
import { applyUpdateIfCalm } from './lib/updates';

const SPLASH_MS = 2100;
const SPLASH_KEY = 'kimchi-rating:splash-shown';

export function App() {
  const loc = useLocation();
  // The splash shows once when the app opens on the home screen, never on in-app navigation,
  // and never for shared links or the sign-in return page.
  // Only the first open in a session: a pull-down refresh or an app update does not show it again.
  const [splash, setSplash] = useState(() => {
    if (loc.pathname !== '/') return false;
    try {
      if (sessionStorage.getItem(SPLASH_KEY)) return false;
      sessionStorage.setItem(SPLASH_KEY, '1');
    } catch {
      /* ignore */
    }
    return true;
  });
  const { online, user, authChecked } = useApp();

  useEffect(() => {
    void loadCatalog().catch(() => undefined);
    if (!splash) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = window.setTimeout(() => setSplash(false), reduce ? 1600 : SPLASH_MS);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const h1 = document.querySelector('h1');
    if (loc.pathname !== '/') window.scrollTo(0, 0);
    document.title = h1?.textContent ? `${h1.textContent} · Kimchi Rating` : 'Kimchi Rating';
    // A downloaded app update is switched to on a calm screen, never in the middle of adding a title.
    applyUpdateIfCalm();
  }, [loc.pathname]);

  // Sign-in is required. Only the legal pages, the install guide and the sign-in return page open without it.
  const open = /^\/(privacy|terms|about|install|auth\/callback)\/?$/.test(loc.pathname);
  const needsSignIn = supabaseConfigured && !user && !open;
  if (splash) return <Splash />;
  // Still reading the saved sign-in (a split second): show a blank page, not the sign-in screen.
  if (needsSignIn && !authChecked) return <div className="booting" aria-busy="true" />;
  if (needsSignIn) {
    return (
      <>
        <SignIn />
        <Toasts />
      </>
    );
  }
  return (
    <>
      {!online && <div className="offline-bar" role="status">You are offline. Your diary still works on this device.</div>}
      <div id="app-body">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/add" element={<EntryForm />} />
          <Route path="/entry/:id" element={<EntryDetail />} />
          <Route path="/entry/:id/edit" element={<EntryForm key="edit" />} />
          <Route path="/community/:catalogId" element={<CommunityDetail />} />
          <Route path="/r/:slug" element={<PublicRanking />} />
          <Route path="/board" element={<KimchiBoard />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/about" element={<About />} />
          <Route path="/install" element={<InstallGuide />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
      <Toasts />
    </>
  );
}

function NotFound() {
  return (
    <div className="page narrow empty">
      <h1>Page not found</h1>
      <a className="btn btn-primary" href="/">Go to Top Ranking</a>
    </div>
  );
}
