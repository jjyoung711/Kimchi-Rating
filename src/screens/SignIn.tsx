import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KimchiIcon } from '../components/KimchiIcon';
import { useApp } from '../state/AppContext';
import { isIosApp, isNativeApp } from '../lib/native';

/** First screen for anyone not signed in. The app cannot be used without an account (Google, or Apple in the iPhone app). */
export function SignIn() {
  const { signInWithGoogle, signInWithApple, toast } = useApp();
  const [busy, setBusy] = useState<null | 'google' | 'apple'>(null);
  return (
    <main className="signin">
      <div className="signin-hero">
        <KimchiIcon size={148} />
        <h1 className="splash-title">Kimchi Rating</h1>
        <p className="splash-sub">My K-Content Diary</p>
      </div>
      <div className="signin-actions">
        {isIosApp && (
          <button
            type="button"
            className="btn btn-wide btn-apple"
            disabled={busy !== null}
            onClick={async () => {
              setBusy('apple');
              try {
                await signInWithApple();
              } catch (e) {
                toast({ text: (e as Error).message, tone: 'error' });
              }
              setBusy(null);
            }}
          >
            <AppleLogo />
            {busy === 'apple' ? 'Opening Apple…' : 'Sign in with Apple'}
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary btn-wide btn-google"
          disabled={busy !== null}
          onClick={async () => {
            setBusy('google');
            try {
              await signInWithGoogle();
              // In the iPhone app Google opens on top; let the button work again if the person closes it.
              if (isNativeApp) window.setTimeout(() => setBusy(null), 1500);
            } catch (e) {
              toast({ text: (e as Error).message, tone: 'error' });
              setBusy(null);
            }
          }}
        >
          <GoogleG />
          {busy === 'google' ? 'Opening Google…' : 'Sign in with Google'}
        </button>
        {!isNativeApp && <Link to="/install" className="btn btn-quiet btn-wide">How to install the app</Link>}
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

function AppleLogo() {
  return (
    <span className="apple-logo" aria-hidden="true">
      <svg viewBox="0 0 384 512" width="20" height="22" fill="currentColor">
        <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
      </svg>
    </span>
  );
}
