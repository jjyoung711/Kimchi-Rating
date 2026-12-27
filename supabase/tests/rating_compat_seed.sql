-- LOCAL TESTING ONLY. Run on a throwaway database after schema.sql, BEFORE the proposed fix.
\set ON_ERROR_STOP on
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a@example.test'), ('bbbbbbbb-0000-4000-8000-000000000002', 'b@example.test');
insert into public.entries (id, user_id, content_type, catalog_id, title, rating_half_steps, rating_tenths, public_review, updated_at) values
  ('eeeeeeee-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'drama', 'seed-old',   'Old 7.5',            15, null, 'r1', '2026-12-01'),
  ('eeeeeeee-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'drama', 'seed-new',   'New 7.3',            15, 73,   'r2', '2026-12-02'),
  ('eeeeeeee-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'drama', 'seed-stale', 'Left-over 7.3, 7.0', 14, 73,   'r3', '2026-12-03'),
  ('eeeeeeee-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000001', 'drama', 'seed-none',  'Not rated',          null, null, 'r4', '2026-12-04');
-- Everything except the left-over rating_tenths itself must be identical after the fix.
create table public.seed_before as select to_jsonb(e) - 'rating_tenths' as j, e.id from public.entries e;
