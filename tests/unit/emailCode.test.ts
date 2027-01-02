import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearPendingEmail, emailCodeError, loadPendingEmail, savePendingEmail } from '../../src/lib/emailCode';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

describe('email code sign-in', () => {
  afterEach(() => {
    store.clear();
    vi.useRealTimers();
  });

  it('remembers the address while the person is in their mail app, then forgets it', () => {
    vi.useFakeTimers();
    savePendingEmail('a@b.com');
    vi.advanceTimersByTime(59 * 60 * 1000);
    expect(loadPendingEmail()).toBe('a@b.com');
    vi.advanceTimersByTime(2 * 60 * 1000);
    expect(loadPendingEmail()).toBeNull();
    savePendingEmail('a@b.com');
    clearPendingEmail();
    expect(loadPendingEmail()).toBeNull();
  });

  it('explains a wrong code and falls back for anything unknown', () => {
    expect(emailCodeError('otp_expired')).toMatch(/code is not right/);
    expect(emailCodeError(undefined)).toMatch(/not available/);
  });
});
