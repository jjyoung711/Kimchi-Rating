-- =====================================================================
-- Kimchi Rating — "everything is public" change (2026-11-30)
-- Run once in: Supabase Dashboard > SQL Editor > New query > paste > Run.
-- Safe to run again. It deletes no rows.
--
-- What it does:
--  * Every signed-in user's ratings, genres, moods, services and REVIEW are public
--    and count in Community Ranking. No opt-in switches any more.
--  * Titles that were marked "keep private" become public too.
--  * Old private notes (private_note) stay hidden: no public function ever returns them.
--  * Emails are never returned (they live only in auth.users).
-- =====================================================================

-- 1. Everyone is public from now on.
alter table public.profiles alter column ranking_public set default true;
alter table public.profiles alter column community_opt_in set default true;
alter table public.profiles alter column share_reviews set default true;
alter table public.profiles alter column share_genres set default true;
alter table public.profiles alter column share_moods set default true;
alter table public.profiles alter column share_services set default true;
update public.profiles
   set ranking_public = true, community_opt_in = true, share_reviews = true,
       share_genres = true, share_moods = true, share_services = true
 where not (ranking_public and community_opt_in and share_reviews and share_genres and share_moods and share_services);
update public.entries set keep_private = false where keep_private;

-- 2. A person's ranking page (by link). Always available now.
create or replace function public.get_public_ranking(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nickname', p.nickname,
    'slug', p.share_slug,
    'showsReviews', true,
    'showsGenres', true,
    'showsMoods', true,
    'showsServices', true,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'contentType', e.content_type,
        'catalogId', e.catalog_id,
        'seasonId', e.season_id,
        'title', e.title,
        'year', e.year,
        'ratingHalfSteps', e.rating_half_steps,
        'genres', to_jsonb(e.genres),
        'moods', to_jsonb(e.moods),
        'watchedOn', coalesce((select jsonb_agg(jsonb_build_object('id', w->>'id')) from jsonb_array_elements(e.watched_on) w), '[]'::jsonb),
        'publicReview', e.public_review
      ) order by e.rating_half_steps desc nulls last, e.title)
      from public.entries e
      where e.user_id = p.id and e.keep_private = false
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.share_slug = p_slug;
$$;

-- 3. Community Ranking: everyone's ratings. Not rated is left out, a real 0 counts.
create or replace function public.get_community_ranking(
  p_content_type text default null,
  p_min_raters integer default 1
)
returns table (
  catalog_id text,
  season_id text,
  content_type text,
  title text,
  year integer,
  avg_half_steps numeric,
  raters integer,
  moods jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with shared as (
    -- Titles typed in by hand (no catalog id) are grouped by type + title, so they count too.
    select coalesce(e.catalog_id, 'manual:' || e.content_type || ':' || lower(regexp_replace(btrim(e.title), '\s+', ' ', 'g'))) as catalog_id,
           coalesce(e.season_id, '') as season_key, e.content_type, e.title, e.year,
           e.rating_half_steps, e.moods
    from public.entries e
    where e.keep_private = false
      and e.rating_half_steps is not null
      and (p_content_type is null or e.content_type = p_content_type)
  ),
  grouped as (
    select
      catalog_id,
      season_key,
      mode() within group (order by content_type) as content_type,
      mode() within group (order by title) as title,
      mode() within group (order by year) as year,
      avg(rating_half_steps)::numeric as avg_half_steps,
      count(*)::integer as raters
    from shared
    group by catalog_id, season_key
  )
  select
    g.catalog_id,
    nullif(g.season_key, '') as season_id,
    g.content_type,
    coalesce(c.title, g.title) as title,
    coalesce(c.year, g.year) as year,
    g.avg_half_steps,
    g.raters,
    coalesce((
      select jsonb_object_agg(mm.m, mm.n) from (
        select m, count(*) as n
        from shared s2, unnest(s2.moods) m
        where s2.catalog_id = g.catalog_id and s2.season_key = g.season_key
        group by m
      ) mm
    ), '{}'::jsonb) as moods
  from grouped g
  left join public.catalog_items c on c.id = coalesce(nullif(g.season_key, ''), g.catalog_id)
  where g.raters >= greatest(coalesce(p_min_raters, 1), 1)
  order by g.avg_half_steps desc, 4;
$$;

-- 4. Everyone who rated or reviewed a title, with their review (nickname only, never email).
drop function if exists public.get_community_raters(text, text);
create function public.get_community_raters(p_catalog_id text, p_season_id text default null)
returns table (nickname text, slug text, rating_half_steps smallint, review text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.nickname, p.share_slug, e.rating_half_steps, e.public_review, e.updated_at
  from public.entries e
  join public.profiles p on p.id = e.user_id
  where coalesce(e.catalog_id, 'manual:' || e.content_type || ':' || lower(regexp_replace(btrim(e.title), '\s+', ' ', 'g'))) = p_catalog_id
    and coalesce(e.season_id, '') = coalesce(p_season_id, '')
    and e.keep_private = false
    and (e.rating_half_steps is not null or btrim(e.public_review) <> '')
  order by e.rating_half_steps desc nulls last, e.updated_at desc;
$$;

revoke all on function public.get_public_ranking(text) from public;
revoke all on function public.get_community_ranking(text, integer) from public;
revoke all on function public.get_community_raters(text, text) from public;
grant execute on function public.get_public_ranking(text) to anon, authenticated;
grant execute on function public.get_community_ranking(text, integer) to anon, authenticated;
grant execute on function public.get_community_raters(text, text) to anon, authenticated;
