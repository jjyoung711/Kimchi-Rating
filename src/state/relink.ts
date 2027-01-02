import { useEffect, useRef } from 'react';
import { normalizeTitle } from '../domain/normalize';
import type { CatalogItem, DiaryEntry } from '../domain/types';
import type { CatalogIndex } from '../domain/searchIndex';

/**
 * Titles used to be typeable by hand ("Add … manually"). Those entries live apart from the shared list,
 * so two people rating 태양의 후예 and Descendants of the Sun ended up in two places.
 * Once per session, link each hand-typed entry to the verified title it clearly names:
 * same type, the typed name equals the English, Korean or other listed title, and only one title fits
 * (the year decides between remakes). Nothing else about the entry changes.
 */
export function findCatalogMatch(e: DiaryEntry, byName: Map<string, CatalogItem[]>): CatalogItem | null {
  const key = normalizeTitle(e.title);
  if (!key) return null;
  let c = (byName.get(key) ?? []).filter((i) => i.type === e.contentType);
  if (c.length > 1 && e.year) c = c.filter((i) => i.year === e.year);
  return c.length === 1 ? c[0] : null;
}

export function nameMap(items: CatalogItem[]) {
  const m = new Map<string, CatalogItem[]>();
  const add = (name: string | undefined, it: CatalogItem) => {
    const k = name ? normalizeTitle(name) : '';
    if (!k) return;
    const list = m.get(k) ?? [];
    if (!list.includes(it)) list.push(it);
    m.set(k, list);
  };
  for (const it of items) {
    add(it.title, it);
    add(it.titleKo, it);
    for (const a of it.altTitles ?? []) add(a, it);
  }
  return m;
}

export function useRelinkManualEntries(
  ready: boolean,
  entries: DiaryEntry[],
  index: CatalogIndex | null | undefined,
  saveEntry: (e: DiaryEntry) => Promise<unknown>,
) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !ready || !index) return;
    const manual = entries.filter((e) => !e.catalogId);
    // Entries saved under the id of a duplicate listing that was later merged into another work.
    const moved = entries.filter((e) => e.catalogId && index.get(e.catalogId) && index.get(e.catalogId)!.id !== e.catalogId);
    if (!manual.length && !moved.length) return;
    done.current = true;
    const byName = nameMap(index.all());
    const taken = new Set(entries.filter((e) => e.catalogId && !e.seasonId).map((e) => e.catalogId));
    void (async () => {
      for (const e of moved) {
        const it = index.get(e.catalogId!)!;
        if (!e.seasonId && taken.has(it.id)) continue; // already rated under the id that stayed
        try {
          await saveEntry({ ...e, catalogId: it.id, syncState: undefined });
        } catch {
          /* leave it as it was */
        }
      }
      for (const e of manual) {
        const it = findCatalogMatch(e, byName);
        if (!it || taken.has(it.id)) continue;
        taken.add(it.id);
        try {
          await saveEntry({ ...e, catalogId: it.id, seasonId: null, title: it.title, year: it.year ?? e.year, syncState: undefined });
        } catch {
          /* leave it as it was */
        }
      }
    })();
  }, [ready, entries, index, saveEntry]);
}
