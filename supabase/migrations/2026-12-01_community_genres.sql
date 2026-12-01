-- 2026-12-01: Community ranking also returns the genres people picked (genre id -> count).
-- Run once in Supabase: SQL Editor (SQL 편집기) > New query > paste > Run.
-- The return type changes, so the function is dropped and created again.

drop function if exists public.get_community_ranking(text, integer);
create function public.get_community_ranking(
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
  moods jsonb,
  genres jsonb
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
           e.rating_half_steps, e.moods, e.genres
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
    ), '{}'::jsonb) as moods,
    coalesce((
      select jsonb_object_agg(gg.x, gg.n) from (
        select x, count(*) as n
        from shared s3, unnest(s3.genres) x
        where s3.catalog_id = g.catalog_id and s3.season_key = g.season_key
        group by x
      ) gg
    ), '{}'::jsonb) as genres
  from grouped g
  left join public.catalog_items c on c.id = coalesce(nullif(g.season_key, ''), g.catalog_id)
  where g.raters >= greatest(coalesce(p_min_raters, 1), 1)
  order by g.avg_half_steps desc, 4;
$$;

revoke all on function public.get_community_ranking(text, integer) from public;
grant execute on function public.get_community_ranking(text, integer) to anon, authenticated;
