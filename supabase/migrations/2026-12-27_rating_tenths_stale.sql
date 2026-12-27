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
