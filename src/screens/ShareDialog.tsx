import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import { useApp, type Profile } from '../state/AppContext';
import { supabaseConfigured } from '../lib/supabase';

export function shareUrlFor(slug: string) {
  return `${window.location.origin}/r/${slug}`;
}

/** "Share my ranking" settings. Link sharing and Community Ranking are separate switches, both off by default. */
export function ShareDialog({ onClose }: { onClose: () => void }) {
  const { user, profile, updateProfile, signInWithGoogle, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [nick, setNick] = useState(profile?.nickname ?? '');
  const [copied, setCopied] = useState(false);

  if (!supabaseConfigured) {
    return (
      <Sheet title="Share my ranking" onClose={onClose}>
        <p>Sharing needs an online account, and online accounts are not set up for this copy of the app yet.</p>
        <p className="subtle">Your diary still works and is saved on this device.</p>
      </Sheet>
    );
  }
  if (!user) {
    return (
      <Sheet title="Share my ranking" onClose={onClose}>
        <p>To share your ranking with a link, please sign in with Google first.</p>
        <p className="subtle">Nothing is shared until you turn sharing on. Your private notes are never shared.</p>
        <button
          type="button"
          className="btn btn-primary btn-wide"
          onClick={() => signInWithGoogle().catch((e) => toast({ text: (e as Error).message, tone: 'error' }))}
        >
          Sign in with Google
        </button>
      </Sheet>
    );
  }
  if (!profile) {
    return (
      <Sheet title="Share my ranking" onClose={onClose}>
        <p className="subtle">Loading your sharing settings…</p>
      </Sheet>
    );
  }

  const set = async (patch: Partial<Profile>, done?: string) => {
    setBusy(true);
    try {
      await updateProfile(patch);
      if (done) toast({ text: done, tone: 'ok' });
    } catch (e) {
      toast({ text: (e as Error).message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const link = shareUrlFor(profile.share_slug);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast({ text: 'Could not copy. Please select the link and copy it.', tone: 'error' });
    }
  };

  return (
    <Sheet title="Share my ranking" onClose={onClose}>
      <div className="stack">
        <div className="field">
          <label htmlFor="nick">Nickname shown to others</label>
          <div className="row">
            <input id="nick" value={nick} maxLength={40} onChange={(e) => setNick(e.target.value)} />
            <button type="button" className="btn" disabled={busy || !nick.trim() || nick.trim() === profile.nickname} onClick={() => set({ nickname: nick.trim() }, 'Nickname saved.')}>
              Save
            </button>
          </div>
          <p className="hint">Only your nickname is shown. Your email is never shown.</p>
        </div>

        <Toggle
          id="t-public"
          label="Share my ranking with a link"
          hint="Anyone with the link can see your ranking. Turning this off stops the link from working."
          checked={profile.ranking_public}
          disabled={busy}
          onChange={(v) => set({ ranking_public: v }, v ? 'Your ranking link is on.' : 'Your ranking link is off. The old link no longer works.')}
        />
        {profile.ranking_public && (
          <div className="share-link">
            <label htmlFor="share-link">Your link</label>
            <input id="share-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
            <div className="row">
              <button type="button" className="btn btn-primary" onClick={copy}>
                {copied ? 'Copied ✓' : 'Copy link'}
              </button>
              <a className="btn" href={link} target="_blank" rel="noreferrer">
                Open
              </a>
            </div>
          </div>
        )}

        <Toggle
          id="t-community"
          label="Include my ratings in Community Ranking"
          hint="Adds your Kimchi Ratings to the community averages. This is separate from the link."
          checked={profile.community_opt_in}
          disabled={busy}
          onChange={(v) => set({ community_opt_in: v }, v ? 'Your ratings now count in Community Ranking.' : 'Your ratings are no longer in Community Ranking.')}
        />

        <fieldset className="tag-picker">
          <legend>Also show (optional)</legend>
          <p className="hint">Titles and Kimchi Ratings are shown. Choose anything extra.</p>
          <Toggle id="t-rev" label="My public reviews" checked={profile.share_reviews} disabled={busy} onChange={(v) => set({ share_reviews: v })} />
          <Toggle id="t-gen" label="Genres" checked={profile.share_genres} disabled={busy} onChange={(v) => set({ share_genres: v })} />
          <Toggle id="t-mood" label="Moods & themes" checked={profile.share_moods} disabled={busy} onChange={(v) => set({ share_moods: v })} />
          <Toggle id="t-svc" label="Where I watched" checked={profile.share_services} disabled={busy} onChange={(v) => set({ share_services: v })} />
        </fieldset>
        <p className="hint">Private notes (“What did you think?”) are never shared. Titles marked “Keep this title private” are never shared.</p>
      </div>
    </Sheet>
  );
}

export function Toggle(props: { id: string; label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="toggle-row">
      <button
        id={props.id}
        type="button"
        role="switch"
        aria-checked={props.checked}
        className={`switch${props.checked ? ' is-on' : ''}`}
        disabled={props.disabled}
        onClick={() => props.onChange(!props.checked)}
        aria-describedby={props.hint ? `${props.id}-hint` : undefined}
      >
        <span className="switch-knob" aria-hidden="true" />
        <span className="switch-text">{props.checked ? 'On' : 'Off'}</span>
      </button>
      <div>
        <label htmlFor={props.id} className="toggle-label">
          {props.label}
        </label>
        {props.hint && (
          <p id={`${props.id}-hint`} className="hint">
            {props.hint}
          </p>
        )}
      </div>
    </div>
  );
}
