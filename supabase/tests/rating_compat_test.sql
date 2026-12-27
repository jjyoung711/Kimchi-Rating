-- LOCAL TESTING ONLY. Prints PASS / FAIL per check and ends with an error if anything failed.
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned
create temp table res (n serial, ok boolean, name text);
grant all on res to authenticated; grant all on sequence res_n_seq to authenticated;
create schema t; grant usage on schema t to authenticated;

create function t.ok(ok boolean, name text) returns void language sql as $$ insert into res (ok, name) values (coalesce(ok, false), name) $$;
create function t.login(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', u::text, false) $$;

-- The same upsert the Supabase API makes: only the columns in the payload are written.
create function t.save(p jsonb) returns void language plpgsql as $$
declare cols text; sets text;
begin
  select string_agg(quote_ident(k), ','), string_agg(format('%1$I = excluded.%1$I', k), ',') into cols, sets from jsonb_object_keys(p) k;
  execute format('insert into public.entries (%1$s) select %1$s from jsonb_populate_record(null::public.entries, $1) on conflict (id) do update set %2$s', cols, sets) using p;
end $$;
-- Payload keys copied from entryToRow in commit 103358b (old app).
create function t.old_app(u uuid, e uuid, half int, review text default '') returns void language sql as $$
  select t.save(jsonb_build_object('id', e, 'user_id', u, 'content_type', 'drama', 'catalog_id', 'compat', 'season_id', null, 'title', 'Compat', 'year', 2020,
    'genres', '[]'::jsonb, 'custom_genres', '[]'::jsonb, 'moods', '[]'::jsonb, 'custom_moods', '[]'::jsonb, 'rating_half_steps', half,
    'watched_on', '[]'::jsonb, 'private_note', '', 'public_review', review, 'keep_private', false, 'created_at', now(), 'updated_at', now()))
$$;
-- The new app (4edf772) sends the same plus rating_tenths.
create function t.new_app(u uuid, e uuid, tenths int) returns void language sql as $$
  select t.save(jsonb_build_object('id', e, 'user_id', u, 'content_type', 'drama', 'catalog_id', 'compat', 'season_id', null, 'title', 'Compat', 'year', 2020,
    'genres', '[]'::jsonb, 'custom_genres', '[]'::jsonb, 'moods', '[]'::jsonb, 'custom_moods', '[]'::jsonb, 'rating_half_steps', round(tenths / 5.0), 'rating_tenths', tenths,
    'watched_on', '[]'::jsonb, 'private_note', '', 'public_review', '', 'keep_private', false, 'created_at', now(), 'updated_at', now()))
$$;
-- Every place the new app reads this score from, as scores 0-10, plus what old app versions read.
create function t.check_all(want numeric, want_old numeric, label text) returns void language plpgsql as $$
declare u uuid := auth.uid(); s text; got numeric;
begin
  select share_slug into s from public.profiles where id = u;
  select rating_exact / 2 into got from public.entries where catalog_id = 'compat';
  perform t.ok(got is not distinct from want, format('%s | my diary: want %s, got %s', label, want, round(got, 1)));
  select (x->>'ratingHalfSteps')::numeric / 2 into got from jsonb_array_elements(public.get_public_ranking_exact(s)->'entries') x where x->>'catalogId' = 'compat';
  perform t.ok(got is not distinct from want, format('%s | public profile: want %s, got %s', label, want, round(got, 1)));
  select rating_half_steps / 2 into got from public.get_title_reviews_exact('compat') where slug = s;
  perform t.ok(got is not distinct from want, format('%s | title reviews: want %s, got %s', label, want, round(got, 1)));
  -- B always rates 5.0, so the average is (want + 5) / 2.
  select avg_half_steps / 2 into got from public.get_community_ranking_exact('drama', 1) where catalog_id = 'compat';
  perform t.ok(got = coalesce((want + 5) / 2, 5), format('%s | community average: want %s, got %s', label, round(coalesce((want + 5) / 2, 5), 2), round(got, 2)));
  select avg_half_steps / 2 into got from public.get_community_ranking('drama', 1) where catalog_id = 'compat';
  perform t.ok(got = coalesce((want_old + 5) / 2, 5), format('%s | community average in the old app: want %s, got %s', label, round(coalesce((want_old + 5) / 2, 5), 2), round(got, 2)));
  select (x->>'ratingHalfSteps')::numeric / 2 into got from jsonb_array_elements(public.get_public_ranking(s)->'entries') x where x->>'catalogId' = 'compat';
  perform t.ok(got is not distinct from want_old, format('%s | public profile in the old app: want %s, got %s', label, want_old, round(got, 1)));
end $$;
grant execute on all functions in schema t to authenticated;

\set A '''aaaaaaaa-0000-4000-8000-000000000001'''
\set B '''bbbbbbbb-0000-4000-8000-000000000002'''
\set EA '''11111111-0000-4000-8000-0000000000aa'''
\set EB '''22222222-0000-4000-8000-0000000000bb'''

-- 1. Existing data is preserved by the migration (including updated_at).
select t.ok(not exists (select 1 from public.seed_before b full join public.entries e using (id) where b.j is distinct from to_jsonb(e) - 'rating_tenths'), 'migration | every existing value and visible score is identical');
select t.ok((select rating_tenths = 73 from public.entries where catalog_id = 'seed-new'), 'migration | a valid 7.3 keeps its tenths');
select t.ok((select tgenabled = 'O' from pg_trigger where tgname = 'entries_touch' and tgrelid = 'public.entries'::regclass), 'migration | updated_at trigger is on');

set role authenticated;
select t.login(:B); select t.old_app(:B, :EB, 10);
select t.login(:A);
-- 2. The reported case.
select t.new_app(:A, :EA, 73);          select t.check_all(7.3, 7.5, 'new app 7.3');
select t.old_app(:A, :EA, 14);          select t.check_all(7.0, 7.0, 'then old app 7.0');
select t.old_app(:A, :EA, 15);          select t.check_all(7.5, 7.5, 'then old app 7.5');
-- Community order: a title at 6.2 must rank below this one (6.25), but above it if 7.3 comes back (6.15).
insert into public.entries (id, user_id, content_type, catalog_id, title, rating_half_steps, rating_tenths) values (gen_random_uuid(), :A, 'drama', 'rival', 'Rival', 12, 62);
select t.ok((select max(avg_half_steps) filter (where catalog_id = 'compat') > max(avg_half_steps) filter (where catalog_id = 'rival') from public.get_community_ranking_exact('drama', 1)), 'then old app 7.5 | community rank: above a title at 6.2');
-- 3. Around it.
select t.new_app(:A, :EA, 73);          select t.check_all(7.3, 7.5, 'new app 7.3 again');
select t.old_app(:A, :EA, 15, 'edited'); select t.check_all(7.3, 7.5, 'old app edits only the review');
select t.old_app(:A, :EA, null);        select t.check_all(null, null, 'old app clears the rating');
select t.old_app(:A, :EA, 15);          select t.check_all(7.5, 7.5, 'old app rates 7.5 after clearing');
select t.new_app(:A, :EA, 74);          select t.check_all(7.4, 7.5, 'new app 7.4');
select t.new_app(:A, :EA, null);        select t.check_all(null, null, 'new app clears the rating');
-- 4. A row that was already left over before the fix.
update public.entries set rating_half_steps = 15 where catalog_id = 'seed-stale';
select t.ok((select rating_exact = 15 from public.entries where catalog_id = 'seed-stale'), 'left-over row | old app 7.5 stays 7.5');
reset role;

-- 5. Every new-app score, then every pair of old-app scores (one row per combination).
create temp table combo as
  select gen_random_uuid() as id, v, h1, h2 from generate_series(0, 100) v, generate_series(0, 20) h1, generate_series(0, 20) h2 where h1 <> round(v / 5.0);
insert into public.entries (id, user_id, content_type, catalog_id, title, rating_half_steps, rating_tenths)
  select id, :A, 'movie', 'combo-' || id, 'Combo', round(v / 5.0), v from combo;
select t.ok(count(*) filter (where e.rating_exact is distinct from v / 5.0) = 0, format('all combinations | new app score saved exactly: %s of %s wrong', count(*) filter (where e.rating_exact is distinct from v / 5.0), count(*))) from combo join public.entries e using (id);
update public.entries e set rating_half_steps = h1 from combo c where c.id = e.id;
update public.entries e set rating_half_steps = h2 from combo c where c.id = e.id;
select t.ok(count(*) filter (where e.rating_exact is distinct from h2) = 0, format('all combinations | new score, then old app twice: %s of %s wrong', count(*) filter (where e.rating_exact is distinct from h2), count(*))) from combo join public.entries e using (id);

select case when ok then 'PASS ' else 'FAIL ' end || name from res order by n;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' from res;
do $$ begin if exists (select 1 from res where not ok) then raise exception 'rating compatibility checks failed'; end if; end $$;
