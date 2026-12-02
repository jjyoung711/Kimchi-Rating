-- 2026-12-02: Kimchi Board — the 10 people with the most titles in their diary.
-- Returns only public things: rank, nickname, ranking link slug, title count, and whether the row is you.
-- Run once in Supabase: SQL Editor (SQL 편집기) > New query > paste > Run.

drop function if exists public.get_kimchi_board(integer);
create function public.get_kimchi_board(p_limit integer default 10)
returns table (
  rank integer,
  nickname text,
  slug text,
  titles integer,
  is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with counts as (
    select e.user_id, count(*)::integer as titles, max(e.created_at) as last_added
    from public.entries e
    group by e.user_id
  )
  select
    (rank() over (order by c.titles desc))::integer as rank,
    p.nickname,
    p.share_slug as slug,
    c.titles,
    coalesce(p.id = auth.uid(), false) as is_me
  from counts c
  join public.profiles p on p.id = c.user_id
  order by c.titles desc, c.last_added asc
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

revoke all on function public.get_kimchi_board(integer) from public;
grant execute on function public.get_kimchi_board(integer) to anon, authenticated;
