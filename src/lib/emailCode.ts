/**
 * The address a sign-in code was sent to. Kept on the device because phones often
 * reload an installed web app while the person is away in their mail app.
 */
const KEY = 'kimchi-rating:email-code';
const KEEP_MS = 60 * 60 * 1000;

export function savePendingEmail(email: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ email, at: Date.now() }));
  } catch {
    /* ignore */
  }
}

export function loadPendingEmail(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (typeof v?.email === 'string' && Date.now() - v.at < KEEP_MS) return v.email;
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  return null;
}

export function clearPendingEmail() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Plain words for the errors a person can do something about. */
export function emailCodeError(code: string | undefined): string {
  if (code === 'otp_expired') return 'That code is not right or is too old. Check the newest email, or send a new code.';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'Too many tries. Please wait a few minutes and try again.';
  if (code === 'validation_failed' || code === 'email_address_invalid') return 'Please check the email address.';
  return 'Email sign-in is not available right now. Please try again later.';
}
