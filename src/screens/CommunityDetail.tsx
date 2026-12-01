import { FitTitle } from '../components/FitTitle';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useCommunity, fetchRaters, type Rater } from '../state/community';
import { useCatalog } from '../state/catalog';
import { useApp } from '../state/AppContext';
import { CONTENT_TYPE_LABEL } from '../domain/types';
import { formatAverage } from '../domain/rating';
import { KimchiGauge, ScoreBadge } from '../components/KimchiRatingInput';
import { tagLabel } from '../taxonomy/labels';
import { BackBar } from './EntryForm';
import { WhereToWatch } from './WhereToWatch';

export function CommunityDetail() {
  const { catalogId = '' } = useParams();
  const [sp] = useSearchParams();
  const seasonId = sp.get('season');
  const { rows, state } = useCommunity(true);
  const { index } = useCatalog();
  const { entries } = useApp();
  const [raters, setRaters] = useState<Rater[] | null>(null);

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
  const reviews = (raters ?? []).filter((r) => r.review?.trim());
  const moods = row ? Object.entries(row.moods).sort((a, b) => b[1] - a[1]) : [];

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
          <section>
            <h3>Reviews</h3>
            <ul className="raters">
              {reviews.map((r) => (
                <li key={r.slug}>
                  <p className="rater-review">{r.review}</p>
                  <Link to={`/r/${r.slug}`} className="rater-name">{r.nickname}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <WhereToWatch item={item} title={title} year={row?.year ?? item?.year} />
      </article>
    </div>
  );
}
