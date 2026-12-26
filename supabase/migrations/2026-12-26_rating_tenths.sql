-- Kimchi Rating in 0.1 steps (was 0.5). Existing ratings keep their value.
-- rating_half_steps stays in half-kimchis, so 7.3 is stored as 14.6 and older app versions keep working.
begin;

alter table public.entries drop constraint rating_range;
alter table public.entries alter column rating_half_steps type numeric(3,1);
alter table public.entries add constraint rating_range
  check (rating_half_steps is null or (rating_half_steps between 0 and 20 and rating_half_steps % 0.2 = 0));

-- These two returned whole numbers only, which would round 7.3 up or down.
drop function public.get_community_raters(text, text);
create function public.get_community_raters(p_catalog_id text, p_season_id text default null)
returns table (nickname text, slug text, rating_half_steps numeric, review text, updated_at timestamptz)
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
revoke all on function public.get_community_raters(text, text) from public;
grant execute on function public.get_community_raters(text, text) to anon, authenticated;

drop function public.get_title_reviews(text, text);
create function public.get_title_reviews(p_catalog_id text, p_season_id text default null)
returns table (entry_id uuid, nickname text, slug text, rating_half_steps numeric, review text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, p.nickname, p.share_slug, e.rating_half_steps, e.public_review, e.updated_at
  from public.entries e
  join public.profiles p on p.id = e.user_id
  where coalesce(e.catalog_id, 'manual:' || e.content_type || ':' || lower(regexp_replace(btrim(e.title), '\s+', ' ', 'g'))) = p_catalog_id
    and coalesce(e.season_id, '') = coalesce(p_season_id, '')
    and e.keep_private = false
    and (e.rating_half_steps is not null or btrim(e.public_review) <> '')
  order by (btrim(e.public_review) <> '') desc, e.updated_at desc;
$$;
revoke all on function public.get_title_reviews(text, text) from public;
grant execute on function public.get_title_reviews(text, text) to anon, authenticated;

commit;
