import type { CatalogItem } from '../domain/types';

/** Where the catalog facts for this title come from, with check dates. */
export function SourceList({ item }: { item: CatalogItem }) {
  const sources = item.sources ?? [];
  if (!sources.length) return null;
  return (
    <details className="sources">
      <summary>Title information sources</summary>
      <ul>
        {sources.map((s) => (
          <li key={s.url}>
            <a href={s.url} target="_blank" rel="noreferrer">{s.publisher ?? new URL(s.url).hostname}</a> — checked {s.checkedAt}
            {s.supports?.length ? ` (${s.supports.join(', ').replace(/_/g, ' ')})` : ''}
          </li>
        ))}
        {item.facts?.englishSubtitlesOrOverseas && <li>English subtitles or overseas release confirmed by {item.facts.englishSubtitlesOrOverseas.publisher ?? 'source'}.</li>}
      </ul>
    </details>
  );
}
