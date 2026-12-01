import { Capacitor } from '@capacitor/core';

/** True inside the iPhone app (App Store build). False on the website / installed PWA. */
export const isNativeApp = Capacitor.isNativePlatform();
export const isIosApp = isNativeApp && Capacitor.getPlatform() === 'ios';

/** The public website. Links people share must point here, not at the app's internal address. */
export const PUBLIC_ORIGIN = 'https://kimchirating.netlify.app';

/** Where Google sign-in returns to inside the iPhone app (a link only this app opens). */
export const NATIVE_AUTH_CALLBACK = 'com.kimchirating.app://auth/callback';

/** Address used for links that leave the app (share links etc). */
export function publicOrigin(): string {
  return isNativeApp ? PUBLIC_ORIGIN : window.location.origin;
}

/** A light tap feel on the phone. Does nothing on the website. */
export async function tapFeel() {
  if (!isNativeApp) return;
  try {
    const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* ignore */
  }
}
