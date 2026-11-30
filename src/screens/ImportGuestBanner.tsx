import { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import { LocalRepo } from '../storage/repo';
import { mergeImport } from '../domain/backup';
import type { DiaryEntry } from '../domain/types';

const doneKey = (uid: string) => `kimchi-rating:guest-import-done:${uid}`;

/**
 * After the first sign-in, offer to copy entries saved on this device (guest diary) into the account.
 * Nothing is copied automatically, and imported entries are not public unless the user chooses.
 */
export function ImportGuestBanner() {
  const { user, entries, saveEntry, toast, ready } = useApp();
  const [guest, setGuest] = useState<DiaryEntry[]>([]);
  const [keepPrivate, setKeepPrivate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!user) return;
    try {
      if (localStorage.getItem(doneKey(user.id))) return setHidden(true);
    } catch {
      /* ignore */
    }
    new LocalRepo('guest')
      .list()
      .then(setGuest)
      .catch(() => setGuest([]));
  }, [user]);

  if (!user || hidden || !ready || !guest.length) return null;
  const plan = mergeImport(entries, guest);
  const finish = () => {
    try {
      localStorage.setItem(doneKey(user.id), new Date().toISOString());
    } catch {
      /* ignore */
    }
    setHidden(true);
  };

  const run = async () => {
    setBusy(true);
    let ok = 0;
    let failed = 0;
    for (const e of plan.toAdd) {
      try {
        await saveEntry({ ...e, keepPrivate: keepPrivate || e.keepPrivate, syncState: undefined });
        ok++;
      } catch {
        failed++;
      }
    }
    setBusy(false);
    toast({
      text: `Copied ${ok} ${ok === 1 ? 'title' : 'titles'} to your account.${plan.duplicates.length ? ` ${plan.duplicates.length} already there were skipped.` : ''}${failed ? ` ${failed} could not be copied.` : ''}`,
      tone: failed ? 'error' : 'ok',
    });
    if (!failed) finish();
  };

  return (
    <section className="notice" aria-labelledby="imp-h">
      <h2 id="imp-h" className="notice-title">
        Copy this device’s diary to your account?
      </h2>
      <p>
        This device has {guest.length} {guest.length === 1 ? 'title' : 'titles'} saved without an account.
        {plan.duplicates.length > 0 && ` ${plan.duplicates.length} of them are already in your account and will be skipped.`}
      </p>
      <label className="check">
        <input type="checkbox" checked={keepPrivate} onChange={(e) => setKeepPrivate(e.target.checked)} />
        Keep copied titles private (not shared, not in Community Ranking)
      </label>
      <div className="row">
        <button type="button" className="btn btn-primary" disabled={busy || plan.toAdd.length === 0} onClick={run}>
          {busy ? 'Copying…' : `Copy ${plan.toAdd.length} ${plan.toAdd.length === 1 ? 'title' : 'titles'}`}
        </button>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={finish}>
          Not now
        </button>
      </div>
      <p className="hint">The copy on this device stays as it is.</p>
    </section>
  );
}
