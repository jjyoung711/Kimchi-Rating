-- Kimchi Rating in 0.1 steps (was 0.5). Only adds things: nothing existing is changed or removed,
-- so app versions already installed keep working (they see the nearest 0.5).
-- rating_tenths: 0..100 (7.3 = 73). It counts only while it agrees with rating_half_steps, so a rating
-- changed by an older app version wins over a left-over rating_tenths.
-- rating_exact: the score to read, in half-kimchis (7.3 = 14.6).
alter table public.entries
  add column if not exists rating_tenths smallint
    constraint rating_tenths_range check (rating_tenths between 0 and 100);
alter table public.entries
  add column if not exists rating_exact numeric generated always as (
    case when round(rating_tenths / 5.0) = rating_half_steps then rating_tenths / 5.0 else rating_half_steps end
  ) stored;

-- Same as the functions without _exact, but with 0.1 steps.
create or replace function public.get_public_ranking_exact(p_slug text)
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
        'ratingHalfSteps', e.rating_exact,
        'genres', to_jsonb(e.genres),
        'moods', to_jsonb(e.moods),
        'watchedOn', coalesce((select jsonb_agg(jsonb_build_object('id', w->>'id')) from jsonb_array_elements(e.watched_on) w), '[]'::jsonb),
        'publicReview', e.public_review
      ) order by e.rating_exact desc nulls last, e.title)
      from public.entries e
      where e.user_id = p.id and e.keep_private = false
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.share_slug = p_slug;
$$;
revoke all on function public.get_public_ranking_exact(text) from public;
grant execute on function public.get_public_ranking_exact(text) to anon, authenticated;

create or replace function public.get_community_ranking_exact(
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
           e.rating_exact, e.moods, e.genres
    from public.entries e
    where e.keep_private = false
      and e.rating_exact is not null
      and (p_content_type is null or e.content_type = p_content_type)
  ),
  grouped as (
    select
      catalog_id,
      season_key,
      mode() within group (order by content_type) as content_type,
      mode() within group (order by title) as title,
      mode() within group (order by year) as year,
      avg(rating_exact)::numeric as avg_half_steps,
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
revoke all on function public.get_community_ranking_exact(text, integer) from public;
grant execute on function public.get_community_ranking_exact(text, integer) to anon, authenticated;

create or replace function public.get_title_reviews_exact(p_catalog_id text, p_season_id text default null)
returns table (entry_id uuid, nickname text, slug text, rating_half_steps numeric, review text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, p.nickname, p.share_slug, e.rating_exact, e.public_review, e.updated_at
  from public.entries e
  join public.profiles p on p.id = e.user_id
  where coalesce(e.catalog_id, 'manual:' || e.content_type || ':' || lower(regexp_replace(btrim(e.title), '\s+', ' ', 'g'))) = p_catalog_id
    and coalesce(e.season_id, '') = coalesce(p_season_id, '')
    and e.keep_private = false
    and (e.rating_exact is not null or btrim(e.public_review) <> '')
  order by (btrim(e.public_review) <> '') desc, e.updated_at desc;
$$;
revoke all on function public.get_title_reviews_exact(text, text) from public;
grant execute on function public.get_title_reviews_exact(text, text) to anon, authenticated;
