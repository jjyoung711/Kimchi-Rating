import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/AppContext';
import { BackBar } from './EntryForm';
import { COUNTRIES } from '../state/settings';
import { downloadText, makeBackup, mergeImport, parseBackup, toCsv, type ImportPlan } from '../domain/backup';
import { tagLabel } from '../taxonomy/labels';
import { Sheet } from '../components/Sheet';
import { supabase, supabaseConfigured } from '../lib/supabase';
import type { DiaryEntry } from '../domain/types';

export function Settings() {
  const app = useApp();
  const { user, profile, entries, settings, updateSettings, signInWithGoogle, signOut, toast, saveEntry, deleteAllEntries, updateProfile } = app;
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<(ImportPlan & { errors: string[]; replace: Set<string> }) | null>(null);
  const [importing, setImporting] = useState(false);
  const [nick, setNick] = useState<string | null>(null);
  const [nickBusy, setNickBusy] = useState(false);
  const [del, setDel] = useState(false);
  const [delText, setDelText] = useState('');
  const [busy, setBusy] = useState(false);
  const pendingCount = entries.filter((e) => e.syncState === 'pending').length;
  const stamp = new Date().toISOString().slice(0, 10);

  const exportJson = () => {
    downloadText(`kimchi-rating-backup-${stamp}.json`, JSON.stringify(makeBackup(entries), null, 2), 'application/json');
    toast({ text: `Backup file made with ${entries.length} ${entries.length === 1 ? 'title' : 'titles'}.`, tone: 'ok' });
  };
  const exportCsv = () => downloadText(`kimchi-rating-${stamp}.csv`, toCsv(entries, tagLabel), 'text/csv;charset=utf-8');

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = parseBackup(await file.text());
      const p = mergeImport(entries, parsed.entries);
      setPlan({ ...p, errors: parsed.errors, replace: new Set() });
    } catch (e) {
      toast({ text: (e as Error).message, tone: 'error' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const runImport = async () => {
    if (!plan) return;
    setImporting(true);
    let added = 0;
    let replaced = 0;
    let failed = 0;
    for (const e of plan.toAdd) {
      try {
        await saveEntry(e);
        added++;
      } catch {
        failed++;
      }
    }
    for (const c of plan.conflicts) {
      if (!plan.replace.has(c.existing.id)) continue;
      const merged: DiaryEntry = { ...c.incoming, id: c.existing.id, createdAt: c.existing.createdAt, updatedAt: new Date().toISOString(), syncState: undefined };
      try {
        await saveEntry(merged);
        replaced++;
      } catch {
        failed++;
      }
    }
    setImporting(false);
    setPlan(null);
    toast({
      text: `Import finished: ${added} added${replaced ? `, ${replaced} replaced` : ''}${failed ? `, ${failed} failed` : ''}.`,
      tone: failed ? 'error' : 'ok',
    });
  };

  const deleteAccount = async () => {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.rpc('delete_my_account');
    setBusy(false);
    if (error) {
      toast({ text: 'Could not delete your account. Please try again.', tone: 'error' });
      return;
    }
    setDel(false);
    await signOut();
    toast({ text: 'Your account and its online diary were deleted.', tone: 'ok' });
  };

  return (
    <div className="page narrow">
      <BackBar title="Settings & backup" />

      <section className="card" aria-labelledby="acc-h">
        <h2 id="acc-h">Account</h2>
        {!supabaseConfigured ? (
          <p className="subtle">Saved on this device.</p>
        ) : user ? (
          <>
            {profile && (
              <div className="field">
                <label htmlFor="nick">Nickname</label>
                <div className="row">
                  <input id="nick" value={nick ?? profile.nickname} maxLength={40} onChange={(e) => setNick(e.target.value)} />
                  {nick !== null && nick.trim() && nick.trim() !== profile.nickname && (
                    <button
                      type="button"
                      className="btn"
                      disabled={nickBusy}
                      onClick={async () => {
                        setNickBusy(true);
                        try {
                          await updateProfile({ nickname: nick.trim() });
                          setNick(null);
                          toast({ text: 'Nickname saved.', tone: 'ok' });
                        } catch (e) {
                          toast({ text: (e as Error).message, tone: 'error' });
                        } finally {
                          setNickBusy(false);
                        }
                      }}
                    >
                      Save
                    </button>
                  )}
                </div>
              </div>
            )}
            {pendingCount > 0 && <p className="pill">{pendingCount} waiting to go online</p>}
            <div className="row">
              <button
                type="button"
                className="btn btn-quiet"
                onClick={async () => {
                  if (pendingCount > 0) toast({ text: 'Some changes have not gone online yet. They stay on this device until you sign in again.', tone: 'error' });
                  await signOut();
                }}
              >
                Sign out
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="subtle">Without signing in, your titles stay on this phone only.</p>
            <button type="button" className="btn btn-primary" onClick={() => signInWithGoogle().catch((e) => toast({ text: (e as Error).message, tone: 'error' }))}>
              Sign in with Google
            </button>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="in-h">
        <h2 id="in-h">Put the app on your phone</h2>
        <Link to="/install" className="btn btn-primary">How to install</Link>
      </section>

      <section className="card" aria-labelledby="bk-h">
        <h2 id="bk-h">Backup</h2>
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={exportJson} disabled={!entries.length}>Export backup (JSON)</button>
          <button type="button" className="btn" onClick={exportCsv} disabled={!entries.length}>Export for spreadsheets (CSV)</button>
        </div>
        <label htmlFor="import-file" className="btn import-btn">Import a backup file…</label>
        <input id="import-file" ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
      </section>

      <section className="card" aria-labelledby="pl-h">
        <h2 id="pl-h">Where can I watch?</h2>
        <label htmlFor="set-country" className="sr-only">Country for availability</label>
        <select id="set-country" value={settings.country} onChange={(e) => updateSettings({ country: e.target.value })}>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>{c.label}</option>
          ))}
        </select>
      </section>

      <section className="card" aria-labelledby="ab-h">
        <h2 id="ab-h">About</h2>
        <ul className="link-list">
          <li><Link to="/about">About &amp; data sources</Link></li>
          <li><Link to="/privacy">Privacy</Link></li>
          <li><Link to="/terms">Terms</Link></li>
        </ul>
      </section>

      <section className="card danger-zone" aria-labelledby="rs-h">
        <h2 id="rs-h">Start over</h2>
        <button type="button" className="btn btn-danger" onClick={() => setResetOpen(true)} disabled={!entries.length}>
          Delete all my titles…
        </button>
      </section>

      {user && supabaseConfigured && (
        <section className="card danger-zone" aria-labelledby="dz-h">
          <h2 id="dz-h">Delete my account</h2>
          <button type="button" className="btn btn-danger" onClick={() => setDel(true)}>Delete my account…</button>
        </section>
      )}

      {resetOpen && (
        <Sheet
          title={`Delete all ${entries.length} ${entries.length === 1 ? 'title' : 'titles'}?`}
          onClose={() => !resetting && setResetOpen(false)}
          footer={
            <div className="row">
              <button type="button" className="btn" data-autofocus onClick={() => setResetOpen(false)} disabled={resetting}>Keep them</button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={resetting}
                onClick={async () => {
                  setResetting(true);
                  try {
                    const n = await deleteAllEntries();
                    toast({ text: `Deleted ${n} ${n === 1 ? 'title' : 'titles'}. Your diary is empty.`, tone: 'ok' });
                    setResetOpen(false);
                  } catch (e) {
                    toast({ text: `Could not delete everything. ${(e as Error).message}`, tone: 'error' });
                  } finally {
                    setResetting(false);
                  }
                }}
              >
                {resetting ? 'Deleting…' : `Delete all ${entries.length}`}
              </button>
            </div>
          }
        >
          <p>This cannot be undone.</p>
          <button type="button" className="btn btn-outline" onClick={exportJson}>Export backup first</button>
        </Sheet>
      )}

      {plan && (
        <Sheet
          title="Import backup"
          onClose={() => !importing && setPlan(null)}
          footer={
            <div className="row">
              <button type="button" className="btn" onClick={() => setPlan(null)} disabled={importing}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={runImport} disabled={importing || (plan.toAdd.length === 0 && plan.replace.size === 0)}>
                {importing ? 'Importing…' : 'Import'}
              </button>
            </div>
          }
        >
          <ul className="import-summary">
            <li><strong>{plan.toAdd.length}</strong> new {plan.toAdd.length === 1 ? 'title' : 'titles'} will be added.</li>
            <li><strong>{plan.duplicates.length}</strong> already in your diary will be skipped.</li>
            {plan.errors.length > 0 && <li><strong>{plan.errors.length}</strong> could not be read and will be skipped.</li>}
          </ul>
          {plan.conflicts.length > 0 && (
            <fieldset className="tag-picker">
              <legend>{plan.conflicts.length} titles are different in the backup</legend>
              <p className="hint">Your current entry is kept unless you tick it to use the backup version.</p>
              {plan.conflicts.map((c) => (
                <label key={c.existing.id} className="check">
                  <input
                    type="checkbox"
                    checked={plan.replace.has(c.existing.id)}
                    onChange={(ev) => {
                      const next = new Set(plan.replace);
                      if (ev.target.checked) next.add(c.existing.id);
                      else next.delete(c.existing.id);
                      setPlan({ ...plan, replace: next });
                    }}
                  />
                  Use backup version of “{c.existing.title}”
                </label>
              ))}
            </fieldset>
          )}
          {plan.errors.length > 0 && (
            <details>
              <summary>Show skipped items</summary>
              <ul>{plan.errors.slice(0, 50).map((x) => <li key={x}>{x}</li>)}</ul>
            </details>
          )}
        </Sheet>
      )}

      {del && (
        <Sheet
          title="Delete my account?"
          onClose={() => setDel(false)}
          footer={
            <div className="row">
              <button type="button" className="btn" data-autofocus onClick={() => setDel(false)}>Keep my account</button>
              <button type="button" className="btn btn-danger" disabled={busy || delText.trim().toUpperCase() !== 'DELETE'} onClick={deleteAccount}>
                {busy ? 'Deleting…' : 'Delete forever'}
              </button>
            </div>
          }
        >
          <p>Your online diary and nickname will be deleted. Others will no longer see your ratings.</p>
          <label htmlFor="del-confirm">Type DELETE to confirm</label>
          <input id="del-confirm" value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" />
        </Sheet>
      )}
    </div>
  );
}
