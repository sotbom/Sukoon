-- Checks for step 29 (migrations/20261221000200_step_29_learners.sql, once 27_learners.sql), run against the local
-- stand-in database (see harness.sh). It runs the step 28 checks first (and those before), then step 29 twice (safe twice).
\ir 26_photo_profile.test.sql
\ir ../migrations/20261221000200_step_29_learners.sql
\ir ../migrations/20261221000200_step_29_learners.sql

begin;
do $$
declare
  L uuid := gen_random_uuid(); S uuid := gen_random_uuid(); W uuid := gen_random_uuid(); r jsonb;
begin
  perform t.ok((select count(*) from public.schema_steps where step = 29) = 1, 'step 29 is recorded once');
  insert into auth.users (id, email) values (L, 'sk-lrna-0001@id.test'), (S, 'sk-lrns-0002@id.test'), (W, 'sk-lrnw-0003@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values (S, 'seeker', 'Learn Sana', 'woman', true), (W, 'wali', null, null, false);

  -- ── a learner makes their own row, with no gender and no card ──
  perform t.as_user(L);
  insert into public.profiles (id, role, handle) values (L, 'learner', 'Learn Laila');
  perform t.ok((select role from public.profiles where id = L) = 'learner', 'a learner can create their own row');
  perform t.as_admin();
  perform t.err(format('insert into public.profiles (id, role, handle) values (%L, %L, %L)', W, 'teacher', 'Nobody'), 'profiles_role_check', 'no other role');
  perform t.as_user(L);

  -- ── a learner takes no part in anything between two people ──
  perform t.err(format('insert into public.wali_links (seeker_id, code) values (%L, %L)', L, 'LEARNCODE1'), 'row-level security', 'a learner cannot invite a wali');
  perform t.ok((select count(*) from public.explore_list()) = 0, 'a learner sees nobody in Explore');
  perform t.as_user(S);
  perform t.ok(not exists (select 1 from public.explore_list() x where (to_jsonb(x)->>'id')::uuid = L), 'nobody sees a learner in Explore');
  perform t.err(format('select public.express_interest(%L)', L), 'not available', 'nobody can show interest in a learner');

  -- ── a learner cannot change their role by hand ──
  perform t.as_user(L);
  perform t.err(format('update public.profiles set role = %L where id = %L', 'seeker', L), 'permission denied', 'role cannot be changed directly');

  -- ── become_seeker: only a learner, only for themselves ──
  perform t.err('select public.become_seeker(null)', 'woman or man', 'a gender is needed');
  perform t.err('select public.become_seeker(''other'')', 'woman or man', 'only woman or man');
  perform t.ok(public.become_seeker('woman'), 'a learner joins the matrimonial service');
  perform t.ok((select role = 'seeker' and gender = 'woman' and not visible from public.profiles where id = L), 'now a seeker, not visible yet');
  perform t.ok(public.become_seeker('woman'), 'a second tap changes nothing');
  perform t.as_user(W);
  perform t.err('select public.become_seeker(''man'')', 'came to learn', 'a wali cannot use it');
  perform t.as_user(null);
  perform t.err('select public.become_seeker(''man'')', 'Sign in', 'not without signing in');
end $$;
rollback;
select 'all 27_learners checks passed' as result;
