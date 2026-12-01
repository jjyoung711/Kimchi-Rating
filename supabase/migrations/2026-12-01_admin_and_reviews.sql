-- Kimchi Rating: admin (developer) role + review list for each title.
-- Safe to run more than once. Run it in Supabase:
--   SQL Editor (SQL 편집기) > New query (새 쿼리) > paste everything > Run (실행).
-- Before running: change the email on the last line to the Google account that should be admin.

-- 1. Who is an admin. No policies: nobody can read or change this table from the app.
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins a where a.user_id = auth.uid());
$$;

-- 2. Everyone's rating and review for one title (nicknames only, never emails or private notes).
--    entry_id lets an admin remove a row.
create or replace function public.get_title_reviews(p_catalog_id text, p_season_id text default null)
returns table (entry_id uuid, nickname text, slug text, rating_half_steps smallint, review text, updated_at timestamptz)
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

-- 3. Admin actions. Each checks is_admin() on the server, so the app cannot fake it.
create or replace function public.admin_clear_review(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.entries set public_review = '' where id = p_entry_id;
end;
$$;

create or replace function public.admin_delete_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.entries where id = p_entry_id;
end;
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.get_title_reviews(text, text) from public;
revoke all on function public.admin_clear_review(uuid) from public;
revoke all on function public.admin_delete_entry(uuid) from public;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.get_title_reviews(text, text) to anon, authenticated;
grant execute on function public.admin_clear_review(uuid) to authenticated;
grant execute on function public.admin_delete_entry(uuid) to authenticated;

-- 4. Make this Google account an admin (it must have signed in to the app once).
insert into public.app_admins (user_id)
select id from auth.users where lower(email) = lower('jjyoung711@gmail.com')
on conflict do nothing;
