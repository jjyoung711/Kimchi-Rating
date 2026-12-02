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
import { isNativeApp } from '../lib/native';
import { blockedPeople, unblockAll } from '../lib/blocked';

export function Settings() {
  const app = useApp();
  const { user, profile, entries, settings, updateSettings, signInWithGoogle, signOut, toast, saveEntry, deleteAllEntries, updateProfile } = app;
  const [resetOpen, setResetOpen] = useState(false);
  const [blockedCount, setBlockedCount] = useState(() => blockedPeople().length);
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
    <div className="page narrow settings-page">
      <BackBar title="Settings" />

      <section className="card" aria-labelledby="acc-h">
        <div className="section-head">
          <h2 id="acc-h">{user && profile ? <label htmlFor="nick">Nickname</label> : 'Account'}</h2>
          {supabaseConfigured && user && (
            <button
                  type="button"
                  className="signout-link"
                  onClick={async () => {
                    if (pendingCount > 0) toast({ text: 'Some changes have not gone online yet. They stay on this device until you sign in again.', tone: 'error' });
                    await signOut();
                  }}
                >
                  Sign out
                </button>
          )}
        </div>
        {!supabaseConfigured ? (
          <p className="subtle">Saved on this device.</p>
        ) : user ? (
          <>
            {profile && (
              <div className="field">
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
          </>
        ) : (
          <>
            <button type="button" className="btn btn-primary" onClick={() => signInWithGoogle().catch((e) => toast({ text: (e as Error).message, tone: 'error' }))}>
              Sign in with Google
            </button>
          </>
        )}
      </section>

      {!isNativeApp && (
        <section className="card" aria-labelledby="in-h">
          <div className="section-head">
            <h2 id="in-h">How to install?</h2>
            <Link to="/install" className="tutorial-link">Tutorial</Link>
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="pl-h">
        <h2 id="pl-h">Where can I watch?</h2>
        <label htmlFor="set-country" className="sr-only">Country for availability</label>
        <select id="set-country" value={settings.country} onChange={(e) => updateSettings({ country: e.target.value })}>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>{c.label}</option>
          ))}
        </select>
      </section>

      <section className="card danger-zone" aria-labelledby="del-h">
        <h2 id="del-h">Delete</h2>
        <div className="row">
          <button type="button" className="btn btn-danger" onClick={() => setResetOpen(true)} disabled={!entries.length}>
            My data
          </button>
          {user && supabaseConfigured && (
            <button type="button" className="btn btn-danger" onClick={() => setDel(true)}>
              My account
            </button>
          )}
        </div>
      </section>

      {blockedCount > 0 && (
        <section className="card" aria-labelledby="bl-h">
          <h2 id="bl-h">Blocked people <span className="count">{blockedCount}</span></h2>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => {
              unblockAll();
              setBlockedCount(0);
              toast({ text: 'Everyone is unblocked.', tone: 'ok' });
            }}
          >
            Unblock all
          </button>
        </section>
      )}

      <section className="card" aria-labelledby="bk-h">
        <h2 id="bk-h">Backup</h2>
        <div className="backup-row">
          <button type="button" className="btn btn-soft" onClick={exportJson} disabled={!entries.length} aria-label="Export backup (JSON)">JSON</button>
          <button type="button" className="btn btn-soft" onClick={exportCsv} disabled={!entries.length} aria-label="Export for spreadsheets (CSV)">CSV</button>
          <label htmlFor="import-file" className="btn btn-soft import-btn" aria-label="Import a backup file">File</label>
        </div>
        <input id="import-file" ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
      </section>

      <nav className="settings-foot" aria-label="About">
        <Link to="/about">About &amp; data sources</Link>
        <span aria-hidden="true">·</span>
        <Link to="/privacy">Privacy</Link>
        <span aria-hidden="true">·</span>
        <Link to="/terms">Terms</Link>
      </nav>

      {resetOpen && (
        <Sheet
          title={`Delete all ${entries.length} ${entries.length === 1 ? 'title' : 'titles'}?`}
          confirm
          onClose={() => !resetting && setResetOpen(false)}
          footer={
            <div className="row">
              <button type="button" className="btn" data-autofocus onClick={() => setResetOpen(false)} disabled={resetting}>Keep</button>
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
                {resetting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          }
        />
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
          confirm
          onClose={() => setDel(false)}
          footer={
            <div className="row">
              <button type="button" className="btn" data-autofocus onClick={() => setDel(false)}>Keep</button>
              <button type="button" className="btn btn-danger" disabled={busy || delText.trim().toUpperCase() !== 'DELETE'} onClick={deleteAccount}>
                {busy ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          }
        >
          <label htmlFor="del-confirm">Type DELETE to confirm</label>
          <input id="del-confirm" value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" />
        </Sheet>
      )}
    </div>
  );
}
