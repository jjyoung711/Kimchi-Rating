-- LOCAL TESTING ONLY. Run after local_auth_shim.sql and schema.sql on a throwaway database:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/local_auth_shim.sql -f supabase/schema.sql -f supabase/tests/rls_test.sql
-- Checks that a visitor (anon), account A, account B and account C are kept apart, sharing switches work,
-- nobody can change another person's ratings, and private notes / emails never leak.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create schema if not exists t;
create or replace function t.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if coalesce(cond, false) then raise notice 'PASS  %', label; else raise exception 'FAIL  %', label; end if;
end $$;
create or replace function t.blocked(sql text, label text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    raise notice 'PASS  % (blocked: %)', label, sqlerrm;
    return;
  end;
  raise exception 'FAIL  % (was allowed)', label;
end $$;
create or replace function t.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function t.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
end $$;
grant usage on schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

\set A '''aaaaaaaa-0000-4000-8000-000000000001'''
\set B '''bbbbbbbb-0000-4000-8000-000000000002'''
\set C '''cccccccc-0000-4000-8000-000000000003'''

insert into auth.users (id, email) values (:A, 'a@example.test'), (:B, 'b@example.test'), (:C, 'c@example.test');
select t.ok((select count(*) from public.profiles) = 3, 'a profile is created for each new account');
select t.ok((select bool_and(not ranking_public and not community_opt_in and not share_reviews) from public.profiles), 'all sharing is off by default');
create temp table slugs as select id, share_slug from public.profiles;
grant select on slugs to anon, authenticated;

-- ---------- Each account writes its own diary ----------
begin;
select t.as_user(:A);
insert into public.entries (id, content_type, catalog_id, season_id, title, rating_half_steps, private_note, public_review, genres, watched_on) values
  ('11111111-0000-4000-8000-000000000001', 'drama', 'kd-descendants-of-the-sun-2016', null, 'Descendants of the Sun', 18, 'A-SECRET-NOTE', 'Loved it', '{romance}', '[{"id":"viki","detail":"A-PRIVATE-DETAIL"}]'),
  ('11111111-0000-4000-8000-000000000002', 'drama', 'kd-dali-and-cocky-prince-2021', null, 'Dali and Cocky Prince', 0, 'A-SECRET-2', '', '{}', '[]'),
  ('11111111-0000-4000-8000-000000000003', 'drama', 'kd-squid-game-2021', null, 'Squid Game', null, '', '', '{}', '[]'),
  ('11111111-0000-4000-8000-000000000004', 'movie', null, null, 'My manual movie', 14, '', '', '{}', '[]'),
  ('11111111-0000-4000-8000-000000000005', 'drama', 'kd-squid-game-2021', 'kd-squid-game-2-2024', 'Squid Game 2', 12, '', '', '{}', '[]');
select t.ok((select count(*) from public.entries) = 5, 'A sees exactly A''s 5 entries');
select t.blocked($q$insert into public.entries (id, content_type, catalog_id, title, rating_half_steps) values ('11111111-0000-4000-8000-000000000009','drama','kd-descendants-of-the-sun-2016','again',10)$q$,
  'A cannot add a second rating for the same title');
commit;

begin;
select t.as_user(:B);
insert into public.entries (id, content_type, catalog_id, title, rating_half_steps, keep_private) values
  ('22222222-0000-4000-8000-000000000001', 'drama', 'kd-descendants-of-the-sun-2016', 'Descendants of the Sun', 10, false),
  ('22222222-0000-4000-8000-000000000002', 'drama', 'kd-dali-and-cocky-prince-2021', 'Dali and Cocky Prince', 20, true),
  ('22222222-0000-4000-8000-000000000003', 'movie', null, 'My manual movie', 2, false);
select t.ok((select count(*) from public.entries) = 3, 'B sees only B''s 3 entries, none of A''s');
select t.ok(not exists (select 1 from public.entries where private_note like 'A-SECRET%'), 'B cannot read A''s private notes');
select t.ok((select count(*) from public.profiles) = 1, 'B sees only B''s own profile (no emails or other profiles)');

-- B tries to change A's data in every way
update public.entries set rating_half_steps = 0 where id = '11111111-0000-4000-8000-000000000001';
delete from public.entries where id = '11111111-0000-4000-8000-000000000002';
update public.profiles set ranking_public = true, nickname = 'hacked' where id = :A;
select t.blocked($q$insert into public.entries (id, user_id, content_type, title, rating_half_steps) values ('22222222-0000-4000-8000-000000000009','aaaaaaaa-0000-4000-8000-000000000001','drama','planted',20)$q$,
  'B cannot add an entry into A''s diary');
select t.blocked($q$insert into public.entries (id, content_type, title, rating_half_steps) values ('11111111-0000-4000-8000-000000000001','drama','overwrite',0) on conflict (id) do update set rating_half_steps = 0$q$,
  'B cannot overwrite A''s entry with an upsert');
select t.blocked($q$update public.entries set user_id = 'aaaaaaaa-0000-4000-8000-000000000001' where id = '22222222-0000-4000-8000-000000000001'$q$,
  'B cannot move an entry to another account');
select t.blocked($q$truncate public.entries$q$, 'B cannot wipe the entries table');
select t.blocked($q$delete from public.profiles where id = 'bbbbbbbb-0000-4000-8000-000000000002'$q$, 'profiles cannot be deleted directly');
select t.blocked($q$update public.entries set rating_half_steps = 21 where id = '22222222-0000-4000-8000-000000000001'$q$, 'ratings outside 0–10 are rejected');
update public.entries set rating_half_steps = 15, rating_tenths = 73 where id = '22222222-0000-4000-8000-000000000001';
select t.ok((select rating_half_steps from public.get_title_reviews_exact('kd-descendants-of-the-sun-2016') where slug = (select share_slug from public.profiles)) = 14.6, 'a 7.3 rating is saved and shown exactly');
select t.blocked($q$update public.entries set rating_tenths = 101 where id = '22222222-0000-4000-8000-000000000001'$q$, 'tenths outside 0–10 are rejected');
update public.entries set rating_half_steps = 10 where id = '22222222-0000-4000-8000-000000000001';
select t.ok((select rating_exact from public.entries where id = '22222222-0000-4000-8000-000000000001') = 10, 'a rating changed by an older app version wins');
commit;
select t.ok((select rating_half_steps from public.entries where id = '11111111-0000-4000-8000-000000000001') = 18, 'A''s rating is unchanged after B''s attempts');
select t.ok((select count(*) from public.entries where user_id = :A) = 5, 'A''s entries were not deleted by B');
select t.ok((select not ranking_public and nickname <> 'hacked' from public.profiles where id = :A), 'A''s profile was not changed by B');

begin;
select t.as_user(:C);
insert into public.entries (id, content_type, catalog_id, title, rating_half_steps) values
  ('33333333-0000-4000-8000-000000000001', 'drama', 'kd-descendants-of-the-sun-2016', 'Descendants of the Sun', 4);
commit;

-- ---------- Visitor without an account ----------
begin;
select t.as_anon();
select t.blocked($q$select * from public.entries$q$, 'a visitor cannot read the entries table');
select t.blocked($q$select * from public.profiles$q$, 'a visitor cannot read profiles');
select t.blocked($q$insert into public.entries (id, content_type, title) values (gen_random_uuid(),'drama','x')$q$, 'a visitor cannot write entries');
select t.blocked($q$select public.delete_my_account()$q$, 'a visitor cannot call delete_my_account');
select t.ok(public.get_public_ranking((select share_slug from slugs where id = 'aaaaaaaa-0000-4000-8000-000000000001')) is null, 'A''s link shows nothing while sharing is off');
select t.ok((select count(*) from public.get_community_ranking(null, 1)) = 0, 'Community Ranking is empty while nobody opted in');
commit;

-- ---------- A turns on the ranking link ----------
begin;
select t.as_user(:A);
update public.profiles set ranking_public = true where id = :A;
commit;
begin;
select t.as_anon();
create temp table pub on commit drop as select public.get_public_ranking((select share_slug from slugs where id = 'aaaaaaaa-0000-4000-8000-000000000001')) as j;
select t.ok((select j is not null from pub), 'the link works without signing in once sharing is on');
select t.ok((select jsonb_array_length(j->'entries') from pub) = 5, 'the shared ranking lists A''s 5 titles');
select t.ok((select j::text not like '%A-SECRET%' from pub), 'private notes are never in the shared ranking');
select t.ok((select j::text not like '%example.test%' from pub), 'email is never in the shared ranking');
select t.ok((select j::text not like '%A-PRIVATE-DETAIL%' from pub), 'watched-on free text is never shared');
select t.ok((select bool_and(e->>'publicReview' = '' and e->'genres' = '[]'::jsonb and e->'watchedOn' = '[]'::jsonb) from pub, jsonb_array_elements(j->'entries') e), 'reviews, genres and services are hidden until chosen');
commit;
begin;
select t.as_user(:A);
update public.profiles set share_reviews = true, share_genres = true where id = :A;
update public.entries set keep_private = true where id = '11111111-0000-4000-8000-000000000004';
commit;
begin;
select t.as_anon();
create temp table pub2 on commit drop as select public.get_public_ranking((select share_slug from slugs where id = 'aaaaaaaa-0000-4000-8000-000000000001')) as j;
select t.ok((select count(*) from pub2, jsonb_array_elements(j->'entries') e where e->>'publicReview' = 'Loved it') = 1, 'a chosen public review is shown');
select t.ok((select count(*) from pub2, jsonb_array_elements(j->'entries') e where e->'genres' ? 'romance') = 1, 'chosen genres are shown');
select t.ok((select jsonb_array_length(j->'entries') from pub2) = 4, 'a title marked Keep private disappears from the shared ranking');
select t.ok(public.get_public_ranking((select share_slug from slugs where id = 'bbbbbbbb-0000-4000-8000-000000000002')) is null, 'B''s ranking stays private (B did not share)');
commit;

-- ---------- Community Ranking ----------
begin;
select t.as_user(:A); update public.profiles set community_opt_in = true where id = :A;
commit;
begin;
select t.as_user(:B); update public.profiles set community_opt_in = true where id = :B;
commit;
begin;
select t.as_anon();
create temp table cr on commit drop as select * from public.get_community_ranking(null, 1);
select t.ok((select raters = 2 and avg_half_steps = 14 from cr where catalog_id = 'kd-descendants-of-the-sun-2016' and season_id is null), 'average of A (9.0) and B (5.0) = 7.0 from 2 ratings; C did not opt in');
select t.ok((select raters = 1 and avg_half_steps = 0 from cr where catalog_id = 'kd-dali-and-cocky-prince-2021'), 'a real 0 counts; B''s private 10 is left out');
select t.ok(not exists (select 1 from cr where catalog_id = 'kd-squid-game-2021' and season_id is null), 'Not rated is left out of the average');
select t.ok((select raters = 1 and avg_half_steps = 12 from cr where season_id = 'kd-squid-game-2-2024'), 'a season is ranked separately from the series');
select t.ok(not exists (select 1 from cr where catalog_id is null), 'manual titles are never merged into Community Ranking');
select t.ok((select count(*) from public.get_community_raters('kd-descendants-of-the-sun-2016', null)) = 1, 'only people who share a link are listed by nickname (A, not B)');
commit;
begin;
select t.as_user(:A);
update public.entries set rating_half_steps = 20 where id = '11111111-0000-4000-8000-000000000001';
commit;
begin;
select t.as_anon();
select t.ok((select raters = 2 and avg_half_steps = 15 from public.get_community_ranking('drama', 1) where catalog_id = 'kd-descendants-of-the-sun-2016' and season_id is null), 'editing a rating updates the average without adding a rater');
commit;

-- ---------- Turning sharing off, deleting ----------
begin;
select t.as_user(:A); update public.profiles set ranking_public = false where id = :A;
commit;
begin;
select t.as_anon();
select t.ok(public.get_public_ranking((select share_slug from slugs where id = 'aaaaaaaa-0000-4000-8000-000000000001')) is null, 'after turning the link off, the old link stops working');
select t.ok((select raters from public.get_community_ranking(null, 1) where catalog_id = 'kd-descendants-of-the-sun-2016' and season_id is null) = 2, 'turning the link off does not change Community Ranking (separate switch)');
commit;
begin;
select t.as_user(:A); update public.profiles set community_opt_in = false where id = :A;
commit;
begin;
select t.as_anon();
select t.ok((select raters = 1 and avg_half_steps = 10 from public.get_community_ranking(null, 1) where catalog_id = 'kd-descendants-of-the-sun-2016' and season_id is null), 'leaving Community Ranking removes A''s rating from the average');
commit;
begin;
select t.as_user(:B);
delete from public.entries where id = '22222222-0000-4000-8000-000000000001';
commit;
begin;
select t.as_anon();
select t.ok(not exists (select 1 from public.get_community_ranking(null, 1) where catalog_id = 'kd-descendants-of-the-sun-2016' and season_id is null), 'a deleted entry disappears from Community Ranking');
commit;
begin;
select t.as_user(:C);
select public.delete_my_account();
commit;
select t.ok(not exists (select 1 from auth.users where id = :C), 'delete_my_account removes the account');
select t.ok(not exists (select 1 from public.entries where user_id = :C) and not exists (select 1 from public.profiles where id = :C), 'and all of its entries and profile');
select t.ok((select count(*) from public.entries where user_id = :A) = 5 and (select count(*) from public.entries where user_id = :B) = 2, 'other accounts are untouched');

begin;
select t.as_user(:A);
select t.blocked($q$update public.profiles set nickname = '' where id = 'aaaaaaaa-0000-4000-8000-000000000001'$q$, 'an empty nickname is rejected');
select t.blocked($q$update public.profiles set share_slug = 'x' where id = 'aaaaaaaa-0000-4000-8000-000000000001'$q$, 'an invalid link id is rejected');
commit;
\echo 'ALL RLS CHECKS PASSED'
