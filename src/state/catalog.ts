import { useEffect, useState } from 'react';
import type { CatalogItem } from '../domain/types';
import { CatalogIndex } from '../domain/searchIndex';

// The catalog is a separate data file (built by scripts/catalog/build.mjs), loaded lazily and
// pre-cached by the service worker so title search works offline. No titles live in UI code.
let loading: Promise<CatalogIndex> | null = null;
let loaded: CatalogIndex | null = null;

export function loadCatalog(): Promise<CatalogIndex> {
  if (loaded) return Promise.resolve(loaded);
  if (!loading) {
    loading = import('../generated/catalog.json')
      .then((m) => {
        const data = (m as unknown as { default: { items: CatalogItem[] } }).default ?? (m as unknown as { items: CatalogItem[] });
        loaded = new CatalogIndex(data.items);
        return loaded;
      })
      .catch((e) => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

export function useCatalog(): { index: CatalogIndex | null; error: string | null } {
  const [index, setIndex] = useState<CatalogIndex | null>(loaded);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (loaded) return;
    let alive = true;
    loadCatalog()
      .then((i) => alive && setIndex(i))
      .catch(() => alive && setError('The title list could not be loaded. You can still add titles by typing them.'));
    return () => {
      alive = false;
    };
  }, []);
  return { index, error };
}

/** For tests. */
export function setCatalogForTests(items: CatalogItem[]) {
  loaded = new CatalogIndex(items);
  loading = Promise.resolve(loaded);
}
