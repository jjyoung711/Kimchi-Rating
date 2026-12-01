import { useEffect, useState } from 'react';
import type { CatalogIndex } from '../domain/searchIndex';
import { CONTENT_TYPE_LABEL, type CatalogItem, type ContentType } from '../domain/types';

interface HotData {
  measure: string;
  source: string;
  from?: string;
  to?: string;
  lists: Partial<Record<ContentType, { id: string; views: number }[]>>;
}

let hotLoading: Promise<HotData> | null = null;
function loadHot(): Promise<HotData> {
  hotLoading ??= import('../generated/hot.json').then((m) => ((m as { default?: HotData }).default ?? (m as unknown as HotData)));
  return hotLoading;
}

/**
 * "Hot 100": the most viewed recent titles of this type on English + Korean Wikipedia over the
 * last 30 days (built by scripts/catalog/collect-hot.mjs). Tapping a row picks that title.
 */
export function HotList({ index, type, onPick, inDiary }: {
  index: CatalogIndex | null;
  type: ContentType;
  onPick: (item: CatalogItem) => void;
  inDiary: Map<string, string>;
}) {
  const [hot, setHot] = useState<HotData | null>(null);
  useEffect(() => {
    let alive = true;
    loadHot().then((h) => alive && setHot(h)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!hot || !index) return null;
  const rows = (hot.lists[type] ?? []).map((r) => index.get(r.id)).filter((x): x is CatalogItem => !!x);
  if (!rows.length) return null;
  return (
    <section className="hot" aria-label={`Hot ${rows.length} ${CONTENT_TYPE_LABEL[type]}`}>
      <h3 className="hot-head">
        Hot {rows.length}
        <span className="hot-src" title={hot.measure}>Wikipedia views, last 30 days</span>
      </h3>
      <ol className="hot-list">
        {rows.map((it, i) => (
          <li key={it.id}>
            <button type="button" className="hot-row" onClick={() => onPick(it)}>
              <span className="hot-rank">{i + 1}</span>
              <span className="hot-text">
                <span className="t">{it.title}</span>
                <span className="s">{[it.titleKo, it.year].filter(Boolean).join(' · ')}</span>
              </span>
              {inDiary.has(`${it.id}|`) && <span className="hot-mine" aria-label="In your diary">✓</span>}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
