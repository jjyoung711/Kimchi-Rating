import { FitTitle } from '../components/FitTitle';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useCommunity, fetchRaters, fetchIsAdmin, adminClearReview, adminDeleteEntry, type Rater } from '../state/community';
import { KimchiIcon } from '../components/KimchiIcon';
import { Sheet } from '../components/Sheet';
import { useCatalog } from '../state/catalog';
import { useApp } from '../state/AppContext';
import { CONTENT_TYPE_LABEL } from '../domain/types';
import { formatAverage } from '../domain/rating';
import { KimchiGauge, ScoreBadge } from '../components/KimchiRatingInput';
import { tagLabel } from '../taxonomy/labels';
import { BackBar } from './EntryForm';
import { WhereToWatch } from './WhereToWatch';
import { CONTACT } from './Legal';
import { blockPerson, blockedPeople } from '../lib/blocked';

export function CommunityDetail() {
  const { catalogId = '' } = useParams();
  const [sp] = useSearchParams();
  const seasonId = sp.get('season');
  const { rows, state, reload } = useCommunity(true);
  const { index } = useCatalog();
  const { entries, user, toast, profile } = useApp();
  const [blocked, setBlocked] = useState<string[]>(() => blockedPeople());
  const [raters, setRaters] = useState<Rater[] | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [manage, setManage] = useState<Rater | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) void fetchIsAdmin().then(setIsAdmin);
  }, [user]);

  const loadRaters = () => fetchRaters(catalogId, seasonId).then(setRaters).catch(() => undefined);
  const adminAction = async (fn: (id: string) => Promise<void>, done: string) => {
    if (!manage?.entry_id) return;
    setBusy(true);
    try {
      await fn(manage.entry_id);
      toast({ text: done, tone: 'ok' });
      setManage(null);
      await loadRaters();
      await reload();
    } catch (e) {
      toast({ text: `Could not do that. ${(e as Error).message}`, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let alive = true;
    fetchRaters(catalogId, seasonId)
      .then((r) => alive && setRaters(r))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [catalogId, seasonId]);

  const row = rows?.find((r) => r.catalogId === catalogId && (r.seasonId ?? null) === (seasonId ?? null));
  const item = index?.get(seasonId && index.get(seasonId) ? seasonId : catalogId);
  const mine = entries.find((e) => e.catalogId === catalogId && (e.seasonId ?? null) === (seasonId ?? null));
  const title = row?.title ?? item?.title ?? 'Title';
  // Everyone sees written reviews. An admin also sees rating-only rows so they can remove them.
  const reviews = (raters ?? []).filter((r) => (r.review?.trim() || (isAdmin && r.entry_id)) && !blocked.includes(r.slug));
  const moods = row ? Object.entries(row.moods).sort((a, b) => b[1] - a[1]) : [];
  // Genres people picked (with counts); before anyone picked one, the catalog's genres without counts.
  const pickedGenres = row ? Object.entries(row.genres ?? {}).sort((a, b) => b[1] - a[1]) : [];
  const genres: [string, number | null][] = pickedGenres.length ? pickedGenres : (item?.genres ?? []).map((g) => [g, null]);

  return (
    <div className="page narrow">
      <BackBar title="" />
      <article className="detail">
        <FitTitle text={title} />
        <p className="subtle">{[item?.titleKo, row ? CONTENT_TYPE_LABEL[row.contentType] : item ? CONTENT_TYPE_LABEL[item.type] : null, row?.year ?? item?.year].filter(Boolean).join(' · ')}</p>

        <section className="detail-score">
          {row ? (
            <>
              <KimchiGauge
                score={row.avgHalfSteps / 2}
                label={`Average ${formatAverage(row.avgHalfSteps / 2)} out of 10 from ${row.raters} ${row.raters === 1 ? 'rating' : 'ratings'}`}
                caption={`${formatAverage(row.avgHalfSteps / 2)} / 10`}
                count={`${row.raters} ${row.raters === 1 ? 'rating' : 'ratings'}`}
              />
            </>
          ) : state === 'loading' ? (
            <p className="subtle">Loading…</p>
          ) : (
            <p className="subtle">No ratings for this title yet.</p>
          )}
        </section>

        {genres.length > 0 && (
          <div className="row-tags big-tags" aria-label="Genres">
            {genres.slice(0, 6).map(([id, n]) => (
              <span key={id} className="tag tag-genre">
                {tagLabel(id)} {n !== null && <b>{n}</b>}
              </span>
            ))}
          </div>
        )}

        {moods.length > 0 && (
          <div className="row-tags big-tags" aria-label="Moods people picked">
            {moods.slice(0, 8).map(([id, n]) => (
              <span key={id} className="tag">
                {tagLabel(id)} <b>{n}</b>
              </span>
            ))}
          </div>
        )}

        {mine ? (
          <Link className="my-score-link" to={`/entry/${mine.id}/edit`}>
            <span>Mine</span>
            <ScoreBadge value={mine.ratingHalfSteps} />
          </Link>
        ) : catalogId.startsWith('manual:') ? null : (
          <Link className="btn btn-primary btn-wide" to={`/add?catalog=${encodeURIComponent(catalogId)}${seasonId ? `&season=${encodeURIComponent(seasonId)}` : ''}`}>
            + Rate it
          </Link>
        )}

        {reviews.length > 0 && (
          <section className="comments" aria-labelledby="rev-h">
            <h3 id="rev-h">
              Reviews <span className="count">{reviews.filter((r) => r.review?.trim()).length}</span>
            </h3>
            <ul>
              {reviews.map((r, i) => (
                <li key={r.entry_id ?? `${r.slug}-${i}`} className="comment">
                  <KimchiIcon size={40} fill={r.rating_half_steps == null ? 0 : r.rating_half_steps / 20} />
                  <div className="comment-body">
                    <div className="comment-head">
                      <span className="comment-name">{r.nickname}</span>
                      {r.rating_half_steps != null && <span className="comment-score">{r.rating_half_steps / 2}</span>}
                      {r.updated_at && <span className="comment-date">{new Date(r.updated_at).toLocaleDateString()}</span>}
                      {(isAdmin ? r.entry_id : r.review?.trim() && r.slug !== profile?.share_slug) && (
                        <button type="button" className="comment-more" aria-label={`More for ${r.nickname}'s review`} onClick={() => setManage(r)}>
                          ⋯
                        </button>
                      )}
                    </div>
                    {r.review?.trim() ? <p className="comment-text">{r.review}</p> : <p className="comment-text is-empty">No review</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        {manage && (
          <Sheet title={manage.nickname} onClose={() => !busy && setManage(null)}>
            <div className="stack">
              {manage.review?.trim() && manage.slug !== profile?.share_slug && (
                <>
                  <a
                    className="btn btn-outline btn-wide"
                    href={`mailto:${CONTACT}?subject=${encodeURIComponent('Report a review')}&body=${encodeURIComponent(
                      `Title: ${title}\nWritten by: ${manage.nickname} (${manage.slug})\nReview: ${manage.review}\n\nWhat is wrong with it:\n`,
                    )}`}
                    onClick={() => setManage(null)}
                  >
                    Report review
                  </a>
                  <button
                    type="button"
                    className="btn btn-outline btn-wide"
                    onClick={() => {
                      blockPerson(manage.slug);
                      setBlocked(blockedPeople());
                      setManage(null);
                      toast({ text: `${manage.nickname} is blocked. You will not see their reviews.`, tone: 'ok' });
                    }}
                  >
                    Block {manage.nickname}
                  </button>
                </>
              )}
              {isAdmin && manage.entry_id && manage.review?.trim() && (
                <button type="button" className="btn btn-outline btn-wide" disabled={busy} onClick={() => void adminAction(adminClearReview, 'Review removed.')}>
                  Delete review only
                </button>
              )}
              {isAdmin && manage.entry_id && (
                <button type="button" className="btn btn-danger btn-wide" disabled={busy} onClick={() => void adminAction(adminDeleteEntry, 'Rating and review removed.')}>
                  Delete rating and review
                </button>
              )}
              <button type="button" className="btn btn-quiet btn-wide" data-autofocus disabled={busy} onClick={() => setManage(null)}>
                Cancel
              </button>
            </div>
          </Sheet>
        )}

        <WhereToWatch item={item} title={title} year={row?.year ?? item?.year} />
      </article>
    </div>
  );
}
