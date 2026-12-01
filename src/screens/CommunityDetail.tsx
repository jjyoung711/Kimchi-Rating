import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useCommunity, fetchRaters, type Rater } from '../state/community';
import { useCatalog } from '../state/catalog';
import { useApp } from '../state/AppContext';
import { CONTENT_TYPE_LABEL } from '../domain/types';
import { formatAverage, formatScoreOutOf10 } from '../domain/rating';
import { KimchiGauge, ScoreBadge } from '../components/KimchiRatingInput';
import { tagLabel } from '../taxonomy/labels';
import { BackBar } from './EntryForm';
import { WhereToWatch } from './WhereToWatch';
import { SourceList } from './CatalogInfo';

export function CommunityDetail() {
  const { catalogId = '' } = useParams();
  const [sp] = useSearchParams();
  const seasonId = sp.get('season');
  const { rows, state } = useCommunity(true);
  const { index } = useCatalog();
  const { entries } = useApp();
  const [raters, setRaters] = useState<Rater[] | null>(null);
  const [ratersError, setRatersError] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchRaters(catalogId, seasonId)
      .then((r) => alive && setRaters(r))
      .catch(() => alive && setRatersError(true));
    return () => {
      alive = false;
    };
  }, [catalogId, seasonId]);

  const row = rows?.find((r) => r.catalogId === catalogId && (r.seasonId ?? null) === (seasonId ?? null));
  const item = index?.get(seasonId && index.get(seasonId) ? seasonId : catalogId);
  const mine = entries.find((e) => e.catalogId === catalogId && (e.seasonId ?? null) === (seasonId ?? null));
  const title = row?.title ?? item?.title ?? 'Title';
  const moods = row ? Object.entries(row.moods).sort((a, b) => b[1] - a[1]) : [];

  return (
    <div className="page narrow">
      <BackBar title="Community Ranking" />
      <article className="detail">
        <p className="kicker">{row ? CONTENT_TYPE_LABEL[row.contentType] : item ? CONTENT_TYPE_LABEL[item.type] : ''}</p>
        <h2 className="detail-title">{title}</h2>
        <p className="subtle">{[row?.year ?? item?.year, item?.titleKo].filter(Boolean).join(' · ')}</p>

        <section className="detail-score">
          <h3>Average Kimchi Rating</h3>
          {row ? (
            <>
              <KimchiGauge
                score={row.avgHalfSteps / 2}
                label={`Average ${formatAverage(row.avgHalfSteps / 2)} out of 10 from ${row.raters} ${row.raters === 1 ? 'rating' : 'ratings'}`}
                caption={`${formatAverage(row.avgHalfSteps / 2)} / 10 · ${row.raters} ${row.raters === 1 ? 'rating' : 'ratings'}`}
              />
            </>
          ) : state === 'loading' ? (
            <p className="subtle">Loading…</p>
          ) : (
            <p className="subtle">No ratings for this title yet.</p>
          )}
        </section>

        <section>
          <h3>My Kimchi Rating</h3>
          {mine ? (
            <p>
              {formatScoreOutOf10(mine.ratingHalfSteps)} · <Link to={`/entry/${mine.id}`}>Open my entry</Link>
            </p>
          ) : (
            <Link className="btn btn-primary" to={`/add?catalog=${encodeURIComponent(catalogId)}${seasonId ? `&season=${encodeURIComponent(seasonId)}` : ''}`}>
              + Add to my diary
            </Link>
          )}
        </section>

        {moods.length > 0 && (
          <section>
            <h3>Moods people picked</h3>
            <p>{moods.slice(0, 8).map(([id, n]) => `${tagLabel(id)} (${n})`).join(', ')}</p>
          </section>
        )}

        <section>
          <h3>Reviews</h3>
          {ratersError && <p className="subtle">Could not load the list right now.</p>}
          {raters && raters.length === 0 && <p className="subtle">No reviews yet.</p>}
          {raters && raters.length > 0 && (
            <ul className="raters">
              {raters.map((r) => (
                <li key={r.slug}>
                  <div className="rater-head">
                    <Link to={`/r/${r.slug}`}>{r.nickname}</Link>
                    {r.rating_half_steps != null && <ScoreBadge value={r.rating_half_steps} />}
                  </div>
                  {r.review?.trim() && <p className="rater-review">{r.review}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <WhereToWatch item={item} title={title} year={row?.year ?? item?.year} />
        {item && <SourceList item={item} />}
      </article>
    </div>
  );
}
