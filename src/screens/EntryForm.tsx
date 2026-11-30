import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../state/AppContext';
import { useCatalog } from '../state/catalog';
import { CONTENT_TYPE_LABEL, CONTENT_TYPES, type CatalogItem, type ContentType, type DiaryEntry, type WatchedOn } from '../domain/types';
import { TitleAutocomplete, type PickedTitle } from '../components/TitleAutocomplete';
import { TagPicker } from '../components/TagPicker';
import { KimchiRatingInput } from '../components/KimchiRatingInput';
import { ServicePicker } from '../components/ServicePicker';
import { GENRES, QUICK_GENRES } from '../taxonomy/genres';
import { MOODS_AND_THEMES, QUICK_MOODS } from '../taxonomy/moods';
import { DuplicateEntryError } from '../storage/repo';
import { newId } from '../domain/backup';
import { Sheet } from '../components/Sheet';
import { formatScoreOutOf10 } from '../domain/rating';
import { goBack } from '../lib/nav';

interface Draft {
  contentType: ContentType;
  title: string;
  catalogId: string | null;
  seasonId: string | null;
  year: number | null;
  genres: string[];
  customGenres: string[];
  moods: string[];
  customMoods: string[];
  ratingHalfSteps: number | null;
  watchedOn: WatchedOn[];
  note: string;
  publicReview: string;
  keepPrivate: boolean;
  manual: boolean;
}

function fromEntry(e: DiaryEntry): Draft {
  return {
    contentType: e.contentType,
    title: e.title,
    catalogId: e.catalogId,
    seasonId: e.seasonId ?? null,
    year: e.year ?? null,
    genres: e.genres,
    customGenres: e.customGenres ?? [],
    moods: e.moods,
    customMoods: e.customMoods ?? [],
    ratingHalfSteps: e.ratingHalfSteps,
    watchedOn: e.watchedOn,
    note: e.note,
    publicReview: e.publicReview ?? '',
    keepPrivate: !!e.keepPrivate,
    manual: !e.catalogId,
  };
}

/** Seasons for a series: season 1 is the series item itself, later seasons are linked catalog items. */
export function seasonOptions(item: CatalogItem) {
  if (!item.seasons?.length) return [];
  return [{ id: `${item.id}#s1`, number: 1, title: `${item.title} (Season 1)`, year: item.year }, ...item.seasons.map((s) => ({ ...s, title: `${s.title}` }))];
}

