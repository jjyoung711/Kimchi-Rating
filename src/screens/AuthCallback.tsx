import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

/** Google sign-in returns here (/auth/callback). Supabase finishes the sign-in, then we go back to where the user was. */
export function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search + window.location.hash.replace(/^#/, '&'));
    const urlError = params.get('error_description') || params.get('error');
    if (urlError) {
      setError(urlError.replace(/\+/g, ' '));
      return;
    }
    if (!supabase) {
      setError('Online accounts are not set up for this app yet.');
      return;
    }
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      let back = '/';
      try {
        back = sessionStorage.getItem('kimchi-rating:after-login') || '/';
        sessionStorage.removeItem('kimchi-rating:after-login');
      } catch {
        /* ignore */
      }
      if (!back.startsWith('/') || back.startsWith('//') || back.startsWith('/auth/')) back = '/';
      navigate(back, { replace: true });
    };
    // supabase-js exchanges the ?code= automatically (PKCE). getSession waits for that.
    supabase.auth.getSession().then(({ data, error: e }) => {
      if (e) setError(e.message);
      else if (data.session) go();
    });
    const { data } = supabase.auth.onAuthStateChange((_ev, s) => s && go());
    const t = window.setTimeout(() => !done && setError('Sign-in did not finish. Please try again.'), 15000);
    return () => {
      data.subscription.unsubscribe();
      window.clearTimeout(t);
    };
  }, [navigate]);

  return (
    <div className="page narrow">
      {error ? (
        <div className="empty">
          <h1>Sign-in did not work</h1>
          <p>{error}</p>
          <Link className="btn btn-primary" to="/">Back to Kimchi Rating</Link>
        </div>
      ) : (
        <p className="subtle center">Signing you in…</p>
      )}
    </div>
  );
}
