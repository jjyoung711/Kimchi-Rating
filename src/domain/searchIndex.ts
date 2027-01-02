import type { CatalogItem, ContentType } from './types';
import { compactTitle, editDistance, normalizeTitle } from './normalize';

/**
 * Our own prefix index over verified catalog titles and aliases.
 * Not an API search: works offline, instant, deterministic.
 */
interface IndexKey {
  key: string; // normalised name
  compact: string;
  itemId: string;
  kind: 'title' | 'alias' | 'korean';
  name: string; // original spelling, for "Also known as"
}

export interface SearchHit {
  item: CatalogItem;
  /** Present if the match came from an alternative or Korean title. */
  matchedAlias?: string;
  /** "prefix" = starts with the typed text; "other" = middle-of-word or typo match. */
  group: 'prefix' | 'other';
}

export interface SearchResult {
  /** Prefix matches in the selected type. */
  inType: SearchHit[];
  /** Prefix matches in other types (shown in a separate, clearly labelled area). */
  otherTypes: SearchHit[];
  /** Middle-of-title / typo matches, kept apart from prefix matches. */
  otherMatches: SearchHit[];
  total: number;
}

export class CatalogIndex {
  private keys: IndexKey[] = [];
  private byId = new Map<string, CatalogItem>();
  private former = new Map<string, CatalogItem>();

  constructor(items: CatalogItem[]) {
    for (const item of items) {
      this.byId.set(item.id, item);
      for (const f of item.formerIds ?? []) this.former.set(f, item);
      const push = (name: string, kind: IndexKey['kind']) => {
        const key = normalizeTitle(name);
        if (key) this.keys.push({ key, compact: key.replace(/ /g, ''), itemId: item.id, kind, name });
      };
      push(item.title, 'title');
      for (const a of item.altTitles ?? []) push(a, 'alias');
      if (item.titleKo) push(item.titleKo, 'korean');
    }
    this.keys.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }

  get(id: string) {
    return this.byId.get(id) ?? this.former.get(id);
  }

  get size() {
    return this.byId.size;
  }

  all(): CatalogItem[] {
    return [...this.byId.values()];
  }

  /** Binary search to the first key >= prefix, then walk while keys start with prefix. */
  private prefixKeys(prefix: string): IndexKey[] {
    let lo = 0;
    let hi = this.keys.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.keys[mid].key < prefix) lo = mid + 1;
      else hi = mid;
    }
    const out: IndexKey[] = [];
    for (let i = lo; i < this.keys.length && this.keys[i].key.startsWith(prefix); i++) out.push(this.keys[i]);
    return out;
  }

  search(raw: string, type: ContentType): SearchResult {
    const q = normalizeTitle(raw);
    if (!q) return { inType: [], otherTypes: [], otherMatches: [], total: 0 };
    const qc = q.replace(/ /g, '');

    // 1) Prefix hits. Main titles first, then aliases ("Also known as").
    const best = new Map<string, IndexKey>();
    const rank = (k: IndexKey) => (k.kind === 'title' ? 0 : k.kind === 'alias' ? 1 : 2);
    for (const k of this.prefixKeys(q)) {
      const cur = best.get(k.itemId);
      if (!cur || rank(k) < rank(cur)) best.set(k.itemId, k);
    }
    // Also accept compact prefix ("dali and" vs "daliand", "D.P." vs "dp")
    if (qc.length >= 2) {
      for (const k of this.keys) {
        if (!best.has(k.itemId) && k.compact.startsWith(qc)) best.set(k.itemId, k);
      }
    }
    const toHit = (k: IndexKey, group: SearchHit['group']): SearchHit => {
      const item = this.byId.get(k.itemId)!;
      return { item, matchedAlias: k.kind === 'title' ? undefined : k.name, group };
    };
    const sortHits = (a: SearchHit, b: SearchHit) => {
      const am = a.matchedAlias ? 1 : 0;
      const bm = b.matchedAlias ? 1 : 0;
      if (am !== bm) return am - bm;
      const t = a.item.title.localeCompare(b.item.title, 'en', { sensitivity: 'base' });
      if (t) return t;
      return (a.item.year ?? 0) - (b.item.year ?? 0);
    };
    const prefixHits = [...best.values()].map((k) => toHit(k, 'prefix')).sort(sortHits);
    const inType = prefixHits.filter((h) => h.item.type === type);
    const otherTypes = prefixHits.filter((h) => h.item.type !== type);

    // 2) Other matches: middle-of-title words, then small typos. Only when the query has 2+ chars.
    const otherMatches: SearchHit[] = [];
    if (q.length >= 2) {
      const seen = new Set(best.keys());
      for (const k of this.keys) {
        if (seen.has(k.itemId)) continue;
        if (k.key.includes(q) || (qc.length >= 3 && k.compact.includes(qc))) {
          seen.add(k.itemId);
          otherMatches.push(toHit(k, 'other'));
        }
      }
      if (q.length >= 4) {
        const maxTypos = q.length >= 7 ? 2 : 1;
        for (const k of this.keys) {
          if (seen.has(k.itemId)) continue;
          const head = k.key.slice(0, q.length);
          if (editDistance(head, q, maxTypos) <= maxTypos) {
            seen.add(k.itemId);
            otherMatches.push(toHit(k, 'other'));
          }
        }
      }
      otherMatches.sort(sortHits);
    }
    return { inType, otherTypes, otherMatches, total: inType.length + otherTypes.length + otherMatches.length };
  }
}

export function compactEquals(a: string, b: string) {
  return compactTitle(a) === compactTitle(b);
}
