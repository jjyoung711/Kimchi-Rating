import { useEffect, useState } from 'react';
import type { Availability } from '../domain/types';

// "Where can I watch?" data is separate from the catalog and from the diary.
// It is filled only by scripts/catalog (e.g. TMDB watch providers) with a check date per row.
let loading: Promise<Availability[]> | null = null;

export function loadAvailability(): Promise<Availability[]> {
  if (!loading)
    loading = import('../generated/availability.json')
      .then((m) => ((m as unknown as { default: { items: Availability[] } }).default ?? (m as unknown as { items: Availability[] })).items ?? [])
      .catch(() => {
        loading = null;
        return [];
      });
  return loading;
}

export function useAvailability(catalogId: string | null, country: string) {
  const [rows, setRows] = useState<Availability[] | null>(null);
  useEffect(() => {
    if (!catalogId) return setRows([]);
    let alive = true;
    loadAvailability().then((all) => alive && setRows(all.filter((a) => a.catalogId === catalogId && a.country === country)));
    return () => {
      alive = false;
    };
  }, [catalogId, country]);
  return rows;
}
