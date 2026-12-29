import type { ActorResult } from '../domain/actorIndex';
import type { CatalogIndex } from '../domain/searchIndex';
import { CONTENT_TYPE_LABEL, type CatalogItem } from '../domain/types';
import { ScoreBadge } from './KimchiRatingInput';

export type SearchBy = 'title' | 'actor';
const MAX_ACTORS = 12;

/** "Title | Actor" above a search box. */
export function SearchByTabs({ value, onChange }: { value: SearchBy; onChange: (v: SearchBy) => void }) {
  return (
    <div className="search-by" role="group" aria-label="Search by">
      {(['title', 'actor'] as const).map((v) => (
        <button key={v} type="button" className={`tab${value === v ? ' is-on' : ''}`} aria-pressed={value === v} onClick={() => onChange(v)}>
          {v === 'title' ? 'Title' : 'Actor'}
        </button>
      ))}
    </div>
  );
}

/** Every catalog title the actor is in, newest first; or the actors to choose from. */
export function ActorResults({ result, error, index, onActor, onPick, scoreOf }: {
  /** null while the cast lists load. */
  result: ActorResult | null;
  error: boolean;
  index: CatalogIndex | null;
  onActor: (id: string, name: string) => void;
  onPick: (item: CatalogItem) => void;
  /** undefined = not rated yet, so no badge. */
  scoreOf: (item: CatalogItem) => number | null | undefined;
}) {
  const { actor, others } = result ?? { actor: null, others: [] };
  const titles = (actor?.titleIds ?? [])
    .map((id) => index?.get(id))
    .filter((x): x is CatalogItem => !!x)
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title));
  return (
    <div className="quick-results" role="region" aria-label="Search results">
      {!result || !index ? (
        <p className="quick-empty">{error ? 'Could not load the actor list.' : 'Loading…'}</p>
      ) : !actor && !others.length ? (
        <p className="quick-empty">No match</p>
      ) : null}
      {actor && index && (
        <>
          <p className="quick-head" aria-live="polite">
            {[actor.name, actor.nameKo].filter(Boolean).join(' · ')}
            <span>{titles.length} {titles.length === 1 ? 'title' : 'titles'}</span>
          </p>
          <ul>
            {titles.map((it) => {
              const score = scoreOf(it);
              return (
                <li key={it.id}>
                  <button type="button" className="quick-row" onClick={() => onPick(it)}>
                    <span>
                      <span className="t">{it.title}</span>
                      <span className="s">{[it.titleKo, it.year, CONTENT_TYPE_LABEL[it.type]].filter(Boolean).join(' · ')}</span>
                    </span>
                    {score !== undefined && <ScoreBadge value={score} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {others.length > 0 && (
        <>
          {actor && <p className="quick-head">Other actors</p>}
          <ul>
            {others.slice(0, MAX_ACTORS).map((a) => (
              <li key={a.id}>
                <button type="button" className="quick-row" onClick={() => onActor(a.id, a.name)}>
                  <span>
                    <span className="t">{a.name}</span>
                    <span className="s">
                      {[a.nameKo, a.born && `born ${a.born}`, `${a.titleIds.length} ${a.titleIds.length === 1 ? 'title' : 'titles'}`].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
