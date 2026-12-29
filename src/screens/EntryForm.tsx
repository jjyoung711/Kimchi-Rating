import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../state/AppContext';
import { useCatalog } from '../state/catalog';
import { CONTENT_TYPE_LABEL, CONTENT_TYPES, type CatalogItem, type ContentType, type DiaryEntry, type WatchedOn } from '../domain/types';
import { HotList } from '../components/HotList';
import { ActorResults, SearchByTabs, type SearchBy } from '../components/ActorSearch';
import { useActors } from '../state/actors';
import { TitleAutocomplete, type PickedTitle } from '../components/TitleAutocomplete';
import { TagPicker } from '../components/TagPicker';
import { KimchiRatingInput } from '../components/KimchiRatingInput';
import { ServicePicker } from '../components/ServicePicker';
import { GENRES, QUICK_GENRES } from '../taxonomy/genres';
import { MOODS_AND_THEMES, QUICK_MOODS } from '../taxonomy/moods';
import { tagLabel } from '../taxonomy/labels';
import { serviceLabel } from '../taxonomy/services';
import { DuplicateEntryError } from '../storage/repo';
import { newId } from '../domain/backup';
import { Sheet } from '../components/Sheet';
import { formatScoreOutOf10 } from '../domain/rating';
import { goBack } from '../lib/nav';
import { IconBack, IconClose, IconEdit, IconDrama, IconMovie, IconShow, IconYoutube } from '../components/Icons';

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

type Step = 'type' | 'title' | 'season' | 'rating' | 'genre' | 'mood' | 'watched' | 'comment' | 'review';
const CORE: Step[] = ['type', 'title', 'season', 'rating'];
const EXTRAS: Step[] = ['genre', 'mood', 'watched', 'comment'];
const ORDER: Step[] = ['review', ...CORE, ...EXTRAS];

const TYPE_ICON: Record<ContentType, (p: { className?: string }) => JSX.Element> = {
  drama: IconDrama,
  movie: IconMovie,
  tv_show: IconShow,
  youtube: IconYoutube,
};

/**
 * Add / edit, one question per screen with smooth transitions.
 * Short path: + Add → type → title → rating → Save. Everything after the rating is optional and skippable.
 * Editing opens a summary of the entry; each line opens its own screen.
 * Each screen is a browser history entry, so the phone's Back button goes to the previous screen.
 */
