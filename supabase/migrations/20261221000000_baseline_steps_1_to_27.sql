-- Sukoon baseline (D-105): the database already has steps 1 to 27.
--
-- Steps 1 to 27 were made by the numbered scripts supabase/01_foundation.sql to supabase/25_light_steps.sql,
-- which the owner pasted into Supabase > SQL Editor by hand. They are NOT copied here, so Supabase never runs
-- them again. This file only checks that they are there:
--   * on the live database (steps 1 to 27 done) it changes nothing, and Supabase records it as applied;
--   * on a database without them it stops with a clear message, and nothing after it runs.
-- To build a new, empty database: run 01 to 25 by hand in the SQL Editor first, then let the migrations run.
--
-- Every change to the database from step 28 on is a file in this folder, named <date and time>_<what>.sql.
-- Supabase runs each new file once, in name order, when a pull request that adds it is merged into main.

-- Step 27 (25_light_steps.sql) is the last numbered script, and it refused to run without step 26 before it.
do $$ begin
  if to_regclass('public.schema_steps') is null or not exists (select 1 from public.schema_steps where step = 27) then
    raise exception 'Sukoon baseline: step 27 is missing. Run supabase/01_foundation.sql to 25_light_steps.sql in the SQL Editor first.';
  end if;
end $$;
