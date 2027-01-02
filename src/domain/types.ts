// Core data model for Kimchi Rating.
// Personal diary data, the shared catalog, availability info and settings
// are deliberately kept as separate types and separate stores.

export type ContentType = 'drama' | 'movie' | 'tv_show' | 'youtube';

export const CONTENT_TYPES: ContentType[] = ['drama', 'movie', 'tv_show', 'youtube'];

export const CONTENT_TYPE_LABEL: Record<ContentType, string> = {
  drama: 'K-Drama',
  movie: 'K-Movie',
  tv_show: 'K-TV Show',
  youtube: 'K-YouTube Channel',
};

/** One fact about a catalog item, with where and when it was checked. */
export interface SourceRef {
  url: string;
  /** ISO date (YYYY-MM-DD) the source was checked. */
  checkedAt: string;
  /** Which facts this source backs up, e.g. ["title", "year", "type"]. */
  supports: string[];
  /** Short publisher name, e.g. "Wikipedia", "Viki", "TMDB". */
  publisher?: string;
}

export interface CatalogSeason {
  /** Season id, unique within the catalog. Ratings for seasons are separate from the series. */
  id: string;
  number: number;
  title: string;
  year?: number;
}

export interface YouTubeInfo {
  /** Official YouTube channel id (UC...). null if not verified yet. */
  channelId: string | null;
  handle?: string;
  url: string;
  /** Sub-classification required by the spec. */
  origin: 'korean_creator' | 'korean_broadcaster_or_brand' | 'foreign_creator_korean_culture';
  subscribers?: { count: number; asOf: string; source: string };
}

export interface CatalogItem {
  id: string;
  type: ContentType;
  title: string;
  titleKo?: string;
  /** Verified alternative English titles (same work). */
  altTitles?: string[];
  /** First year (premiere / release). Optional only for YouTube channels. */
  year?: number;
  endYear?: number;
  /** For long-running shows: still airing as of the check date. */
  ongoing?: boolean;
  /** First release / air date if known (YYYY-MM-DD or YYYY-MM). */
  releaseDate?: string;
  network?: string;
  /** Normalised genre ids (see taxonomy/genres.ts). */
  genres: string[];
  /** Broadcast / production format ids, e.g. "daily_drama", "weekend_drama", "web_drama". */
  formats?: string[];
  /** Verified work tags: "independent", "commercial", "award_winning" (only with evidence). */
  tags?: string[];
  seasons?: CatalogSeason[];
  /** If this item is itself a season, the parent series id. */
  parentId?: string;
  /** Ids this work had before a duplicate listing was merged into it. */
  formerIds?: string[];
  externalIds?: Record<string, string>;
  youtube?: YouTubeInfo;
  /** Separate facts: English title exists / English subtitles or overseas release confirmed. */
  facts?: {
    englishTitle?: SourceRef;
    englishSubtitlesOrOverseas?: SourceRef;
  };
  sources: SourceRef[];
  /** "source-listed": title/year/type read from the cited page. */
  verification: 'source-listed' | 'official-page' | 'api';
}

export type ServiceKind = 'streaming' | 'method';

export interface WatchedOn {
  /** Service or method id from taxonomy/services.ts, e.g. "netflix", "live", "other". */
  id: string;
  /** Optional free text: broadcaster name for live/TV, or custom name for "other". */
  detail?: string;
}

export interface DiaryEntry {
  id: string;
  contentType: ContentType;
  /** Catalog id when picked from the catalog. null for manual titles. */
  catalogId: string | null;
  /** Season id if the user picked a specific season. */
  seasonId?: string | null;
  /** Title snapshot (also the manual title when catalogId is null). */
  title: string;
  year?: number | null;
  genres: string[];
  /** User-defined custom genre tags (free text). */
  customGenres?: string[];
  moods: string[];
  customMoods?: string[];
  /** 0..20 in half-kimchis, in steps of 0.2 (= 0.1 of a score), or null for "Not rated". */
  ratingHalfSteps: number | null;
  watchedOn: WatchedOn[];
  /** Private note. Only the owner can read it. Never shared. */
  note: string;
  /** Optional public review. Shared only if the owner turns on review sharing. */
  publicReview?: string;
  /** If true this entry is never shown on public pages or used in Community Ranking. */
  keepPrivate?: boolean;
  createdAt: string;
  updatedAt: string;
  /** Local sync state for signed-in accounts. */
  syncState?: 'synced' | 'pending' | 'deleted-pending';
}

export interface Availability {
  catalogId: string;
  country: string;
  serviceId: string;
  /** Apple TV subscription vs Apple TV store rental are separate service ids. */
  offer: 'subscription' | 'free' | 'free_with_ads' | 'rent' | 'buy';
  link?: string;
  source: string;
  sourceUrl: string;
  checkedAt: string;
  englishSubtitles?: { value: boolean; source: string; checkedAt: string };
}

export interface AppSettings {
  lastContentType: ContentType;
  country: string;
  /** Count of how often each service has been picked, used to show favourites first. */
  serviceUse: Record<string, number>;
}

export const DEFAULT_SETTINGS: AppSettings = {
  lastContentType: 'drama',
  country: 'US',
  serviceUse: {},
};
