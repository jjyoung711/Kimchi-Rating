/**
 * App updates without interrupting anyone.
 * A new version is downloaded in the background, then switched to (one quick reload) only at a calm moment:
 * when the person is on a list screen, never while they are adding or editing a title.
 * The diary itself lives in IndexedDB / the database and is never touched by an update.
 */
let apply: ((reload?: boolean) => Promise<void>) | null = null;
let waiting = false;
let registration: ServiceWorkerRegistration | null = null;

const busy = () => /^\/(add|entry\/[^/]+\/edit)\/?$/.test(window.location.pathname) || !!document.querySelector('.sheet');

export function applyUpdateIfCalm() {
  if (!waiting || !apply || busy()) return;
  waiting = false;
  void apply(true);
}

export async function startUpdates() {
  const { registerSW } = await import('virtual:pwa-register');
  apply = registerSW({
    immediate: true,
    onNeedRefresh() {
      waiting = true;
      applyUpdateIfCalm();
    },
    // A phone app left open for days still picks up new versions: check when it comes back on screen, and hourly.
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      registration = reg;
      const check = () => {
        if (navigator.onLine) void reg.update().catch(() => undefined);
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
        else applyUpdateIfCalm();
      });
      window.setInterval(check, 60 * 60 * 1000);
    },
  });
}

/** Pull-to-refresh: look for a new version now; if one is ready, switch to it. */
export async function checkForUpdateNow() {
  if (registration && navigator.onLine) await registration.update().catch(() => undefined);
  applyUpdateIfCalm();
}
