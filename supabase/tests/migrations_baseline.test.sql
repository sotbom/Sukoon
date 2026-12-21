-- Checks for the baseline migration (migrations/20261221000000_baseline_steps_1_to_27.sql, D-105), run against the
-- local stand-in database (see harness.sh), where steps 1 to 29 are in place.
--   1. with step 27 there it passes, twice, and changes nothing;
--   2. without step 27 it stops with the Sukoon message (so Supabase would run nothing after it).
\set ON_ERROR_STOP 1
create temp table before_steps as select step, script from public.schema_steps;
\ir ../migrations/20261221000000_baseline_steps_1_to_27.sql
\ir ../migrations/20261221000000_baseline_steps_1_to_27.sql
do $$ begin
  if exists (select step, script from public.schema_steps except select step, script from before_steps)
     or exists (select step, script from before_steps except select step, script from public.schema_steps) then
    raise exception 'FAIL: the baseline changed schema_steps';
  end if;
  raise notice 'ok: the baseline passes on a database with steps 1 to 27, and changes nothing';
end $$;

begin;
delete from public.schema_steps where step = 27;
\echo '(An error saying step 27 is missing should follow: that is the check working.)'
\set ON_ERROR_STOP 0
\ir ../migrations/20261221000000_baseline_steps_1_to_27.sql
\set ON_ERROR_STOP 1
rollback;
set sukoon.last_error = :'LAST_ERROR_MESSAGE';
do $$ begin
  if current_setting('sukoon.last_error') not like 'Sukoon baseline: step 27 is missing.%' then
    raise exception 'FAIL: without step 27 the baseline should stop, but said: %', current_setting('sukoon.last_error');
  end if;
  raise notice 'ok: without step 27 the baseline stops with a clear message';
end $$;
do $$ begin
  if not exists (select 1 from public.schema_steps where step = 27) then raise exception 'FAIL: step 27 was not restored'; end if;
end $$;
select 'all baseline checks passed' as result;
