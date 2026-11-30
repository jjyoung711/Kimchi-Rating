import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchPublicRanking, type PublicRanking as PR } from '../state/community';
import { CONTENT_TYPE_LABEL, CONTENT_TYPES, type ContentType } from '../domain/types';
import { computeRanks, formatRank } from '../domain/ranking';
import { ScoreBadge } from '../components/KimchiRatingInput';
import { KimchiIcon } from '../components/KimchiIcon';
import { tagLabel } from '../taxonomy/labels';
import { serviceLabel } from '../taxonomy/services';
import { supabaseConfigured } from '../lib/supabase';
import { normalizeTitle } from '../domain/normalize';

/** Read-only shared ranking. Opens directly from a link, no sign-in needed. */
export function PublicRanking() {
  const { slug = '' } = useParams();
  const [data, setData] = useState<PR | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [type, setType] = useState<ContentType | 'all'>('drama');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseConfigured) return setData(null);
    let alive = true;
    setData(undefined);
    setFailed(false);
    fetchPublicRanking(slug)
      .then((d) => {
        if (!alive) return;
        setData(d);
        // Start on the first type that has entries.
        if (d && !d.entries.some((e) => e.contentType === 'drama')) {
          const first = CONTENT_TYPES.find((t) => d.entries.some((e) => e.contentType === t));
          if (first) setType(first);
        }
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [slug]);

  const ranked = useMemo(() => {
    if (!data) return null;
    const inType = data.entries.filter((e) => type === 'all' || e.contentType === type);
    const r = computeRanks(inType.map((e) => ({ id: e.id, title: e.title, score: e.ratingHalfSteps })));
    const byId = new Map(inType.map((e) => [e.id, e]));
    const nq = normalizeTitle(q);
    const rows = r.sorted.map((x) => byId.get(x.id)!).filter((e) => !nq || normalizeTitle(e.title).includes(nq));
    return { rows, ranks: r.ranks, total: inType.length };
  }, [data, type, q]);

  return (
    <div className="page">
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Kimchi Rating, home">
          <KimchiIcon size={36} />
          <span>Kimchi Rating</span>
        </Link>
      </header>
      {data === undefined && !failed && <p className="subtle">Opening shared ranking…</p>}
      {failed && (
        <div className="notice notice-error" role="alert">
          <p>This ranking could not be loaded. Please check your connection and try again.</p>
        </div>
      )}
      {data === null && (
        <div className="empty">
          <h1>This ranking is not shared right now</h1>
          <p>The owner may have turned sharing off, or the link may be wrong.</p>
          <Link to="/" className="btn btn-primary">Open Kimchi Rating</Link>
        </div>
      )}
      {data && ranked && (
        <>
          <h1 className="page-title">{data.nickname}’s Top Ranking</h1>
          <p className="subtle">Shared Kimchi Ratings. Read only.</p>
          <div className="search-box">
            <label htmlFor="pub-search" className="sr-only">Search this ranking</label>
            <input id="pub-search" type="search" placeholder="Search this ranking" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="type-tabs" role="group" aria-label="Content type">
            {(['all', ...CONTENT_TYPES] as const).map((t) => (
              <button key={t} type="button" className={`tab${type === t ? ' is-on' : ''}`} aria-pressed={type === t} onClick={() => setType(t)}>
                {t === 'all' ? 'All' : CONTENT_TYPE_LABEL[t]}
              </button>
            ))}
          </div>
          <p className="results-line">
            {ranked.total} {ranked.total === 1 ? 'title' : 'titles'} · {type === 'all' ? 'Ranked across all content' : `Ranked within ${CONTENT_TYPE_LABEL[type]}`}
          </p>
          {ranked.rows.length === 0 ? (
            <p className="empty">No titles here.</p>
          ) : (
            <div className="rank-table" role="table" aria-label={`${data.nickname}'s ranking`}>
              <div className="rank-head" role="row">
                <span role="columnheader" className="c-rank">Rank</span>
                <span role="columnheader" className="c-title">Title</span>
                <span role="columnheader" className="c-score">Kimchi Rating</span>
              </div>
              {ranked.rows.map((e) => {
                const r = ranked.ranks.get(e.id);
                const extras = [...e.genres.map(tagLabel), ...e.moods.map(tagLabel)];
                const svc = e.watchedOn.map((w) => serviceLabel(w.id));
                const hasMore = !!(e.publicReview || extras.length || svc.length);
                return (
                  <div key={e.id} role="row" className={`rank-row${r?.rank && r.rank <= 3 ? ` top-${r.rank}` : ''}`}>
                    <span role="cell" className="c-rank">{r ? formatRank(r) : '—'}</span>
                    <span role="cell" className="c-title">
                      {hasMore ? (
                        <button type="button" className="row-link" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}>
                          <span className="t">{e.title}</span>
                          <span className="s">{[e.year, type === 'all' ? CONTENT_TYPE_LABEL[e.contentType] : null, extras.slice(0, 3).join(', ')].filter(Boolean).join(' · ')}</span>
                        </button>
                      ) : (
                        <span className="row-link static">
                          <span className="t">{e.title}</span>
                          <span className="s">{[e.year, type === 'all' ? CONTENT_TYPE_LABEL[e.contentType] : null].filter(Boolean).join(' · ')}</span>
                        </span>
                      )}
                      {open === e.id && (
                        <div className="row-more">
                          {extras.length > 0 && <p>{extras.join(', ')}</p>}
                          {svc.length > 0 && <p>Watched on {svc.join(', ')}</p>}
                          {e.publicReview && <blockquote>{e.publicReview}</blockquote>}
                        </div>
                      )}
                    </span>
                    <span role="cell" className="c-score">
                      <ScoreBadge value={e.ratingHalfSteps} />
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <p className="footer-cta">
            <Link to="/">Start your own K-content diary</Link>
          </p>
        </>
      )}
    </div>
  );
}
