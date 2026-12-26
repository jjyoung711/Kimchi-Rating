import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { ContentType } from '../domain/types';

export interface CommunityRow {
  catalogId: string;
  seasonId: string | null;
  contentType: ContentType;
  title: string;
  year: number | null;
  /** Raw average in half-steps (not rounded). Sorting uses this. */
  avgHalfSteps: number;
  raters: number;
  /** Mood id -> how many sharing users picked it. Only from users who share moods. */
  moods: Record<string, number>;
  /** Genre id -> how many people picked it (empty until the community_genres migration is run). */
  genres: Record<string, number>;
}

const CACHE_KEY = 'kimchi-rating:community-cache';

interface Cache {
  at: string;
  rows: CommunityRow[];
}

function readCache(): Cache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function fetchCommunity(): Promise<CommunityRow[]> {
  if (!supabase) throw new Error('not-configured');
  const { data, error } = await supabase.rpc('get_community_ranking_exact', { p_content_type: null, p_min_raters: 1 });
  if (error) throw error;
  return (data ?? []).map((r: Record<string, unknown>) => ({
    catalogId: r.catalog_id as string,
    seasonId: (r.season_id as string) ?? null,
    contentType: r.content_type as ContentType,
    title: r.title as string,
    year: (r.year as number) ?? null,
    avgHalfSteps: Number(r.avg_half_steps),
    raters: Number(r.raters),
    moods: (r.moods as Record<string, number>) ?? {},
    genres: (r.genres as Record<string, number>) ?? {},
  }));
}

export function useCommunity(enabled: boolean) {
  const [rows, setRows] = useState<CommunityRow[] | null>(() => readCache()?.rows ?? null);
  const [checkedAt, setCheckedAt] = useState<string | null>(() => readCache()?.at ?? null);
  const [state, setState] = useState<'idle' | 'loading' | 'ok' | 'error' | 'not-configured'>(supabase ? 'idle' : 'not-configured');

  const load = useCallback(async () => {
    if (!supabase) {
      setState('not-configured');
      return;
    }
    setState('loading');
    try {
      const r = await fetchCommunity();
      const at = new Date().toISOString();
      setRows(r);
      setCheckedAt(at);
      setState('ok');
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at, rows: r }));
      } catch {
        /* ignore */
      }
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  return { rows, checkedAt, state, reload: load };
}

export interface PublicRanking {
  nickname: string;
  slug: string;
  showsReviews: boolean;
  showsGenres: boolean;
  showsMoods: boolean;
  showsServices: boolean;
  entries: {
    id: string;
    contentType: ContentType;
    catalogId: string | null;
    seasonId: string | null;
    title: string;
    year: number | null;
    ratingHalfSteps: number | null;
    genres: string[];
    moods: string[];
    watchedOn: { id: string }[];
    publicReview: string;
  }[];
}

export async function fetchPublicRanking(slug: string): Promise<PublicRanking | null> {
  if (!supabase) throw new Error('not-configured');
  const { data, error } = await supabase.rpc('get_public_ranking_exact', { p_slug: slug });
  if (error) throw error;
  return (data as PublicRanking) ?? null;
}

export type Rater = { entry_id?: string; nickname: string; slug: string; rating_half_steps: number | null; review?: string | null; updated_at?: string };

/** Everyone's rating and review for one title. Falls back to the older list if the database is not updated yet. */
export async function fetchRaters(catalogId: string, seasonId: string | null) {
  if (!supabase) return [];
  const args = { p_catalog_id: catalogId, p_season_id: seasonId };
  const r = await supabase.rpc('get_title_reviews_exact', args);
  if (!r.error) return (r.data ?? []) as Rater[];
  const { data, error } = await supabase.rpc('get_community_raters', args);
  if (error) throw error;
  return (data ?? []) as Rater[];
}

/** True when the signed-in account is an admin (checked on the server). */
export async function fetchIsAdmin(): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc('is_admin');
  return !error && data === true;
}

export async function adminClearReview(entryId: string) {
  if (!supabase) throw new Error('not-configured');
  const { error } = await supabase.rpc('admin_clear_review', { p_entry_id: entryId });
  if (error) throw error;
}

export async function adminDeleteEntry(entryId: string) {
  if (!supabase) throw new Error('not-configured');
  const { error } = await supabase.rpc('admin_delete_entry', { p_entry_id: entryId });
  if (error) throw error;
}

export interface BoardRow {
  rank: number;
  nickname: string;
  slug: string;
  titles: number;
  isMe: boolean;
}

/** Kimchi Board: the people with the most titles in their diary (nickname and count only). */
export async function fetchKimchiBoard(limit = 10): Promise<BoardRow[]> {
  if (!supabase) throw new Error('not-configured');
  const { data, error } = await supabase.rpc('get_kimchi_board', { p_limit: limit });
  if (error) throw error;
  return (data ?? []).map((r: Record<string, unknown>) => ({
    rank: Number(r.rank),
    nickname: String(r.nickname ?? ''),
    slug: String(r.slug ?? ''),
    titles: Number(r.titles),
    isMe: r.is_me === true,
  }));
}
