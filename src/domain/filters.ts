import type { CatalogItem, ContentType, DiaryEntry } from './types';
import { GENRES } from '../taxonomy/genres';
import { normalizeTitle } from './normalize';

/**
 * Filter rules:
 * - Different groups combine with AND.
 * - Several choices in one group combine with OR.
 * - Genre filters use normalised ids plus parent relations (Romantic Comedy matches Comedy and Romance).
 * - minRating is in half-steps. null = Any rating (includes Not rated). A number excludes Not rated.
 */
export interface FilterState {
  type: ContentType | 'all';
  query: string;
  /** What `query` is: a title (default) or an actor's name. */
  by?: 'title' | 'actor';
  /** The actor tapped in the list, when several share the typed name. */
  actorId?: string | null;
  genres: string[];
  moods: string[];
  minRating: number | null;
  /** Upper end of the Kimchi range in half-steps; null/absent = no upper limit. */
  maxRating?: number | null;
  services: string[];
  years: number[];
  formats: string[];
  workTags: string[];
}

export const EMPTY_FILTERS: FilterState = {
  type: 'drama',
  query: '',
  genres: [],
  moods: [],
  minRating: null,
  maxRating: null,
  services: [],
  years: [],
  formats: [],
  workTags: [],
};

const PARENTS: Record<string, string[]> = Object.fromEntries(GENRES.map((g) => [g.id, g.parents ?? []]));

/** All ids a genre counts as: itself plus every ancestor. */
export function expandGenre(id: string, seen = new Set<string>()): Set<string> {
  if (seen.has(id)) return seen;
  seen.add(id);
  for (const p of PARENTS[id] ?? []) expandGenre(p, seen);
  return seen;
}

export function genresMatch(entryGenres: string[], wanted: string[]): boolean {
  if (wanted.length === 0) return true;
  const all = new Set<string>();
  for (const g of entryGenres) expandGenre(g, all);
  return wanted.some((w) => all.has(w));
}

export function anyOf<T>(have: T[], wanted: T[]): boolean {
  if (wanted.length === 0) return true;
  return wanted.some((w) => have.includes(w));
}

export function ratingPasses(halfSteps: number | null, min: number | null, max: number | null = null): boolean {
  if (min === null && max == null) return true; // Any rating, Not rated included
  if (halfSteps === null) return false;
  return halfSteps >= (min ?? 0) && (max == null || halfSteps <= max);
}

export function countActiveFilters(f: FilterState): number {
  return (
    f.genres.length + f.moods.length + (f.minRating !== null || f.maxRating != null ? 1 : 0) + f.services.length + f.years.length + f.formats.length + f.workTags.length
  );
}

/** Personal diary filter. Catalog lookup gives formats/work tags (objective tags) only. */
export function entryMatches(
  e: DiaryEntry,
  f: FilterState,
  catalog?: (id: string) => CatalogItem | undefined,
): boolean {
  if (f.type !== 'all' && e.contentType !== f.type) return false;
  if (f.query.trim()) {
    const q = normalizeTitle(f.query);
    const item = e.catalogId ? catalog?.(e.catalogId) : undefined;
    const names = [e.title, item?.title, item?.titleKo, ...(item?.altTitles ?? [])].filter(Boolean) as string[];
    if (!names.some((n) => normalizeTitle(n).includes(q))) return false;
  }
  // The user's own genres always win (edited genres are applied).
  if (!genresMatch(e.genres, f.genres)) return false;
  if (!anyOf(e.moods, f.moods)) return false;
  if (!ratingPasses(e.ratingHalfSteps, f.minRating, f.maxRating ?? null)) return false;
  if (!anyOf(e.watchedOn.map((w) => w.id), f.services)) return false;
  if (f.years.length && !(e.year != null && f.years.includes(e.year))) return false;
  if (f.formats.length || f.workTags.length) {
    const item = e.catalogId ? catalog?.(e.catalogId) : undefined;
    if (!anyOf(item?.formats ?? [], f.formats)) return false;
    if (!anyOf(item?.tags ?? [], f.workTags)) return false;
  }
  return true;
}

/** Minimum rating options: Any, 0+, 0.5+, ... 9.5+, 10. Values in half-steps. */
export const MIN_RATING_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Any rating' },
  ...Array.from({ length: 21 }, (_, i) => ({ value: i, label: i === 20 ? '10' : `${(i / 2).toFixed(1).replace(/\.0$/, '')}+` })),
];
