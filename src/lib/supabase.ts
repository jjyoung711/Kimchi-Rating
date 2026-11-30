import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Only the public project URL and the publishable (sb_publishable_...) key belong here.
// Never put a secret / service_role key or a Google client secret in VITE_ variables.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Refuse keys that must never be in a browser (secret keys or a service_role JWT). */
export function isUnsafeBrowserKey(k: string | undefined): boolean {
  if (!k) return false;
  if (k.startsWith('sb_secret_')) return true;
  const parts = k.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      return payload?.role === 'service_role';
    } catch {
      return false;
    }
  }
  return false;
}

const unsafe = isUnsafeBrowserKey(key);
if (unsafe) console.error('VITE_SUPABASE_PUBLISHABLE_KEY looks like a secret key. Online features are turned off. Use the sb_publishable_ key.');

export const supabaseConfigured = Boolean(url && key && !unsafe);

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export const AUTH_CALLBACK_PATH = '/auth/callback';

export function authRedirectUrl() {
  return `${window.location.origin}${AUTH_CALLBACK_PATH}`;
}
