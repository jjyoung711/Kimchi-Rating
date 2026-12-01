import { useEffect, useLayoutEffect, useMemo, useRef, useState, type TouchEvent as RTouchEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext';
import { useCatalog } from '../state/catalog';
import { useCommunity, type CommunityRow } from '../state/community';
import { CONTENT_TYPE_LABEL, CONTENT_TYPES, type ContentType, type DiaryEntry } from '../domain/types';
import { computeRanks, formatRank, type RankInfo } from '../domain/ranking';
import { countActiveFilters, EMPTY_FILTERS, entryMatches, genresMatch, MIN_RATING_OPTIONS, type FilterState } from '../domain/filters';
import { GENRES, QUICK_GENRES, FORMATS, WORK_TAGS } from '../taxonomy/genres';
import { MOODS_AND_THEMES, QUICK_MOODS } from '../taxonomy/moods';
import { SERVICES, serviceLabel } from '../taxonomy/services';
import { normalizeTitle } from '../domain/normalize';
import { KimchiIcon } from '../components/KimchiIcon';
import { KimchiScore, ScoreBadge } from '../components/KimchiRatingInput';
import { useRelinkManualEntries } from '../state/relink';
import { TagPicker } from '../components/TagPicker';
import { Sheet } from '../components/Sheet';
import { formatAverage } from '../domain/rating';
import { supabaseConfigured } from '../lib/supabase';
import { ImportGuestBanner } from './ImportGuestBanner';
import { ScrollRow } from '../components/ScrollRow';
import { YearRange } from '../components/YearRange';
import { LevelCard } from '../components/LevelCard';
import { installOfferSeen, isStandalone, markInstallOfferSeen } from '../lib/install';
import { IconChevronDown, IconSearch, IconSettings } from '../components/Icons';

const TAG_LABEL: Record<string, string> = Object.fromEntries([...GENRES, ...MOODS_AND_THEMES, ...FORMATS, ...WORK_TAGS].map((t) => [t.id, t.label]));
const label = (id: string) => TAG_LABEL[id] ?? id;

const PAGE = 60;
const MINE_PAGE = 8;

type Sheets = null | 'genre' | 'mood' | 'rating' | 'more' | 'install';

export function Home() {
  const app = useApp();
  const { entries, home, setHome, ready } = app;
  const { index } = useCatalog();
  const navigate = useNavigate();
  const f = home.filters;
  const mode = home.mode;
  const [sheet, setSheet] = useState<Sheets>(null);
  // First visit in a browser: offer once to put the app on the home screen.
  useEffect(() => {
    if (!isStandalone() && !installOfferSeen()) setSheet('install');
  }, []);
  const community = useCommunity(mode === 'community');
  useRelinkManualEntries(ready, entries, index, app.saveEntry);
  const koOf = (id: string | null | undefined) => (id ? index?.get(id)?.titleKo : undefined);
  // Swipe left / right on the list to switch between Everyone and Mine.
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const onSwipeStart = (e: RTouchEvent) => {
    const el = e.target as HTMLElement;
    if (e.touches.length !== 1 || el.closest('.type-tabs, .filter-row, .chips, input, textarea, select, .year-range, .sheet-backdrop')) {
      swipe.current = null;
      return;
    }
    const t = e.touches[0];
    swipe.current = { x: t.clientX, y: t.clientY, t: Date.now() };
  };
  const onSwipeEnd = (e: RTouchEvent) => {
    const s0 = swipe.current;
    swipe.current = null;
    if (!s0) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s0.x;
    const dy = t.clientY - s0.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - s0.t > 800) return;
    const next = dx < 0 ? 'mine' : 'community';
    if (next !== mode) setHome({ mode: next, shown: PAGE, page: 0 });
  };
  const setFilters = (patch: Partial<FilterState>) => setHome({ filters: { ...f, ...patch }, shown: PAGE, page: 0 });

  // Restore the list position after coming back from a detail or edit screen.
  const restored = useRef(false);
  useLayoutEffect(() => {
    if (!ready || restored.current) return;
    restored.current = true;
    window.scrollTo(0, home.scrollY || 0);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let t = 0;
    const onScroll = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => setHome({ scrollY: window.scrollY }), 120);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [setHome]);

  const getItem = (id: string) => index?.get(id);

  // ---------- My Ranking ----------
  const mine = useMemo(() => {
    const base = f.type === 'all' ? entries : entries.filter((e) => e.contentType === f.type);
    // 1) rank the whole type first
    const { sorted, ranks } = computeRanks(base.map((e) => ({ id: e.id, title: e.title, score: e.ratingHalfSteps, e })));
    // 2) then apply search and filters, keeping each row's real rank
    const visible = sorted.filter((r) => entryMatches(r.e, f, getItem));
    return { total: base.length, visible: visible.map((r) => r.e), ranks };
  }, [entries, f, index]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Community Ranking ----------
  const comm = useMemo(() => {
    const rows = community.rows ?? [];
    const base = f.type === 'all' ? rows : rows.filter((r) => r.contentType === f.type);
    const keyOf = (r: CommunityRow) => `${r.catalogId}|${r.seasonId ?? ''}`;
    const { sorted, ranks } = computeRanks(base.map((r) => ({ id: keyOf(r), title: r.title, score: r.avgHalfSteps, r })));
    const q = normalizeTitle(f.query);
    const visible = sorted
      .filter(({ r }) => {
        const item = getItem(r.catalogId);
        if (q) {
          const names = [r.title, item?.title, item?.titleKo, ...(item?.altTitles ?? [])].filter(Boolean) as string[];
          if (!names.some((n) => normalizeTitle(n).includes(q))) return false;
        }
        // Genre uses the shared catalog; mood uses moods from everyone.
        if (f.genres.length && !genresMatch(item?.genres ?? [], f.genres)) return false;
        if (f.moods.length && !f.moods.some((m) => (r.moods[m] ?? 0) > 0)) return false;
        if (f.minRating !== null && r.avgHalfSteps < f.minRating) return false;
        if (f.years.length && !(r.year && f.years.includes(r.year))) return false;
        if (f.formats.length && !f.formats.some((x) => item?.formats?.includes(x))) return false;
        if (f.workTags.length && !f.workTags.some((x) => item?.tags?.includes(x))) return false;
        return true;
      })
      .map((x) => x.r);
    return { total: base.length, visible, ranks, keyOf };
  }, [community.rows, f, index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Quick results under the search box, across every type, so they show above the phone keyboard.
  const quick = useMemo(() => {
    const q = normalizeTitle(f.query);
    if (!q) return [];
    const hit = (names: (string | undefined)[]) => {
      let best = -1;
      for (const n of names) {
        if (!n) continue;
        const t = normalizeTitle(n);
        const i = t.startsWith(q) ? 0 : t.split(' ').some((w) => w.startsWith(q)) ? 1 : t.includes(q) ? 2 : -1;
        if (i >= 0 && (best < 0 || i < best)) best = i;
      }
      return best;
    };
    if (mode === 'mine') {
      return entries
        .map((e) => {
          const item = e.catalogId ? getItem(e.catalogId) : undefined;
          return { e, m: hit([e.title, item?.title, item?.titleKo, ...(item?.altTitles ?? [])]) };
        })
        .filter((x) => x.m >= 0)
        .sort((a, b) => a.m - b.m || (b.e.ratingHalfSteps ?? -1) - (a.e.ratingHalfSteps ?? -1) || a.e.title.localeCompare(b.e.title))
        .slice(0, 8)
        .map(({ e }) => ({ key: e.id, title: e.title, sub: [CONTENT_TYPE_LABEL[e.contentType], e.year].filter(Boolean).join(' · '), score: e.ratingHalfSteps, open: () => navigate(`/entry/${e.id}/edit`) }));
    }
    return (community.rows ?? [])
      .map((r) => {
        const item = getItem(r.catalogId);
        return { r, m: hit([r.title, item?.title, item?.titleKo, ...(item?.altTitles ?? [])]) };
      })
      .filter((x) => x.m >= 0)
      .sort((a, b) => a.m - b.m || b.r.avgHalfSteps - a.r.avgHalfSteps)
      .slice(0, 8)
      .map(({ r }) => ({
        key: `${r.catalogId}|${r.seasonId ?? ''}`,
        title: r.title,
        sub: [CONTENT_TYPE_LABEL[r.contentType], r.year].filter(Boolean).join(' · '),
        score: Math.round(r.avgHalfSteps),
        open: () => navigate(`/community/${encodeURIComponent(r.catalogId)}${r.seasonId ? `?season=${encodeURIComponent(r.seasonId)}` : ''}`),
      }));
  }, [f.query, mode, entries, community.rows, index]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeCount = countActiveFilters(f) + (f.query.trim() ? 1 : 0);
  const total = mode === 'mine' ? mine.total : comm.total;
  const shownCount = mode === 'mine' ? mine.visible.length : comm.visible.length;
  const pages = Math.max(1, Math.ceil(mine.visible.length / MINE_PAGE));
  const minePage = Math.min(home.page ?? 0, pages - 1);
  const goPage = (p: number) => {
    setHome({ page: p });
    document.querySelector('.rank-table')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  // progressive rendering: everything is reachable, rendered in pages
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => {
      if (es.some((x) => x.isIntersecting)) setHome({ shown: home.shown + PAGE });
    });
    io.observe(el);
    return () => io.disconnect();
  }, [home.shown, shownCount, setHome]);

  const clearAll = () => setHome({ filters: { ...EMPTY_FILTERS, type: f.type }, shown: PAGE, page: 0 });

  const chips: { key: string; text: string; remove: () => void }[] = [
    ...(f.query.trim() ? [{ key: 'q', text: `“${f.query.trim()}”`, remove: () => setFilters({ query: '' }) }] : []),
    ...f.genres.map((g) => ({ key: `g-${g}`, text: label(g), remove: () => setFilters({ genres: f.genres.filter((x) => x !== g) }) })),
    ...f.moods.map((m) => ({ key: `m-${m}`, text: label(m), remove: () => setFilters({ moods: f.moods.filter((x) => x !== m) }) })),
    ...(f.minRating !== null ? [{ key: 'r', text: `Kimchi ${MIN_RATING_OPTIONS.find((o) => o.value === f.minRating)?.label}`, remove: () => setFilters({ minRating: null }) }] : []),
    ...f.services.map((s) => ({ key: `s-${s}`, text: `Watched on ${serviceLabel(s)}`, remove: () => setFilters({ services: f.services.filter((x) => x !== s) }) })),
    ...(f.years.length
      ? [{ key: 'years', text: f.years.length === 1 ? String(f.years[0]) : `${Math.min(...f.years)}–${Math.max(...f.years)}`, remove: () => setFilters({ years: [] }) }]
      : []),
    ...f.formats.map((x) => ({ key: `f-${x}`, text: label(x), remove: () => setFilters({ formats: f.formats.filter((v) => v !== x) }) })),
    ...f.workTags.map((x) => ({ key: `w-${x}`, text: label(x), remove: () => setFilters({ workTags: f.workTags.filter((v) => v !== x) }) })),
  ];

  const resultsLine = activeCount > 0 ? `Showing ${shownCount} of ${total}` : `${total} ${total === 1 ? 'title' : 'titles'}`;

  return (
    <div className="page home page-enter">
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Kimchi Rating, home">
          <KimchiIcon size={46} />
          <span className="brand-name">Kimchi Rating</span>
        </Link>
        <div className="topbar-actions">
          <Link to="/settings" className="icon-btn icon-only" aria-label="Settings" title="Settings">
            <IconSettings />
          </Link>
          <Link to="/add" className="btn btn-primary btn-add">
            <span className="plus" aria-hidden="true">+</span> Add
          </Link>
        </div>
      </header>

      <main id="main" onTouchStart={onSwipeStart} onTouchEnd={onSwipeEnd}>
        {app.user && <ImportGuestBanner />}
        <div className="mode-switch" role="group" aria-label="Which ranking">
          {(['community', 'mine'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`seg${mode === m ? ' is-on' : ''}`}
              aria-pressed={mode === m}
              onClick={() => setHome({ mode: m, shown: PAGE, page: 0 })}
            >
              {m === 'mine' ? 'Mine' : 'Everyone'}
            </button>
          ))}
        </div>

        <div className="search-box">
          <IconSearch />
          <label htmlFor="rank-search" className="sr-only">
            {mode === 'mine' ? 'Search my rankings' : 'Search community rankings'}
          </label>
          <input
            id="rank-search"
            type="search"
            placeholder={mode === 'mine' ? 'Search my rankings' : 'Search community rankings'}
            value={f.query}
            onChange={(e) => setFilters({ query: e.target.value })}
            onFocus={(e) => {
              const el = e.currentTarget;
              window.setTimeout(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250);
            }}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
          />
        </div>
        {f.query.trim() && (
          <div className="quick-results" role="region" aria-label="Search results">
            {quick.length === 0 ? (
              <p className="quick-empty">No match</p>
            ) : (
              <ul>
                {quick.map((r) => (
                  <li key={r.key}>
                    <button type="button" className="quick-row" onClick={r.open}>
                      <span>
                        <span className="t">{r.title}</span>
                        <span className="s">{r.sub}</span>
                      </span>
                      <ScoreBadge value={r.score} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <h1 className="sr-only">Top Ranking</h1>

        <ScrollRow className="type-tabs" label="Content type">
          {(['all', ...CONTENT_TYPES] as const).map((t) => (
            <button key={t} type="button" className={`seg${f.type === t ? ' is-on' : ''}`} aria-pressed={f.type === t} onClick={() => setFilters({ type: t })}>
              {f.type === t && <span aria-hidden="true">✓ </span>}
              {t === 'all' ? 'All' : CONTENT_TYPE_LABEL[t as ContentType]}
            </button>
          ))}
        </ScrollRow>

        <ScrollRow className="filter-row" label="Filters">
          <button type="button" className={`btn${f.genres.length ? ' has-value' : ''}`} onClick={() => setSheet('genre')}>
            Genre{f.genres.length ? ` (${f.genres.length})` : ''}
            <IconChevronDown className="chev" />
          </button>
          <button type="button" className={`btn${f.moods.length ? ' has-value' : ''}`} onClick={() => setSheet('mood')}>
            Mood{f.moods.length ? ` (${f.moods.length})` : ''}
            <IconChevronDown className="chev" />
          </button>
          <button type="button" className={`btn${f.minRating !== null ? ' has-value' : ''}`} onClick={() => setSheet('rating')}>
            Kimchi{f.minRating !== null ? `: ${MIN_RATING_OPTIONS.find((o) => o.value === f.minRating)?.label}` : ''}
            <IconChevronDown className="chev" />
          </button>
          <button type="button" className={`btn${f.services.length + f.years.length + f.formats.length + f.workTags.length ? ' has-value' : ''}`} onClick={() => setSheet('more')}>
            More filters
            <IconChevronDown className="chev" />
          </button>
        </ScrollRow>

        {chips.length > 0 && (
          <div className="active-chips" aria-label="Active filters">
            {chips.map((c) => (
              <button key={c.key} type="button" className="chip is-on" onClick={c.remove}>
                {c.text} <span aria-hidden="true">✕</span>
                <span className="sr-only"> remove filter</span>
              </button>
            ))}
            <button type="button" className="btn btn-link" onClick={clearAll}>
              Clear all
            </button>
          </div>
        )}
        <p className={activeCount > 0 ? 'results-line' : 'sr-only'} aria-live="polite">
          {resultsLine}
        </p>

        {mode === 'mine' ? (
          <MyTable
            ready={ready}
            entries={mine.visible.slice(minePage * MINE_PAGE)}
            ranks={mine.ranks}
            total={mine.total}
            anyEntries={entries.length > 0}
            showType={f.type === 'all'}
            shown={MINE_PAGE}
            filtered={activeCount > 0}
            onClear={clearAll}
            onAll={() => setFilters({ type: 'all' })}
            onOpen={(id) => navigate(`/entry/${id}/edit`)}
            loadError={app.loadError}
            koOf={koOf}
          />
        ) : (
          <CommunityTable
            state={community.state}
            checkedAt={community.checkedAt}
            rows={comm.visible}
            ranks={comm.ranks}
            keyOf={comm.keyOf}
            total={comm.total}
            showType={f.type === 'all'}
            shown={home.shown}
            filtered={activeCount > 0}
            onClear={clearAll}
            onRetry={community.reload}
            koOf={koOf}
            onOpen={(r) => navigate(`/community/${encodeURIComponent(r.catalogId)}${r.seasonId ? `?season=${encodeURIComponent(r.seasonId)}` : ''}`)}
          />
        )}
        {mode === 'mine' && pages > 1 && (
          <nav className="pager" aria-label="Pages">
            <button type="button" className="pager-btn" disabled={minePage === 0} aria-label="Previous page" onClick={() => goPage(minePage - 1)}>
              ‹
            </button>
            {Array.from({ length: pages }, (_, i) => (
              <button key={i} type="button" className={`pager-btn${i === minePage ? ' is-on' : ''}`} aria-current={i === minePage ? 'page' : undefined} onClick={() => goPage(i)}>
                {i + 1}
              </button>
            ))}
            <button type="button" className="pager-btn" disabled={minePage >= pages - 1} aria-label="Next page" onClick={() => goPage(minePage + 1)}>
              ›
            </button>
          </nav>
        )}
        {mode === 'mine' && ready && <LevelCard count={entries.length} />}
        {mode === 'community' && shownCount > home.shown && (
          <div ref={sentinel} className="more-row">
            <button type="button" className="btn" onClick={() => setHome({ shown: home.shown + PAGE })}>
              Show more ({shownCount - home.shown} more)
            </button>
          </div>
        )}
      </main>
      <FooterLinks />

      {sheet === 'genre' && (
        <Sheet title="Genre" onClose={() => setSheet(null)} footer={<ShowResults n={shownCount} onClose={() => setSheet(null)} />}>
          <TagPicker
            legendHidden
            legend="Show titles in any of these genres"
            tags={GENRES}
            quick={QUICK_GENRES[f.type === 'all' ? 'drama' : f.type]}
            selected={f.genres}
            onChange={(genres) => setFilters({ genres })}
            moreLabel="More genres"
            searchLabel="Search genres"
          />
        </Sheet>
      )}
      {sheet === 'mood' && (
        <Sheet title="Mood & themes" onClose={() => setSheet(null)} footer={<ShowResults n={shownCount} onClose={() => setSheet(null)} />}>
          <TagPicker
            legendHidden
            legend={mode === 'mine' ? 'Titles where I picked any of these' : 'Titles where people picked any of these'}
            tags={MOODS_AND_THEMES}
            quick={QUICK_MOODS}
            selected={f.moods}
            onChange={(moods) => setFilters({ moods })}
            moreLabel="More moods & themes"
            searchLabel="Search moods (try “fun”)"
          />
        </Sheet>
      )}
      {sheet === 'rating' && (
        <Sheet title="Kimchi Rating" onClose={() => setSheet(null)} footer={<ShowResults n={shownCount} onClose={() => setSheet(null)} />}>
          <RatingOptions value={f.minRating} onChange={(minRating) => setFilters({ minRating })} community={mode === 'community'} />
        </Sheet>
      )}
      {sheet === 'more' && (
        <Sheet title="Filters" onClose={() => setSheet(null)} footer={<ShowResults n={shownCount} onClose={() => setSheet(null)} />}>
          <MoreFilters f={f} setFilters={setFilters} mode={mode} />
        </Sheet>
      )}
      {sheet === 'install' && (
        <Sheet
          title="Put it on your phone?"
          confirm
          onClose={() => {
            markInstallOfferSeen();
            setSheet(null);
          }}
          footer={
            <div className="row">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  markInstallOfferSeen();
                  setSheet(null);
                }}
              >
                Not now
              </button>
              <button
                type="button"
                className="btn btn-primary"
                data-autofocus
                onClick={() => {
                  markInstallOfferSeen();
                  setSheet(null);
                  navigate('/install');
                }}
              >
                Show me how
              </button>
            </div>
          }
        >
          <div className="install-offer">
            <KimchiIcon size={96} />
            <p>Open Kimchi Rating from your home screen, like any app.</p>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function ShowResults({ n, onClose }: { n: number; onClose: () => void }) {
  return (
    <button type="button" className="btn btn-primary btn-wide" onClick={onClose}>
      Show {n} {n === 1 ? 'result' : 'results'}
    </button>
  );
}

function RatingOptions({ value, onChange, community }: { value: number | null; onChange: (v: number | null) => void; community: boolean }) {
  return (
    <fieldset className="tag-picker">
      <legend className="sr-only">{community ? 'Community average at least' : 'My Kimchi Rating at least'}</legend>
      <div className="chips">
        {MIN_RATING_OPTIONS.map((o) => {
          const on = value === o.value;
          return (
            <button key={String(o.value)} type="button" className={`chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => onChange(o.value)}>
              <span className="chip-check" aria-hidden="true">{on ? '✓' : ''}</span>
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function MoreFilters({ f, setFilters, mode }: { f: FilterState; setFilters: (p: Partial<FilterState>) => void; mode: 'mine' | 'community' }) {
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <div className="stack">
      {mode === 'mine' && (
        <fieldset className="tag-picker">
          <legend>Watched on</legend>
          <div className="chips">
            {SERVICES.map((s) => {
              const on = f.services.includes(s.id);
              return (
                <button key={s.id} type="button" className={`chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => setFilters({ services: toggle(f.services, s.id) })}>
                  <span className="chip-check" aria-hidden="true">{on ? '✓' : '+'}</span>
                  {s.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <fieldset className="tag-picker">
        <legend>Year</legend>
        <YearRange value={f.years} onChange={(years) => setFilters({ years })} />
      </fieldset>
      <fieldset className="tag-picker">
        <legend>Format</legend>
        <div className="chips">
          {FORMATS.map((t) => {
            const on = f.formats.includes(t.id);
            return (
              <button key={t.id} type="button" className={`chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => setFilters({ formats: toggle(f.formats, t.id) })}>
                <span className="chip-check" aria-hidden="true">{on ? '✓' : '+'}</span>
                {t.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset className="tag-picker">
        <legend>Independent / Commercial / Award-winning</legend>
        <div className="chips">
          {WORK_TAGS.map((t) => {
            const on = f.workTags.includes(t.id);
            return (
              <button key={t.id} type="button" className={`chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => setFilters({ workTags: toggle(f.workTags, t.id) })}>
                <span className="chip-check" aria-hidden="true">{on ? '✓' : '+'}</span>
                {t.label}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

function MyTable(props: {
  koOf: (id: string | null | undefined) => string | undefined;
  ready: boolean;
  entries: DiaryEntry[];
  ranks: Map<string, RankInfo>;
  total: number;
  anyEntries: boolean;
  showType: boolean;
  shown: number;
  filtered: boolean;
  onClear: () => void;
  onAll: () => void;
  onOpen: (id: string) => void;
  loadError: string | null;
}) {
  if (props.loadError) return <div className="notice notice-error" role="alert">{props.loadError}</div>;
  if (!props.ready) return <p className="subtle">Opening your diary…</p>;
  if (!props.anyEntries)
    return (
      <div className="empty">
        <KimchiIcon size={104} />
        <Link to="/add" className="btn btn-primary btn-big">
          Add your first title
        </Link>
      </div>
    );
  if (props.total === 0)
    return (
      <div className="empty">
        <h2>No titles of this type yet.</h2>
        <p>Try another type, or see everything.</p>
        <div className="row">
          <button type="button" className="btn" onClick={props.onAll}>
            Show All
          </button>
          <Link to="/add" className="btn btn-primary">
            + Add
          </Link>
        </div>
      </div>
    );
  if (props.entries.length === 0)
    return (
      <div className="empty">
        <h2>No entries match these filters.</h2>
        <button type="button" className="btn btn-primary" onClick={props.onClear}>
          Clear filters
        </button>
      </div>
    );
  return (
    <div className="rank-table" role="table" aria-label="My ranking">
      <div className="rank-head sr-only" role="row">
        <span role="columnheader" className="c-rank">Rank</span>
        <span role="columnheader" className="c-title">Title</span>
        <span role="columnheader" className="c-extra">Genre &amp; mood</span>
        <span role="columnheader" className="c-extra">Watched on</span>
        <span role="columnheader" className="c-score">My Kimchi Rating</span>
      </div>
      {props.entries.slice(0, props.shown).map((e) => {
        const r = props.ranks.get(e.id);
        const rank = formatRank(r);
        const top = r?.rank && r.rank <= 3 ? ` top-${r.rank}` : '';
        const tags = [...e.moods.map(label), ...(e.customMoods ?? []), ...e.genres.map(label), ...(e.customGenres ?? [])];
        const ko = props.koOf(e.catalogId);
        const meta = [props.showType ? CONTENT_TYPE_LABEL[e.contentType] : null, e.year].filter(Boolean).join(' · ');
        return (
          <div className={`rank-row${top}`} role="row" key={e.id}>
            <span role="cell" className="c-rank" aria-label={r?.rank ? `Rank ${r.tied ? 'tied ' : ''}${r.rank}` : 'No rank, not rated'}>
              <span className="rank-num">{rank}</span>
            </span>
            <span role="cell" className="c-title">
              <button type="button" className="row-link" onClick={() => props.onOpen(e.id)}>
                <span className="t">{e.title}</span>
                <span className="s">{[ko, meta].filter(Boolean).join(' · ')}</span>
                {tags.length > 0 && (
                  <span className="row-tags">
                    {tags.slice(0, 2).map((t) => (
                      <span key={t} className="tag">{t}</span>
                    ))}
                  </span>
                )}
                {e.syncState === 'pending' && <span className="pill">Pending sync</span>}
              </button>
            </span>
            <span role="cell" className="c-score">
              <KimchiScore value={e.ratingHalfSteps === null ? null : e.ratingHalfSteps / 2} size={r?.rank === 1 ? 68 : 54} label={e.ratingHalfSteps === null ? 'Not rated' : `${e.ratingHalfSteps / 2} out of 10`} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

function CommunityTable(props: {
  state: string;
  checkedAt: string | null;
  rows: CommunityRow[];
  ranks: Map<string, RankInfo>;
  keyOf: (r: CommunityRow) => string;
  total: number;
  showType: boolean;
  shown: number;
  filtered: boolean;
  onClear: () => void;
  onRetry: () => void;
  onOpen: (r: CommunityRow) => void;
  koOf: (id: string | null | undefined) => string | undefined;
}) {
  if (props.state === 'not-configured' || !supabaseConfigured)
    return (
      <div className="notice">
        <p>
          <strong>Community Ranking is not switched on for this app yet.</strong>
        </p>
        <p>It needs the online service (Supabase). Your own diary works without it.</p>
      </div>
    );
  return (
    <>
      {props.state === 'error' && (
        <div className="notice notice-error" role="alert">
          Could not load Community Ranking. {props.checkedAt ? `Showing the copy from ${new Date(props.checkedAt).toLocaleString()}.` : ''}{' '}
          <button type="button" className="btn btn-link" onClick={props.onRetry}>
            Try again
          </button>
        </div>
      )}
      {props.state === 'loading' && !props.rows.length && <p className="subtle">Loading Community Ranking…</p>}
      {props.state !== 'loading' && props.total === 0 && (
        <div className="empty">
          <h2>No ratings yet.</h2>
          <p>When people sign in and rate titles, the averages show here.</p>
        </div>
      )}
      {props.total > 0 && props.rows.length === 0 && (
        <div className="empty">
          <h2>No entries match these filters.</h2>
          <button type="button" className="btn btn-primary" onClick={props.onClear}>
            Clear filters
          </button>
        </div>
      )}
      {props.rows.length > 0 && (
        <div className="rank-table" role="table" aria-label="Community ranking">
          <div className="rank-head sr-only" role="row">
            <span role="columnheader" className="c-rank">Rank</span>
            <span role="columnheader" className="c-title">Title</span>
            <span role="columnheader" className="c-score">Average Kimchi Rating</span>
          </div>
          {props.rows.slice(0, props.shown).map((r) => {
            const info = props.ranks.get(props.keyOf(r));
            const avg = r.avgHalfSteps / 2;
            const top = info?.rank && info.rank <= 3 ? ` top-${info.rank}` : '';
            const ko = r.catalogId.startsWith('manual:') ? undefined : props.koOf(r.seasonId ?? r.catalogId) ?? props.koOf(r.catalogId);
            const moods = Object.entries(r.moods).sort((x, y) => y[1] - x[1]).slice(0, 3);
            const meta = [props.showType ? CONTENT_TYPE_LABEL[r.contentType] : null, r.year].filter(Boolean).join(' · ');
            return (
              <div className={`rank-row${top}`} role="row" key={props.keyOf(r)}>
                <span role="cell" className="c-rank"><span className="rank-num">{formatRank(info)}</span></span>
                <span role="cell" className="c-title">
                  <button type="button" className="row-link" onClick={() => props.onOpen(r)}>
                    <span className="t">{r.title}</span>
                    <span className="s">{[ko, meta].filter(Boolean).join(' · ')}</span>
                    {moods.length > 0 && (
                      <span className="row-tags">
                        {moods.map(([id]) => (
                          <span key={id} className="tag">{label(id)}</span>
                        ))}
                      </span>
                    )}
                  </button>
                </span>
                <span role="cell" className="c-score">
                  <KimchiScore
                    value={Number(formatAverage(avg))}
                    size={info?.rank === 1 ? 68 : 54}
                    sub={`${r.raters} ${r.raters === 1 ? "rating" : "ratings"}`}
                    label={`Average ${formatAverage(avg)} out of 10 from ${r.raters} ${r.raters === 1 ? 'rating' : 'ratings'}`}
                  />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

export function FooterLinks() {
  return (
    <footer className="footer">
      <nav aria-label="About this app">
        <Link to="/about">About</Link>
        <span aria-hidden="true">·</span>
        <Link to="/privacy">Privacy</Link>
        <span aria-hidden="true">·</span>
        <Link to="/terms">Terms</Link>
      </nav>
    </footer>
  );
}
