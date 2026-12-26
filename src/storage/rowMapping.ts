import type { DiaryEntry } from '../domain/types';

/** Mapping between the app's DiaryEntry and the Supabase `entries` table. */
export interface EntryRow {
  id: string;
  user_id: string;
  content_type: string;
  catalog_id: string | null;
  season_id: string | null;
  title: string;
  year: number | null;
  genres: string[];
  custom_genres: string[];
  moods: string[];
  custom_moods: string[];
  rating_half_steps: number | null; // nearest 0.5, for app versions from before 0.1 steps
  rating_tenths: number | null;
  rating_exact: number | null; // computed by the database
  watched_on: { id: string; detail?: string }[];
  private_note: string;
  public_review: string;
  keep_private: boolean;
  created_at: string;
  updated_at: string;
}

export function entryToRow(e: DiaryEntry, userId: string): Omit<EntryRow, 'rating_exact'> {
  return {
    id: e.id,
    user_id: userId,
    content_type: e.contentType,
    catalog_id: e.catalogId,
    season_id: e.seasonId ?? null,
    title: e.title,
    year: e.year ?? null,
    genres: e.genres,
    custom_genres: e.customGenres ?? [],
    moods: e.moods,
    custom_moods: e.customMoods ?? [],
    rating_half_steps: e.ratingHalfSteps === null ? null : Math.round(e.ratingHalfSteps),
    rating_tenths: e.ratingHalfSteps === null ? null : Math.round(e.ratingHalfSteps * 5),
    watched_on: e.watchedOn,
    private_note: e.note ?? '',
    public_review: e.publicReview ?? '',
    keep_private: false, // every signed-in entry is public; private_note is never exposed
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  };
}

export function entryFromRow(r: EntryRow): DiaryEntry {
  return {
    id: r.id,
    contentType: r.content_type as DiaryEntry['contentType'],
    catalogId: r.catalog_id,
    seasonId: r.season_id,
    title: r.title,
    year: r.year,
    genres: r.genres ?? [],
    customGenres: r.custom_genres ?? [],
    moods: r.moods ?? [],
    customMoods: r.custom_moods ?? [],
    ratingHalfSteps: r.rating_exact,
    watchedOn: r.watched_on ?? [],
    note: r.private_note ?? '',
    publicReview: r.public_review ?? '',
    keepPrivate: r.keep_private,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
