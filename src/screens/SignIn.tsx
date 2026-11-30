import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KimchiIcon } from '../components/KimchiIcon';
import { useApp } from '../state/AppContext';

/** First screen for anyone not signed in. The app cannot be used without a Google account. */
export function SignIn() {
  const { signInWithGoogle, toast } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <main className="signin">
      <div className="signin-hero">
        <KimchiIcon size={148} />
        <h1 className="splash-title">Kimchi Rating</h1>
        <p className="splash-sub">My K-Content Diary</p>
      </div>
      <div className="signin-actions">
        <button
          type="button"
          className="btn btn-primary btn-wide btn-google"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await signInWithGoogle();
            } catch (e) {
              toast({ text: (e as Error).message, tone: 'error' });
              setBusy(false);
            }
          }}
        >
          <GoogleG />
          {busy ? 'Opening Google…' : 'Sign in with Google'}
        </button>
        <Link to="/install" className="btn btn-quiet btn-wide">How to install the app</Link>
        <p className="signin-legal">
          <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link>
        </p>
      </div>
    </main>
  );
}

function GoogleG() {
  return (
    <span className="google-g" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="22" height="22">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.3 5.7c4.3-4 7-9.8 7-17z" />
        <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.2C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.9-6.1z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.3-5.7c-2 1.4-4.7 2.3-8.6 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
      </svg>
    </span>
  );
}