const DRAFT_KEY = 'kimchi-rating:add-draft';
interface SavedDraft {
  id: string;
  d: Draft;
  at?: number;
}
function readDraft(): SavedDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as SavedDraft;
    if (!v?.d || !v.id || Date.now() - (v.at ?? 0) > 12 * 3600 * 1000) return null;
    return v;
  } catch {
    return null;
  }
}
function writeDraft(v: SavedDraft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...v, at: Date.now() }));
  } catch {
    /* ignore */
  }
}
function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export function EntryForm() {
  const { id } = useParams();
  const editing = !!id;
  const app = useApp();
  const { entries, saveEntry, settings, updateSettings, toast, ready, deleteEntry, restoreEntry } = app;
  const { index, error: catalogError } = useCatalog();
  const navigate = useNavigate();
  const loc = useLocation();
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
  // A new entry in progress is kept for this browser tab, so a reload (an app update, or the phone
  // closing the app in the background) brings the person back to where they were.
  const restored = useRef<SavedDraft | null>(!editing && !new URLSearchParams(window.location.search).get('catalog') ? readDraft() : null);
  const [d, setD] = useState<Draft>(() => (existing ? fromEntry(existing) : restored.current?.d ?? blank()));
  const [loadedFor, setLoadedFor] = useState<string | undefined>(existing?.id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dupId, setDupId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(!!restored.current);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // A stable id for a new entry: pressing Save twice updates the same entry instead of adding two.
  const stableId = useRef(id ?? restored.current?.id ?? newId());
  const savedOnce = useRef(false);

  // ---------- step navigation (kept in browser history) ----------
  const navState = (loc.state ?? {}) as { step?: Step; depth?: number };
  const home: Step = editing ? 'review' : 'type';
  const step: Step = navState.step ?? home;
  const depth = navState.depth ?? 0;
  const prevStep = useRef<Step>(step);
  const dir = ORDER.indexOf(step) >= ORDER.indexOf(prevStep.current) ? 'fwd' : 'back';
  const animClass = prevStep.current === step ? '' : dir === 'fwd' ? ' anim-fwd' : ' anim-back';
  useEffect(() => {
    prevStep.current = step;
  }, [step]);

  const path = loc.pathname + loc.search;
  const go = (next: Step, opts: { replace?: boolean } = {}) => {
    // In edit mode a step that leads to another step replaces itself, so Done always returns to the summary.
    const replace = opts.replace ?? (editing && step !== 'review');
    navigate(path, { state: { step: next, depth: replace ? depth : depth + 1 }, replace });
  };
  const pendingExit = useRef<null | (() => void)>(null);
  // Leaving the flow: first unwind the step screens, then go where we need to.
  const exitFlow = (then: () => void) => {
    if (!editing) clearDraft();
    if (depth > 0) {
      pendingExit.current = then;
      navigate(-depth);
    } else then();
  };
  useEffect(() => {
    if (pendingExit.current && depth === 0) {
      const f = pendingExit.current;
      pendingExit.current = null;
      f();
    }
  }, [loc.key, depth]);
  const back = () => (depth > 0 ? navigate(-1) : leave());
  const leave = () => (dirty ? setConfirmLeave(true) : exitFlow(() => goBack(navigate)));

  // When editing and the diary finishes loading after first render.
  useEffect(() => {
    if (existing && loadedFor !== existing.id) {
      setD(fromEntry(existing));
      setLoadedFor(existing.id);
    }
  }, [existing, loadedFor]);

  // Keep the bottom buttons above the on-screen keyboard.
  const [kbOpen, setKbOpen] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--kb', `${kb}px`);
      setKbOpen(kb > 120);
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

  // Move focus to the new screen's question for keyboard and screen reader users; scroll to top.
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (step === 'title') return; // the title box takes focus itself
    panelRef.current?.querySelector<HTMLElement>('.flow-q')?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (step !== 'title' || !kbOpen) return;
    const el = document.getElementById('title-input');
    if (el && document.activeElement === el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [kbOpen, step]);

  const set = (patch: Partial<Draft>) => {
    setD((x) => ({ ...x, ...patch }));
    setDirty(true);
    setError(null);
  };

  const item = d.catalogId ? index?.get(d.catalogId) : undefined;
  const seasons = item ? seasonOptions(item) : [];

  const [searchBy, setSearchBy] = useState<SearchBy>('title');
  const [actorQuery, setActorQuery] = useState<{ text: string; id: string | null }>({ text: '', id: null });
  const byActor = searchBy === 'actor';
  const { actors, error: actorsError } = useActors(byActor);
  const foundActors = useMemo(() => (actors && actorQuery.text.trim() ? actors.search(actorQuery.text, actorQuery.id) : null), [actors, actorQuery]);

  const inDiary = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of entries) if (e.catalogId && e.id !== stableId.current) m.set(`${e.catalogId}|${e.seasonId ?? ''}`, e.id);
    return m;
  }, [entries]);

  const duplicateOf = useMemo(() => {
    if (!d.catalogId) return undefined;
    return entries.find((e) => e.id !== stableId.current && e.catalogId === d.catalogId && (e.seasonId ?? null) === (d.seasonId ?? null));
  }, [entries, d.catalogId, d.seasonId]);

  const applyPick = ({ item, season }: PickedTitle) => {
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

  const onPick = (p: PickedTitle) => {
    applyPick(p);
    const dup = entries.some((e) => e.id !== stableId.current && e.catalogId === p.item.id && (e.seasonId ?? null) === (p.season?.id ?? null));
    if (dup) return; // stay here and show "already in your diary"
    const hasSeasons = !p.season && seasonOptions(p.item).length > 0;
    window.setTimeout(() => (hasSeasons ? go('season') : editing ? back() : go('rating')), 160);
  };

  // "+ Add to my diary" from a Community title: /add?catalog=<id>&season=<id> → straight to the rating.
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
    applyPick({ item: it });
    if (opt) setD((x) => ({ ...x, seasonId: opt.id, title: opt.title, year: opt.year ?? x.year }));
    navigate(path, { state: { step: 'rating', depth: 0 }, replace: true });
  }, [index, editing, sp]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!editing && dirty && !savedOnce.current) writeDraft({ id: stableId.current, d });
  }, [d, dirty, editing]);

  // A reload with no saved draft: start again at the first question.
  useEffect(() => {
    if (!editing && !d.title.trim() && step !== 'type' && step !== 'title' && !sp.get('catalog')) navigate(path, { state: { step: 'type', depth: 0 }, replace: true });
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // Titles must come from the verified list, so everyone's rating of the same show lands in one place.
  // An older entry that was typed in by hand can still be saved as it is.
  const keptManual = editing && !!existing && !existing.catalogId && d.title === existing.title;
  const titleOk = !!d.title.trim() && (!!d.catalogId || keptManual);
  const canSave = titleOk && !saving && !duplicateOf;

  const save = async () => {
    if (saving) return;
    if (!d.title.trim()) {
      setError('Please type or choose a title first.');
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
      keepPrivate: false, // everything is public now; old private notes stay hidden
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
      if (editing) exitFlow(() => goBack(navigate, `/entry/${saved.id}`));
      else exitFlow(() => navigate('/', { replace: true }));
    } catch (e) {
      if (e instanceof DuplicateEntryError) {
        setDupId(e.existingId || null);
        setError('This title is already in your diary.');
      } else setError(`Could not save. Your changes are still here. ${(e as Error).message || ''}`.trim());
    } finally {
      setSaving(false);
    }
  };

  // ---------- progress ----------
  const coreSteps = CORE.filter((s) => s !== 'season' || seasons.length > 0);
  let progress = 0;
  let progressLabel = '';
  if (!editing) {
    const all = [...coreSteps, ...EXTRAS];
    const i = Math.max(0, all.indexOf(step));
    progress = (i + 1) / all.length;
    progressLabel = `Step ${i + 1} of ${all.length}`;
  }

  // ---------- bottom buttons ----------
  const nextExtra = (s: Step) => EXTRAS[EXTRAS.indexOf(s) + 1];
  const saveLabel = saving ? 'Saving…' : editing ? 'Save changes' : 'Save';
  const doneBtn = (
    <button type="button" className="btn btn-dark" onClick={back}>
      Done
    </button>
  );
  const saveBtn = (label = saveLabel, cls = 'btn btn-primary btn-save') => (
    <button type="button" className={cls} disabled={!canSave} aria-disabled={!canSave} onClick={() => void save()}>
      {label}
    </button>
  );
  const isEmpty = (s: Step) =>
    s === 'genre' ? !d.genres.length && !d.customGenres.length : s === 'mood' ? !d.moods.length && !d.customMoods.length : s === 'watched' ? !d.watchedOn.length : !d.publicReview.trim();

  const extrasBar = (s: Step) => {
    if (editing) return doneBtn;
    const n = nextExtra(s);
    if (!n) return saveBtn();
    return (
      <>
        {saveBtn('Save now', 'btn btn-outline btn-save-now')}
        <button type="button" className="btn btn-primary" onClick={() => go(n)}>
          {isEmpty(s) ? 'Skip' : 'Next'}
        </button>
      </>
    );
  };

  // Enter key = the main button on this screen.
  const primary = () => {
    if (step === 'title') {
      if (titleOk && !duplicateOf) editing ? back() : go(seasons.length && !d.seasonId ? 'season' : 'rating');
    } else if (step === 'type') go('title');
  };

  // ---------- screens ----------
  let q = '';
  let sub: ReactNode = null;
  let body: ReactNode = null;
  let bar: ReactNode = null;

  switch (step) {
    case 'review': {
      q = d.title || 'Edit entry';
      const rows: { s: Step; k: string; v: string }[] = [
        { s: 'type', k: 'Content type', v: CONTENT_TYPE_LABEL[d.contentType] },
        { s: 'title', k: 'Title', v: d.title + (d.year ? ` (${d.year})` : '') },
        ...(seasons.length ? [{ s: 'season' as Step, k: 'Which part', v: d.seasonId ? seasons.find((x) => x.id === d.seasonId)?.title ?? d.title : 'Whole series' }] : []),
        { s: 'rating', k: 'My Kimchi Rating', v: formatScoreOutOf10(d.ratingHalfSteps) },
        { s: 'genre', k: 'Genre', v: [...d.genres.map(tagLabel), ...d.customGenres].join(', ') },
        { s: 'mood', k: 'Mood & themes', v: [...d.moods.map(tagLabel), ...d.customMoods].join(', ') },
        { s: 'watched', k: 'Where did I watch?', v: d.watchedOn.map((w) => serviceLabel(w.id) + (w.detail ? ` (${w.detail})` : '')).join(', ') },
        { s: 'comment', k: 'Review', v: d.publicReview.trim() },
      ];
      body = (
        <ul className="summary-list">
          {rows.map((r) => (
            <li key={r.s}>
              <button type="button" className="summary-row" onClick={() => go(r.s)}>
                <span>
                  <span className="k">{r.k}</span>
                  <span className={`v${r.v ? '' : ' empty-v'}`}>{r.v || 'Not added'}</span>
                </span>
                <span className="go" aria-label="Change">
                  <IconEdit className="pencil" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      );
      body = (
        <>
          {body}
          <div className="summary-more">
            {existing && (
              <Link className="btn btn-quiet" to={`/entry/${existing.id}`} onClick={(e) => { e.preventDefault(); exitFlow(() => navigate(`/entry/${existing.id}`, { replace: true })); }}>
                See full details
              </Link>
            )}
            <button type="button" className="btn btn-quiet btn-delete" onClick={() => setConfirmDelete(true)}>
              Delete this entry
            </button>
          </div>
        </>
      );
      bar = saveBtn();
      break;
    }
    case 'type':
      q = 'What did you watch?';
      sub = null;
      body = (
        <div className="type-grid" role="group" aria-label="Content type">
          {CONTENT_TYPES.map((t) => {
            const Icon = TYPE_ICON[t];
            const on = d.contentType === t;
            return (
              <button
                key={t}
                type="button"
                className={`type-card${on ? ' is-on' : ''}`}
                aria-pressed={on}
                onClick={() => {
                  set({ contentType: t, ...(d.catalogId && index?.get(d.catalogId)?.type !== t ? { catalogId: null, seasonId: null, manual: !!d.title } : {}) });
                  window.setTimeout(() => (editing ? back() : go('title')), 220);
                }}
              >
                <span className="type-ico" aria-hidden="true">
                  <Icon />
                </span>
                <span className="type-name">{CONTENT_TYPE_LABEL[t]}</span>
                <span className="type-check" aria-hidden="true">
                  ✓
                </span>
              </button>
            );
          })}
        </div>
      );
      bar = editing ? (
        doneBtn
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => go('title')}>
          Next
        </button>
      );
      break;
    case 'title':
      q = byActor ? 'Which actor?' : "What's the title?";
      sub = null;
      body = (
        <>
          <SearchByTabs value={searchBy} onChange={setSearchBy} />
          <label htmlFor="title-input" className="sr-only">
            {byActor ? 'Actor' : 'Title (required)'}
          </label>
          {byActor && (
            <>
              <input
                id="title-input"
                type="text"
                placeholder="Start typing an actor"
                autoFocus
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="search"
                value={actorQuery.text}
                onChange={(e) => setActorQuery({ text: e.target.value, id: null })}
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              />
              {actorQuery.text.trim() && (
                <ActorResults
                  result={foundActors}
                  error={actorsError}
                  index={index}
                  onActor={(id, text) => setActorQuery({ text, id })}
                  onPick={(it) => {
                    const parent = it.parentId ? index?.get(it.parentId) : undefined;
                    onPick(parent ? { item: parent, season: it } : { item: it });
                  }}
                  scoreOf={(it) => entries.find((e) => (it.parentId ? e.seasonId === it.id : e.catalogId === it.id && !e.seasonId))?.ratingHalfSteps}
                />
              )}
            </>
          )}
          {!byActor && <TitleAutocomplete
            inputId="title-input"
            inline
            autoFocus
            index={index}
            catalogError={catalogError}
            type={d.contentType}
            value={d.title}
            onChange={(title) => set({ title, catalogId: null, seasonId: null, manual: false })}
            onPick={onPick}
            inDiary={inDiary}
            onOpenExisting={(eid) => exitFlow(() => navigate(`/entry/${eid}`, { replace: true }))}
          />}
          {!byActor && !d.title.trim() && !d.catalogId && (
            <HotList index={index} type={d.contentType} inDiary={inDiary} onPick={(it) => onPick({ item: it })} />
          )}
          {d.catalogId && item && (
            <p className="picked">
              ✓ {item.title}
              {item.year ? ` (${item.year})` : ''} · {CONTENT_TYPE_LABEL[item.type]}
            </p>
          )}
          {duplicateOf && (
            <div className="notice" role="status">
              <p>“{duplicateOf.title}” is already in your diary.</p>
              <button type="button" className="btn btn-primary" onClick={() => exitFlow(() => navigate(`/entry/${duplicateOf.id}`, { replace: true }))}>
                Open it
              </button>
            </div>
          )}
        </>
      );
      bar = (
        <button type="submit" className="btn btn-primary" disabled={!titleOk || !!duplicateOf}>
          {editing ? 'Done' : 'Next'}
        </button>
      );
      break;
    case 'season':
      q = 'Which part did you watch?';
      sub = 'Each season gets its own Kimchi Rating.';
      body = item ? (
        <div className="chips" role="group" aria-label="Which part did you watch?">
          <button
            type="button"
            className={`chip${!d.seasonId ? ' is-on' : ''}`}
            aria-pressed={!d.seasonId}
            onClick={() => set({ seasonId: null, title: item.title, year: item.year ?? null })}
          >
            <span className="chip-check" aria-hidden="true">{!d.seasonId ? '✓' : ''}</span>
            Whole series
          </button>
          {seasons.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`chip${d.seasonId === s.id ? ' is-on' : ''}`}
              aria-pressed={d.seasonId === s.id}
              onClick={() => set({ seasonId: s.id, title: s.title, year: s.year ?? null })}
            >
              <span className="chip-check" aria-hidden="true">{d.seasonId === s.id ? '✓' : ''}</span>
              Season {s.number}
              {s.year ? ` (${s.year})` : ''}
            </button>
          ))}
        </div>
      ) : null;
      bar = editing ? (
        doneBtn
      ) : (
        <button type="button" className="btn btn-primary" disabled={!!duplicateOf} onClick={() => go('rating')}>
          Next
        </button>
      );
      if (duplicateOf)
        body = (
          <>
            {body}
            <div className="notice" role="status">
              <p>“{duplicateOf.title}” is already in your diary.</p>
            </div>
          </>
        );
      break;
    case 'rating':
      q = 'How many kimchis?';
      sub = (
        <>
          for <strong>{d.title || 'this title'}</strong>
        </>
      );
      body = (
        <>
          <h2 id="rating-label" className="sr-only">
            My Kimchi Rating
          </h2>
          <KimchiRatingInput labelId="rating-label" allowClear={editing} value={d.ratingHalfSteps} onChange={(ratingHalfSteps) => set({ ratingHalfSteps })} />
        </>
      );
      bar = editing ? (
        doneBtn
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => go('genre')}>
          Next
        </button>
      );
      break;
    case 'genre':
      q = 'What genre is it?';
      sub = 'Optional';
      body = (
        <TagPicker
          legend="Genre"
          legendHidden
          tags={GENRES}
          quick={QUICK_GENRES[d.contentType]}
          selected={d.genres}
          onChange={(genres) => set({ genres })}
          custom={d.customGenres}
          onCustomChange={(customGenres) => set({ customGenres })}
          moreLabel="More genres"
          searchLabel="Search genres"
        />
      );
      bar = extrasBar('genre');
      break;
    case 'mood':
      q = 'How did it feel?';
      sub = 'Optional';
      body = (
        <TagPicker
          legend="Mood & themes"
          legendHidden
          tags={MOODS_AND_THEMES}
          quick={QUICK_MOODS}
          selected={d.moods}
          onChange={(moods) => set({ moods })}
          custom={d.customMoods}
          onCustomChange={(customMoods) => set({ customMoods })}
          moreLabel="More moods & themes"
          searchLabel="Search moods (try “fun”)"
        />
      );
      bar = extrasBar('mood');
      break;
    case 'watched':
      q = 'Where did you watch it?';
      sub = 'Optional';
      body = <ServicePicker bare value={d.watchedOn} onChange={(watchedOn) => set({ watchedOn })} usage={settings.serviceUse} />;
      bar = extrasBar('watched');
      break;
    case 'comment':
      q = 'Write a review';
      body = (
        <>
          <label htmlFor="review" className="sr-only">
            Review (optional, everyone can see it)
          </label>
          <textarea id="review" rows={6} maxLength={2000} value={d.publicReview} onChange={(e) => set({ publicReview: e.target.value })} placeholder="Optional" />
        </>
      );
      bar = extrasBar('comment');
      break;
  }

  const showBack = depth > 0 || step !== home;
  // While typing a title with the keyboard open, the suggestion list needs the space:
  // hide the bottom button (picking a title moves on; the keyboard's search key = Next).
  const hideBar = step === 'title' && kbOpen && !!d.title.trim() && !d.catalogId;

  return (
    <div className="flow">
      <header className="flow-top">
        {showBack ? (
          <button type="button" className="icon-btn icon-only" onClick={back} aria-label="Back">
            <IconBack />
          </button>
        ) : (
          <span />
        )}
        <div>
          {!editing && (
            <>
              <div className="flow-progress" aria-hidden="true">
                <span style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <p className="flow-step-count">{progressLabel}</p>
            </>
          )}
          {editing && <p className="flow-step-count">{step === 'review' ? '' : 'Edit entry'}</p>}
        </div>
        <button type="button" className="icon-btn icon-only" onClick={leave} aria-label={editing ? 'Close without saving' : 'Close, back to Top Ranking'}>
          <IconClose />
        </button>
      </header>
      <h1 className="sr-only">{editing ? 'Edit entry' : 'Add to my diary'}</h1>

      <form
        className="flow-viewport"
        onSubmit={(e) => {
          e.preventDefault();
          primary();
        }}
        noValidate
      >
        <div key={step} ref={panelRef} className={`flow-panel${animClass}`}>
          <h2 className="flow-q" tabIndex={-1}>
            {q}
          </h2>
          {sub && <p className="flow-sub">{sub}</p>}
          {body}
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
        </div>
        {!hideBar && <div className="flow-bar">{bar}</div>}
      </form>

      {confirmDelete && existing && (
        <Sheet
          title="Delete this entry?"
          confirm
          onClose={() => setConfirmDelete(false)}
          footer={
            <div className="row">
              <button type="button" className="btn" data-autofocus onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  setConfirmDelete(false);
                  try {
                    const old = await deleteEntry(existing.id);
                    savedOnce.current = true;
                    setDirty(false);
                    exitFlow(() => navigate('/', { replace: true }));
                    toast({
                      text: `Deleted “${existing.title}”.`,
                      actionLabel: 'Undo',
                      onAction: () => old && void restoreEntry(old).then(() => toast({ text: `Restored “${old.title}”.`, tone: 'ok' })),
                    });
                  } catch (err) {
                    toast({ text: `Could not delete. ${(err as Error).message}`, tone: 'error' });
                  }
                }}
              >
                Delete
              </button>
            </div>
          }
        />
      )}

      {confirmLeave && (
        <Sheet
          title="Leave without saving?"
          confirm
          onClose={() => setConfirmLeave(false)}
          footer={
            <div className="row">
              <button type="button" className="btn" onClick={() => setConfirmLeave(false)} data-autofocus>
                Stay
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setConfirmLeave(false);
                  setDirty(false);
                  exitFlow(() => goBack(navigate));
                }}
              >
                Leave
              </button>
            </div>
          }
        />
      )}
    </div>
  );
}

export function BackBar({ title, onBack }: { title: string; onBack?: () => void }) {
  const navigate = useNavigate();
  return (
    <header className="backbar">
      <button type="button" className="icon-btn icon-only" onClick={onBack ?? (() => goBack(navigate))} aria-label="Back">
        <IconBack />
      </button>
      <h1>{title}</h1>
    </header>
  );
}
