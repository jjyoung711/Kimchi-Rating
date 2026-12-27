-- =====================================================================
-- Kimchi Rating — Supabase database setup
-- Run this whole file once in: Supabase Dashboard > SQL Editor > New query > Run.
-- It is safe to run again: it only creates or replaces objects.
-- It never deletes user data (no DROP TABLE, no DELETE, no TRUNCATE).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------

-- Public profile (nickname + sharing choices). Email is never stored here.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null default 'K-Fan',
  share_slug text not null unique
    default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  -- Personal ranking link: anyone with the link can read it while this is true.
  ranking_public boolean not null default true,
  -- Counting my ratings in Community Ranking (separate from the link).
  community_opt_in boolean not null default true,
  -- Extra details shown publicly only if the owner turns them on.
  share_reviews boolean not null default true,
  share_genres boolean not null default true,
  share_moods boolean not null default true,
  share_services boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint nickname_length check (char_length(btrim(nickname)) between 1 and 40),
  constraint share_slug_format check (share_slug ~ '^[a-z0-9]{8,32}$')
);

-- One diary entry per row. Only the owner can read or change it.
create table if not exists public.entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  content_type text not null,
  catalog_id text,              -- shared catalog id; null for manually added titles
  season_id text,               -- a specific season, kept apart from the whole series
  title text not null,          -- title snapshot (or the manual title)
  year integer,
  genres text[] not null default '{}',
  custom_genres text[] not null default '{}',
  moods text[] not null default '{}',
  custom_moods text[] not null default '{}',
  rating_half_steps smallint,   -- 0..20 (= 0.0 .. 10.0 kimchis); null = Not rated
  watched_on jsonb not null default '[]'::jsonb,
  private_note text not null default '',   -- old private notes; never returned by any public function
  public_review text not null default '',  -- the review: everyone can see it
  keep_private boolean not null default false, -- legacy; the app no longer sets it
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint content_type_valid check (content_type in ('drama', 'movie', 'tv_show', 'youtube')),
  constraint rating_range check (rating_half_steps is null or rating_half_steps between 0 and 20),
  constraint title_length check (char_length(btrim(title)) between 1 and 300),
  constraint note_length check (char_length(private_note) <= 5000),
  constraint review_length check (char_length(public_review) <= 2000),
  constraint year_range check (year is null or year between 1900 and 2100),
  constraint watched_on_is_array check (jsonb_typeof(watched_on) = 'array')
);

-- One valid rating per person per catalog title (or per season).
-- Editing a score updates this row; it never adds a second rater.
create unique index if not exists entries_one_per_title
  on public.entries (user_id, catalog_id, coalesce(season_id, ''))
  where catalog_id is not null;

create index if not exists entries_user_idx on public.entries (user_id);
create index if not exists entries_catalog_idx on public.entries (catalog_id, season_id)
  where catalog_id is not null;

-- Optional copy of the public catalog (filled by catalog_seed.sql). Read-only for everyone.
create table if not exists public.catalog_items (
  id text primary key,
  content_type text not null,
  title text not null,
  title_ko text,
  year integer,
  genres text[] not null default '{}',
  source_url text,
  checked_at date
);

-- ---------------------------------------------------------------------
-- 2. updated_at bookkeeping and automatic profile creation
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists entries_touch on public.entries;
create trigger entries_touch before update on public.entries
  for each row execute function public.touch_updated_at();

-- Keep user_id fixed: an entry can never be moved to another account.
create or replace function public.entries_keep_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'An entry cannot be moved to another account.';
  end if;
  return new;
end;
$$;

drop trigger if exists entries_keep_owner on public.entries;
create trigger entries_keep_owner before update on public.entries
  for each row execute function public.entries_keep_owner();

-- New sign-up -> profile with a random funny Korean-food nickname (no real name, no email).
create or replace function public.random_food_nickname()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  names text[] := array[
    'Kimchiman', 'RottenKimchi', 'RadishKimchi', 'Bulgogi', 'Kimbab',
    'KimchiQueen', 'KimchiKing', 'SpicyKimchi', 'SourKimchi', 'OldKimchi',
    'CucumberKimchi', 'WhiteKimchi', 'GreenOnionKimchi', 'Kkakdugi', 'Bibimbap',
    'Tteokbokki', 'Japchae', 'Samgyeopsal', 'Galbi', 'Mandu',
    'Dumpling', 'Hotteok', 'Bungeoppang', 'Sundae', 'Odeng',
    'FishCake', 'Pajeon', 'Kimchijeon', 'Jjajangmyeon', 'Jjamppong',
    'Ramyeon', 'Naengmyeon', 'Kalguksu', 'Sujebi', 'Samgyetang',
    'Doenjang', 'Gochujang', 'Ssamjang', 'Kongnamul', 'Sigeumchi',
    'Gimmari', 'Dakgalbi', 'Jokbal', 'Bossam', 'Yangnyeom',
    'ChimaekLover', 'FriedChicken', 'Tteok', 'Injeolmi', 'Songpyeon',
    'Yakgwa', 'Bingsu', 'Patbingsu', 'Sikhye', 'Makgeolli',
    'SojuBottle', 'BananaMilk', 'Dalgona', 'Gyeranppang', 'Twigim',
    'Gamjatang', 'Budaejjigae', 'KimchiStew', 'TofuStew', 'Sundubu',
    'Miyeokguk', 'Tteokguk', 'Haemul', 'Ojingeo', 'DriedSquid',
    'Myeolchi', 'Anchovy', 'Gim', 'SeaweedSnack', 'Danmuji',
    'Kimchimom', 'KimchiGrandpa', 'KimchiGrandma', 'LittleMandu', 'BigBulgogi',
    'SleepyMandu', 'HappyKimbab', 'GrumpyKimchi', 'DancingTteok', 'CrispyPajeon',
    'SneakyGochujang', 'LazyRamyeon', 'BouncyTteok', 'SillyJapchae', 'HungryHotteok'
  ];
  base text;
  candidate text;
  i int;
