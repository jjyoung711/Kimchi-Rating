import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneMock, type Scene } from '../components/PhoneMock';
import { IconBack, IconClose } from '../components/Icons';
import { canPromptInstall, isStandalone, looksLikeIPhone, markInstallOfferSeen, onInstallChange, promptInstall } from '../lib/install';
import { goBack } from '../lib/nav';
import { useApp } from '../state/AppContext';

type Phone = 'iphone' | 'other';
interface GuideStep {
  scene: Scene;
  title: string;
  sub?: string;
}

const IPHONE: GuideStep[] = [
  { scene: 'ios-safari', title: 'Open this page in Safari', sub: 'Safari is the blue compass app.' },
  { scene: 'ios-share', title: 'Tap the Share button', sub: 'The square with an arrow, at the bottom. Don’t see it? Tap ••• first.' },
  { scene: 'ios-sheet', title: 'Tap “Add to Home Screen”', sub: 'Slide the list up if you don’t see it.' },
  { scene: 'ios-confirm', title: 'Tap “Add”', sub: 'At the top right.' },
  { scene: 'home', title: 'All done!', sub: 'Tap the kimchi on your home screen to open the app.' },
];
const OTHER: GuideStep[] = [
  { scene: 'and-chrome', title: 'Tap the three dots ⋮', sub: 'At the top right. On Samsung Internet, tap ≡ at the bottom.' },
  { scene: 'and-menu', title: 'Tap “Add to Home screen”', sub: 'It may say “Install app”.' },
  { scene: 'and-confirm', title: 'Tap “Install”', sub: 'Or “Add”.' },
  { scene: 'home', title: 'All done!', sub: 'Tap the kimchi on your home screen to open the app.' },
];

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
  const steps = phone === 'iphone' ? IPHONE : phone === 'other' ? OTHER : [];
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
          <button type="button" className="icon-btn" onClick={back}>
            <IconBack />
            <span>Back</span>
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
        <button type="button" className="icon-btn" onClick={() => goBack(navigate)}>
          <IconClose />
          <span className="lbl">Close</span>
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
                <button type="button" className={`type-card${looksLikeIPhone() ? ' is-suggested' : ''}`} onClick={() => choose('iphone')}>
                  <span className="phone-ico" aria-hidden="true" />
                  <span className="type-name">iPhone</span>
                </button>
                <button type="button" className={`type-card${!looksLikeIPhone() ? ' is-suggested' : ''}`} onClick={() => choose('other')}>
                  <span className="phone-ico is-android" aria-hidden="true" />
                  <span className="type-name">Other phones</span>
                  <span className="type-note">Galaxy, Android</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className="flow-q" tabIndex={-1} ref={headRef}>
                {step.title}
              </h2>
              {step.sub && <p className="flow-sub">{step.sub}</p>}
              {phone === 'other' && i === 0 && canPrompt && (
                <button type="button" className="btn btn-primary btn-big btn-wide install-now" onClick={() => void installNow()}>
                  Install now
                </button>
              )}
              <div className="mock-wrap">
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
