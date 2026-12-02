import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneMock, type Scene } from '../components/PhoneMock';
import { IconBack, IconClose } from '../components/Icons';
import { canPromptInstall, isStandalone, looksLikeIPhone, markInstallOfferSeen, onInstallChange, promptInstall } from '../lib/install';
import { goBack } from '../lib/nav';
import { useApp } from '../state/AppContext';

type Phone = 'iphone' | 'samsung' | 'chrome';
interface GuideStep {
  scene: Scene;
  title: string;
  sub?: string;
}

// Checked against the current browsers on 2026-12-02 (iOS 26 Safari, Chrome for Android, Samsung Internet).
const IPHONE: GuideStep[] = [
  { scene: 'ios-safari', title: 'Open this page in Safari' },
  { scene: 'ios-more', title: 'Tap •••', sub: 'Bottom right. Older iPhones: tap Share.' },
  { scene: 'ios-menu', title: 'Tap “Share”' },
  { scene: 'ios-sheet', title: 'Tap “Add to Home Screen”', sub: 'Slide the list up. Not there? Tap “View More”.' },
  { scene: 'ios-confirm', title: 'Tap “Add”', sub: 'Top right. Keep “Open as Web App” on.' },
  { scene: 'home', title: 'All done!' },
];
const SAMSUNG: GuideStep[] = [
  { scene: 'sam-page', title: 'Tap ≡', sub: 'Bottom right.' },
  { scene: 'sam-menu', title: 'Tap “Add page to”' },
  { scene: 'sam-addto', title: 'Tap “Home screen”' },
  { scene: 'sam-confirm', title: 'Tap “Add”', sub: 'It may say “Install”.' },
  { scene: 'home', title: 'All done!' },
];
const CHROME: GuideStep[] = [
  { scene: 'and-chrome', title: 'Tap ⋮', sub: 'Top right.' },
  { scene: 'and-menu', title: 'Tap “Add to Home screen”', sub: 'It may say “Install app” or “Install and create shortcut”.' },
  { scene: 'and-confirm', title: 'Tap “Install”', sub: 'It may say “Add”.' },
  { scene: 'home', title: 'All done!' },
];
const STEPS: Record<Phone, GuideStep[]> = { iphone: IPHONE, samsung: SAMSUNG, chrome: CHROME };

function guessPhone(): Phone {
  if (looksLikeIPhone()) return 'iphone';
  if (/SamsungBrowser/i.test(navigator.userAgent)) return 'samsung';
  return 'chrome';
}

/** "Put the app on your phone": pick iPhone or other phones, then one picture per step. */
export function InstallGuide() {
  const navigate = useNavigate();
  const { toast } = useApp();
  const [phone, setPhone] = useState<Phone | null>(null);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [canPrompt, setCanPrompt] = useState(canPromptInstall());
  useEffect(() => {
    markInstallOfferSeen();
    return onInstallChange(() => setCanPrompt(canPromptInstall()));
  }, []);
  const steps = phone ? STEPS[phone] : [];
  const suggested = guessPhone();
  const step = steps[i];
  const headRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    headRef.current?.focus({ preventScroll: true });
  }, [phone, i]);

  const next = () => {
    setDir('fwd');
    if (i < steps.length - 1) setI(i + 1);
    else goBack(navigate);
  };
  const back = () => {
    setDir('back');
    if (phone && i > 0) setI(i - 1);
    else if (phone) setPhone(null);
    else goBack(navigate);
  };
  const choose = (p: Phone) => {
    setDir('fwd');
    setI(0);
    setPhone(p);
  };
  const installNow = async () => {
    const ok = await promptInstall();
    if (ok) toast({ text: 'Kimchi Rating is on your home screen.', tone: 'ok' });
  };

  const key = phone ? `${phone}-${i}` : 'choose';
  return (
    <div className="flow install">
      <header className="flow-top">
        {phone ? (
          <button type="button" className="icon-btn icon-only" onClick={back} aria-label="Back">
            <IconBack />
          </button>
        ) : (
          <span />
        )}
        <div>
          {phone && (
            <>
              <div className="flow-progress" aria-hidden="true">
                <span style={{ width: `${Math.round(((i + 1) / steps.length) * 100)}%` }} />
              </div>
              <p className="flow-step-count">
                Step {i + 1} of {steps.length}
              </p>
            </>
          )}
        </div>
        <button type="button" className="icon-btn icon-only" onClick={() => goBack(navigate)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      <h1 className="sr-only">Put Kimchi Rating on your phone</h1>
      <div className="flow-viewport">
        <div key={key} className={`flow-panel anim-${dir}`}>
          {!phone ? (
            <>
              <h2 className="flow-q" tabIndex={-1} ref={headRef}>
                Which phone do you have?
              </h2>
              {isStandalone() && <p className="flow-sub">The app is already on this phone.</p>}
              <div className="phone-choice">
                {(
                  [
                    ['iphone', 'iPhone', 'Safari'],
                    ['samsung', 'Galaxy', 'Samsung Internet'],
                    ['chrome', 'Android', 'Chrome'],
                  ] as const
                ).map(([p, name, note]) => (
                  <button key={p} type="button" className={`type-card${suggested === p ? ' is-suggested' : ''}`} onClick={() => choose(p)}>
                    <BrowserIcon kind={p} />
                    <span>
                      <span className="type-name">{name}</span>
                      <span className="type-note">{note}</span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 className="flow-q" tabIndex={-1} ref={headRef}>
                {step.title}
              </h2>
              {step.sub && <p className="flow-sub">{step.sub}</p>}
              {phone === 'chrome' && i === 0 && canPrompt && (
                <button type="button" className="btn btn-primary btn-big btn-wide install-now" onClick={() => void installNow()}>
                  Install now
                </button>
              )}
              <div className={`mock-wrap${(step.sub?.length ?? 0) > 40 ? ' is-short' : ''}`}>
                <PhoneMock scene={step.scene} />
              </div>
            </>
          )}
        </div>
        {phone && (
          <div className="flow-bar">
            <button type="button" className="btn btn-primary" onClick={next}>
              {i < steps.length - 1 ? 'Next' : 'Done'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Small drawings of each browser's app icon (our own, simplified). */
function BrowserIcon({ kind }: { kind: Phone }) {
  return (
    <svg className="browser-ico" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {kind === 'iphone' && (
        <>
          <circle cx="24" cy="24" r="21" fill="#1a8cff" />
          <circle cx="24" cy="24" r="17" fill="#fff" />
          <path d="M30 18l-4 8-8 4 4-8z" fill="#e5392b" />
          <path d="M18 30l4-8 4 4z" fill="#9aa4ad" />
        </>
      )}
      {kind === 'samsung' && (
        <>
          <circle cx="24" cy="24" r="21" fill="#6a5cff" />
          <ellipse cx="24" cy="24" rx="15" ry="6.5" fill="none" stroke="#fff" strokeWidth="2.6" transform="rotate(-30 24 24)" />
          <circle cx="24" cy="24" r="7" fill="#fff" />
        </>
      )}
      {kind === 'chrome' && (
        <>
          <path d="M24 24L5.81 13.5A21 21 0 0 1 42.19 13.5z" fill="#ea4335" />
          <path d="M24 24L42.19 13.5A21 21 0 0 1 24 45z" fill="#fbbc04" />
          <path d="M24 24L24 45A21 21 0 0 1 5.81 13.5z" fill="#34a853" />
          <circle cx="24" cy="24" r="10" fill="#fff" />
          <circle cx="24" cy="24" r="7.5" fill="#4285f4" />
        </>
      )}
    </svg>
  );
}