begin
  base := names[1 + floor(random() * array_length(names, 1))::int];
  candidate := base;
  for i in 1..30 loop
    if not exists (select 1 from public.profiles p where lower(p.nickname) = lower(candidate)) then
      return candidate;
    end if;
    candidate := base || (1 + floor(random() * case when i < 10 then 99 else 9999 end))::int;
  end loop;
  return base || substr(md5(random()::text), 1, 6);
end;
$$;

revoke all on function public.random_food_nickname() from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, public.random_food_nickname())
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 3. Row Level Security: people can only touch their own rows
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.entries enable row level security;
alter table public.catalog_items enable row level security;

-- profiles
drop policy if exists "profiles: owner can read" on public.profiles;
create policy "profiles: owner can read" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "profiles: owner can create" on public.profiles;
create policy "profiles: owner can create" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "profiles: owner can update" on public.profiles;
create policy "profiles: owner can update" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- entries
drop policy if exists "entries: owner can read" on public.entries;
create policy "entries: owner can read" on public.entries
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "entries: owner can create" on public.entries;
create policy "entries: owner can create" on public.entries
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "entries: owner can update" on public.entries;
create policy "entries: owner can update" on public.entries
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "entries: owner can delete" on public.entries;
create policy "entries: owner can delete" on public.entries
  for delete to authenticated using (user_id = (select auth.uid()));

-- catalog: anyone may read, nobody may write through the API
drop policy if exists "catalog: anyone can read" on public.catalog_items;
create policy "catalog: anyone can read" on public.catalog_items
  for select to anon, authenticated using (true);

-- Table privileges: visitors (anon) get no direct table access at all.
-- Signed-in users get only the actions their policies allow (no TRUNCATE, no DELETE of profiles).
revoke all on public.profiles from anon, authenticated;
revoke all on public.entries from anon, authenticated;
revoke all on public.catalog_items from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.entries to authenticated;
grant select on public.catalog_items to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Public read-only functions
-- These run with owner rights. Ratings and reviews are public;
-- they never return email or private_note.
-- ---------------------------------------------------------------------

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

-- Delete my account and everything in it (entries and profile cascade).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Please sign in first.';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.get_public_ranking(text) from public;
revoke all on function public.get_community_ranking(text, integer) from public;
revoke all on function public.get_community_raters(text, text) from public;
revoke all on function public.delete_my_account() from public;
revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.get_public_ranking(text) to anon, authenticated;
grant execute on function public.get_community_ranking(text, integer) to anon, authenticated;
grant execute on function public.get_community_raters(text, text) to anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- Done. Next: (optional) run supabase/catalog_seed.sql to copy catalog titles.

-- ===== Admin role and title reviews (same as migrations/2026-12-01_admin_and_reviews.sql) =====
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

-- To make someone an admin: insert into public.app_admins (user_id) select id from auth.users where lower(email) = lower('<their Google email>') on conflict do nothing;

-- ===== Ratings in 0.1 steps (same as migrations/2026-12-26_rating_tenths_add.sql) =====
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

-- ===== Left-over rating_tenths (same as migrations/2026-12-27_rating_tenths_stale.sql) =====
-- Applied to the live project on 2026-12-27. Run after 2026-12-26_rating_tenths_add.sql.
--
-- Problem: older app versions write rating_half_steps only and leave rating_tenths behind.
--   new app 7.3 (15 / 73) -> old app 7.0 (14 / 73, ignored) -> old app 7.5 (15 / 73) -> 7.3 comes back.
-- Fix: the moment the two disagree, forget rating_tenths, so it can never match again later.
-- No rating anyone sees changes: rating_exact already ignores a rating_tenths that disagrees.
begin;

create or replace function public.entries_drop_stale_tenths()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if round(new.rating_tenths / 5.0) is distinct from new.rating_half_steps then
    new.rating_tenths := null;
  end if;
  return new;
end;
$$;

create or replace trigger entries_drop_stale_tenths
  before insert or update on public.entries
  for each row execute function public.entries_drop_stale_tenths();

-- Rows that already disagree (0 rows on 2026-12-27). entries_touch is paused only inside this
-- transaction, so updated_at keeps its value and the order of reviews does not move.
alter table public.entries disable trigger entries_touch;
update public.entries set rating_tenths = null
  where rating_tenths is not null and round(rating_tenths / 5.0) is distinct from rating_half_steps;
alter table public.entries enable trigger entries_touch;

commit;