/** Single-page add / edit form. Required: content type and title. Everything else is optional. */
export function EntryForm() {
  const { id } = useParams();
  const editing = !!id;
  const app = useApp();
  const { entries, saveEntry, settings, updateSettings, toast, ready } = app;
  const { index, error: catalogError } = useCatalog();
  const navigate = useNavigate();
  const existing = editing ? entries.find((e) => e.id === id) : undefined;

  const blank = (): Draft => ({
    contentType: settings.lastContentType ?? 'drama',
    title: '',
    catalogId: null,
    seasonId: null,
    year: null,
    genres: [],
    customGenres: [],
    moods: [],
    customMoods: [],
    ratingHalfSteps: null,
    watchedOn: [],
    note: '',
    publicReview: '',
    keepPrivate: false,
    manual: false,
  });
  const [d, setD] = useState<Draft>(() => (existing ? fromEntry(existing) : blank()));
  const [loadedFor, setLoadedFor] = useState<string | undefined>(existing?.id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dupId, setDupId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  // A stable id for a new entry: pressing Save twice updates the same entry instead of adding two.
  const stableId = useRef(id ?? newId());
  const savedOnce = useRef(false);

  // When editing and the diary finishes loading after first render.
  useEffect(() => {
    if (existing && loadedFor !== existing.id) {
      setD(fromEntry(existing));
      setLoadedFor(existing.id);
    }
  }, [existing, loadedFor]);

  // Keep the Save bar above the on-screen keyboard.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--kb', `${kb}px`);
    };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    update();
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      document.documentElement.style.setProperty('--kb', '0px');
    };
  }, []);

  const set = (patch: Partial<Draft>) => {
    setD((x) => ({ ...x, ...patch }));
    setDirty(true);
    setError(null);
  };

  const item = d.catalogId ? index?.get(d.catalogId) : undefined;
  const seasons = item ? seasonOptions(item) : [];

  const inDiary = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of entries) if (e.catalogId && e.id !== stableId.current) m.set(`${e.catalogId}|${e.seasonId ?? ''}`, e.id);
    return m;
  }, [entries]);

  const duplicateOf = useMemo(() => {
    if (!d.catalogId) return undefined;
    return entries.find((e) => e.id !== stableId.current && e.catalogId === d.catalogId && (e.seasonId ?? null) === (d.seasonId ?? null));
  }, [entries, d.catalogId, d.seasonId]);

  const onPick = ({ item, season }: PickedTitle) => {
    setD((x) => ({
      ...x,
      contentType: item.type,
      title: season ? season.title : item.title,
      catalogId: item.id,
      seasonId: season ? season.id : null,
      year: (season ?? item).year ?? null,
      // Prefill genres from the catalog only if the user has not chosen any yet.
      genres: x.genres.length ? x.genres : [...item.genres],
      manual: false,
    }));
    setDirty(true);
    setError(null);
  };

  // "+ Add to my diary" from a Community title: /add?catalog=<id>&season=<id>
  const [sp] = useSearchParams();
  const prefilled = useRef(false);
  useEffect(() => {
    if (editing || prefilled.current || !index) return;
    const cid = sp.get('catalog');
    const it = cid ? index.get(cid) : undefined;
    if (!it) return;
    prefilled.current = true;
    const sid = sp.get('season');
    const opt = sid ? seasonOptions(it).find((o) => o.id === sid) : undefined;
    onPick({ item: it });
    if (opt) setD((x) => ({ ...x, seasonId: opt.id, title: opt.title, year: opt.year ?? x.year }));
  }, [index, editing, sp]); // eslint-disable-line react-hooks/exhaustive-deps

  if (editing && ready && !existing && !savedOnce.current) {
    return (
      <div className="page narrow">
        <BackBar title="Edit" />
        <div className="empty">
          <p>This entry could not be found. It may have been deleted.</p>
          <Link to="/" className="btn btn-primary">
            Back to Top Ranking
          </Link>
        </div>
      </div>
    );
  }

  const canSave = d.title.trim().length > 0 && !saving && !duplicateOf;

  const save = async () => {
    if (saving) return;
    if (!d.title.trim()) {
      setError('Please type or choose a title first.');
      document.getElementById('title-input')?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    const now = new Date().toISOString();
    const entry: DiaryEntry = {
      id: stableId.current,
      contentType: d.contentType,
      catalogId: d.manual ? null : d.catalogId,
      seasonId: d.manual ? null : d.seasonId,
      title: d.title.trim().slice(0, 300),
      year: d.year,
      genres: d.genres,
      customGenres: d.customGenres,
      moods: d.moods,
      customMoods: d.customMoods,
      ratingHalfSteps: d.ratingHalfSteps,
      watchedOn: d.watchedOn,
      note: d.note,
      publicReview: d.publicReview.trim(),
      keepPrivate: d.keepPrivate,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    try {
      const saved = await saveEntry(entry);
      savedOnce.current = true;
      const use = { ...settings.serviceUse };
      for (const w of d.watchedOn) if (!existing?.watchedOn.some((x) => x.id === w.id)) use[w.id] = (use[w.id] ?? 0) + 1;
      updateSettings({ lastContentType: d.contentType, serviceUse: use });
      toast({
        text: saved.syncState === 'pending' ? `Saved on this device. It will go online when you are connected.` : `Saved “${saved.title}” · ${formatScoreOutOf10(saved.ratingHalfSteps)}`,
        tone: 'ok',
      });
      setDirty(false);
      if (!editing && app.home.filters.type !== 'all' && app.home.filters.type !== d.contentType)
        app.setHome({ filters: { ...app.home.filters, type: d.contentType } });
      // Editing returns to the entry it came from; adding returns to Top Ranking.
      if (editing) goBack(navigate, `/entry/${saved.id}`);
      else navigate('/', { replace: true });
    } catch (e) {
      if (e instanceof DuplicateEntryError) {
        setDupId(e.existingId || null);
        setError('This title is already in your diary.');
      } else setError(`Could not save. Your changes are still here. ${(e as Error).message || ''}`.trim());
    } finally {
      setSaving(false);
    }
  };

  const leave = () => (dirty ? setConfirmLeave(true) : goBack(navigate));

  return (
    <div className="page narrow form-page">
      <BackBar title={editing ? 'Edit entry' : 'Add to my diary'} onBack={leave} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        noValidate
      >
        <fieldset className="field">
          <legend>Content type</legend>
          <div className="type-buttons">
            {CONTENT_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                className={`type-btn${d.contentType === t ? ' is-on' : ''}`}
                aria-pressed={d.contentType === t}
                onClick={() => set({ contentType: t, ...(d.catalogId && index?.get(d.catalogId)?.type !== t ? { catalogId: null, seasonId: null, manual: !!d.title } : {}) })}
              >
                {d.contentType === t && <span aria-hidden="true">✓ </span>}
                {CONTENT_TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor="title-input">
            Title <span className="req">(required)</span>
          </label>
          <TitleAutocomplete
            inputId="title-input"
            index={index}
            catalogError={catalogError}
            type={d.contentType}
            value={d.title}
            onChange={(title) => set({ title, catalogId: null, seasonId: null, manual: false })}
            onPick={onPick}
            onManual={(title) => set({ title, catalogId: null, seasonId: null, manual: true })}
            inDiary={inDiary}
            onOpenExisting={(eid) => navigate(`/entry/${eid}`)}
          />
          {d.catalogId && item && (
            <p className="picked">
              ✓ {item.title}
              {item.year ? ` (${item.year})` : ''} · {CONTENT_TYPE_LABEL[item.type]}
            </p>
          )}
          {!d.catalogId && d.title.trim() && (
            <div className="manual-box">
              <p className="hint">
                {d.manual ? 'Added manually. It stays separate from the shared title list.' : 'Not chosen from the list yet. Pick a match above, or keep it as typed.'}
              </p>
              {!d.manual && (
                <button type="button" className="btn" onClick={() => set({ manual: true })}>
                  Add this title manually
                </button>
              )}
              <label htmlFor="year-input">Year (optional)</label>
              <input
                id="year-input"
                inputMode="numeric"
                className="input-short"
                value={d.year ?? ''}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                  set({ year: v.length === 4 ? Number(v) : v ? Number(v) : null });
                }}
              />
            </div>
          )}
          {duplicateOf && (
            <div className="notice" role="status">
              <p>“{duplicateOf.title}” is already in your diary.</p>
              <Link className="btn btn-primary" to={`/entry/${duplicateOf.id}`}>
                Open it
              </Link>
            </div>
          )}
        </div>

        {seasons.length > 0 && (
          <fieldset className="field">
            <legend>Which part did you watch?</legend>
            <div className="chips">
              <button type="button" className={`chip${!d.seasonId ? ' is-on' : ''}`} aria-pressed={!d.seasonId} onClick={() => set({ seasonId: null, title: item!.title, year: item!.year ?? null })}>
                <span className="chip-check" aria-hidden="true">{!d.seasonId ? '✓' : ''}</span>
                Whole series
              </button>
              {seasons.map((s) => (
                <button key={s.id} type="button" className={`chip${d.seasonId === s.id ? ' is-on' : ''}`} aria-pressed={d.seasonId === s.id} onClick={() => set({ seasonId: s.id, title: s.title, year: s.year ?? null })}>
                  <span className="chip-check" aria-hidden="true">{d.seasonId === s.id ? '✓' : ''}</span>
                  Season {s.number}
                  {s.year ? ` (${s.year})` : ''}
                </button>
              ))}
            </div>
            <p className="hint">Each season gets its own Kimchi Rating.</p>
          </fieldset>
        )}

        <TagPicker
          legend="Genre"
          hint="Pick any that fit."
          tags={GENRES}
          quick={QUICK_GENRES[d.contentType]}
          selected={d.genres}
          onChange={(genres) => set({ genres })}
          custom={d.customGenres}
          onCustomChange={(customGenres) => set({ customGenres })}
          moreLabel="More genres"
          searchLabel="Search genres"
        />

        <TagPicker
          legend="Mood & themes"
          hint="How did it feel? Pick any that fit."
          tags={MOODS_AND_THEMES}
          quick={QUICK_MOODS}
          selected={d.moods}
          onChange={(moods) => set({ moods })}
          custom={d.customMoods}
          onCustomChange={(customMoods) => set({ customMoods })}
          moreLabel="More moods & themes"
          searchLabel="Search moods (try “fun”)"
        />

        <div className="field">
          <h2 id="rating-label" className="field-title">
            My Kimchi Rating
          </h2>
          <KimchiRatingInput labelId="rating-label" value={d.ratingHalfSteps} onChange={(ratingHalfSteps) => set({ ratingHalfSteps })} />
        </div>

        <ServicePicker value={d.watchedOn} onChange={(watchedOn) => set({ watchedOn })} usage={settings.serviceUse} />

        <div className="field">
          <label htmlFor="note">What did you think? (optional)</label>
          <textarea id="note" rows={4} maxLength={5000} value={d.note} onChange={(e) => set({ note: e.target.value })} />
          <p className="hint">🔒 Private note. Only you can see it. It is never shared.</p>
        </div>

        <details className="field" open={!!d.publicReview || undefined}>
          <summary>Public review and privacy (optional)</summary>
          <label htmlFor="review">Public review</label>
          <textarea id="review" rows={3} maxLength={2000} value={d.publicReview} onChange={(e) => set({ publicReview: e.target.value })} />
          <p className="hint">Shown on your shared ranking only if you turn on “My public reviews” in Share my ranking.</p>
          <label className="check">
            <input type="checkbox" checked={d.keepPrivate} onChange={(e) => set({ keepPrivate: e.target.checked })} />
            Keep this title private (never shared, not in Community Ranking)
          </label>
        </details>

        {error && (
          <div className="notice notice-error" role="alert">
            <p>{error}</p>
            {dupId && (
              <Link className="btn" to={`/entry/${dupId}`}>
                Open the one in my diary
              </Link>
            )}
          </div>
        )}

        <div className="save-bar">
          <button type="button" className="btn btn-quiet" onClick={leave}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary btn-save" disabled={!canSave} aria-disabled={!canSave}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Save'}
          </button>
        </div>
      </form>

      {confirmLeave && (
        <Sheet
          title="Leave without saving?"
          onClose={() => setConfirmLeave(false)}
          footer={
            <div className="row">
              <button type="button" className="btn" onClick={() => setConfirmLeave(false)} data-autofocus>
                Keep editing
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setConfirmLeave(false);
                  goBack(navigate);
                }}
              >
                Leave without saving
              </button>
            </div>
          }
        >
          <p>Your changes on this screen have not been saved.</p>
        </Sheet>
      )}
    </div>
  );
}

export function BackBar({ title, onBack }: { title: string; onBack?: () => void }) {
  const navigate = useNavigate();
  return (
    <header className="backbar">
      <button type="button" className="btn btn-quiet" onClick={onBack ?? (() => goBack(navigate))}>
        ‹ Back
      </button>
      <h1>{title}</h1>
    </header>
  );
}
