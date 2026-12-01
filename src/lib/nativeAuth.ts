import type { SupabaseClient } from '@supabase/supabase-js';
import { NATIVE_AUTH_CALLBACK } from './native';

/**
 * Google sign-in inside the iPhone app. Google does not allow sign-in inside an app's own web view,
 * so the Google page opens in Safari's in-app browser and comes back through com.kimchirating.app://auth/callback.
 */
export async function nativeGoogleSignIn(supabase: SupabaseClient) {
  const { Browser } = await import('@capacitor/browser');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: NATIVE_AUTH_CALLBACK, skipBrowserRedirect: true },
  });
  if (error || !data?.url) throw new Error('Google sign-in is not available right now. Please try again later.');
  await Browser.open({ url: data.url, presentationStyle: 'popover' });
}

let listening = false;

/** Finish a Google sign-in when the app is opened through com.kimchirating.app://auth/callback?code=... */
export async function listenForNativeAuthReturn(supabase: SupabaseClient, onError: (msg: string) => void) {
  if (listening) return;
  listening = true;
  const { App } = await import('@capacitor/app');
  const { Browser } = await import('@capacitor/browser');
  await App.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith(NATIVE_AUTH_CALLBACK)) return;
    try {
      await Browser.close();
    } catch {
      /* already closed */
    }
    const u = new URL(url);
    const params = new URLSearchParams(u.search + u.hash.replace(/^#/, '&'));
    const err = params.get('error_description') || params.get('error');
    if (err) return onError(err.replace(/\+/g, ' '));
    const code = params.get('code');
    if (!code) return onError('Sign-in did not finish. Please try again.');
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) onError('Sign-in did not finish. Please try again.');
  });
}

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Sign in with Apple (iPhone app only), using Apple's own sign-in sheet. */
export async function nativeAppleSignIn(supabase: SupabaseClient) {
  const { SignInWithApple } = await import('@capacitor-community/apple-sign-in');
  const rawNonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  let token: string | null = null;
  try {
    const res = await SignInWithApple.authorize({
      clientId: 'com.kimchirating.app',
      redirectURI: NATIVE_AUTH_CALLBACK,
      scopes: 'email name',
      nonce: await sha256Hex(rawNonce),
    });
    token = res.response.identityToken;
  } catch (e) {
    // Closing Apple's sheet is not an error worth showing.
    if (/cancel|1001/i.test(String((e as Error)?.message ?? e))) return;
    throw new Error('Apple sign-in did not work. Please try again.');
  }
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token, nonce: rawNonce });
  if (error) throw new Error('Apple sign-in is not available right now. Please try again later.');
}
