import { isNativeApp } from './native';
/** Helpers for "install the app" (add to home screen). */
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  // Android Chrome / Samsung Internet offer their own install box; keep it for the "Install now" button.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BIPEvent;
    listeners.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    listeners.forEach((f) => f());
  });
}

export function canPromptInstall() {
  return !!deferred;
}
export function onInstallChange(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const d = deferred;
  deferred = null;
  await d.prompt();
  const r = await d.userChoice.catch(() => ({ outcome: 'dismissed' }));
  listeners.forEach((f) => f());
  return r.outcome === 'accepted';
}

const PLAY_APP_KEY = 'kimchi-rating:play-app';
/** Opened inside the Google Play app (Trusted Web Activity). The first page load has an android-app:// referrer. */
export function isPlayApp() {
  try {
    if (document.referrer.startsWith('android-app://')) sessionStorage.setItem(PLAY_APP_KEY, '1');
    return sessionStorage.getItem(PLAY_APP_KEY) === '1';
  } catch {
    return document.referrer.startsWith('android-app://');
  }
}

/** Already opened from the home screen icon, or from the Google Play app. */
export function isStandalone() {
  return (
    isNativeApp ||
    isPlayApp() ||
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
export function looksLikeIPhone() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

const SEEN_KEY = 'kimchi-rating:install-offer-seen';
export function installOfferSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
}
export function markInstallOfferSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* ignore */
  }
}

// Remember on the first page load, before the referrer is lost by in-app navigation.
isPlayApp();
