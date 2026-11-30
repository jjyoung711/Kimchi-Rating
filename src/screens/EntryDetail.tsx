import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../state/AppContext';
import { useCatalog } from '../state/catalog';
import { CONTENT_TYPE_LABEL, type CatalogItem } from '../domain/types';
import { KimchiRow } from '../components/KimchiRatingInput';
import { ariaScore, formatScoreOutOf10 } from '../domain/rating';
import { tagLabel } from '../taxonomy/labels';
import { serviceLabel } from '../taxonomy/services';
import { BackBar } from './EntryForm';
import { Sheet } from '../components/Sheet';
import { WhereToWatch } from './WhereToWatch';
import { SourceList } from './CatalogInfo';
import { IconEdit } from '../components/Icons';

export function EntryDetail() {
  const { id } = useParams();
  const { entries, ready, deleteEntry, restoreEntry, toast } = useApp();
  const { index } = useCatalog();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const e = entries.find((x) => x.id === id);

  if (!ready) return <div className="page narrow"><BackBar title="Entry" /><p className="subtle">Opening your diary…</p></div>;
  if (!e)
    return (
      <div className="page narrow">
        <BackBar title="Entry" />
        <div className="empty">
          <p>This entry could not be found. It may have been deleted.</p>
          <Link to="/" className="btn btn-primary">Back to Top Ranking</Link>
        </div>
      </div>
    );

  const item: CatalogItem | undefined = e.catalogId ? index?.get(e.catalogId) : undefined;
  const seasonItem = e.seasonId ? index?.get(e.seasonId) : undefined;

  const doDelete = async () => {
    setConfirm(false);
    try {
      const old = await deleteEntry(e.id);
      navigate('/', { replace: true });
      toast({
        text: `Deleted “${e.title}”.`,
        actionLabel: 'Undo',
        onAction: () => old && void restoreEntry(old).then(() => toast({ text: `Restored “${old.title}”.`, tone: 'ok' })),
      });
    } catch (err) {
      toast({ text: `Could not delete. ${(err as Error).message}`, tone: 'error' });
    }
  };

  const tags = [...e.genres.map(tagLabel), ...(e.customGenres ?? [])];
  const moods = [...e.moods.map(tagLabel), ...(e.customMoods ?? [])];

  return (
    <div className="page narrow page-enter">
      <BackBar title="My entry" />
      <article className="detail">
        <p className="kicker">{CONTENT_TYPE_LABEL[e.contentType]}{e.catalogId ? '' : ' · added manually'}</p>
        <h2 className="detail-title">{e.title}</h2>
        <p className="subtle">{[e.year, item?.titleKo, item?.network].filter(Boolean).join(' · ')}</p>
        {e.syncState === 'pending' && <p className="pill">Pending sync — saved on this device, not online yet</p>}

        <section className="detail-score" aria-label={`My Kimchi Rating: ${ariaScore(e.ratingHalfSteps)}`}>
          <h3>My Kimchi Rating</h3>
          <p className="big-score">{formatScoreOutOf10(e.ratingHalfSteps)}</p>
          {e.ratingHalfSteps !== null && <KimchiRow value={e.ratingHalfSteps} />}
        </section>

        <div className="detail-actions">
          <Link to={`/entry/${e.id}/edit`} className="btn btn-primary btn-big">
            <IconEdit className="ico" />
            Edit
          </Link>
          <button type="button" className="btn btn-danger btn-big" onClick={() => setConfirm(true)}>Delete</button>
        </div>

        <dl className="facts">
          <dt>Genre</dt>
          <dd>{tags.length ? tags.join(', ') : 'None picked'}</dd>
          <dt>Mood &amp; themes</dt>
          <dd>{moods.length ? moods.join(', ') : 'None picked'}</dd>
          <dt>Where did I watch?</dt>
          <dd>{e.watchedOn.length ? e.watchedOn.map((w) => serviceLabel(w.id) + (w.detail ? ` (${w.detail})` : '')).join(', ') : 'Not recorded'}</dd>
          <dt>What did you think? <span className="subtle">(private)</span></dt>
          <dd className="note">{e.note || 'No note'}</dd>
          {e.publicReview ? (
            <>
              <dt>Public review</dt>
              <dd className="note">{e.publicReview}</dd>
            </>
          ) : null}
          {e.keepPrivate && (
            <>
              <dt>Privacy</dt>
              <dd>Kept private: never shared and not in Community Ranking.</dd>
            </>
          )}
          <dt>Added</dt>
          <dd>{new Date(e.createdAt).toLocaleDateString()}{e.updatedAt !== e.createdAt ? ` · edited ${new Date(e.updatedAt).toLocaleDateString()}` : ''}</dd>
        </dl>

        <WhereToWatch item={seasonItem ?? item} title={e.title} year={e.year ?? undefined} />

        {item && <SourceList item={seasonItem ?? item} />}
        {item && (
          <p>
            <Link to={`/community/${encodeURIComponent(item.id)}${e.seasonId ? `?season=${encodeURIComponent(e.seasonId)}` : ''}`}>See this title in Community Ranking</Link>
          </p>
        )}
      </article>

      {confirm && (
        <Sheet
          title="Delete this entry?"
          onClose={() => setConfirm(false)}
          footer={
            <div className="row">
              <button type="button" className="btn" data-autofocus onClick={() => setConfirm(false)}>Keep it</button>
              <button type="button" className="btn btn-danger" onClick={doDelete}>Delete</button>
            </div>
          }
        >
          <p>“{e.title}” and your Kimchi Rating and note for it will be removed. You can undo right after.</p>
        </Sheet>
      )}
    </div>
  );
}
