-- Checks for step 30 (migrations/20261221090000_step_30_learner_gender_and_counts.sql), run against the local
-- stand-in database (see harness.sh). It runs the step 29 checks first (and those before), then step 30 twice (safe twice).
\ir 27_learners.test.sql
\ir ../migrations/20261221090000_step_30_learner_gender_and_counts.sql
\ir ../migrations/20261221090000_step_30_learner_gender_and_counts.sql

begin;
do $$
declare
  WF uuid := gen_random_uuid(); HM uuid := gen_random_uuid(); SW uuid := gen_random_uuid(); OLD uuid := gen_random_uuid();
  SK uuid := gen_random_uuid(); ADM uuid := gen_random_uuid(); r jsonb; base jsonb;
begin
  perform t.ok((select count(*) from public.schema_steps where step = 30) = 1, 'step 30 is recorded once');
  insert into auth.users (id, email) values (WF, 'sk-lgwf-0001@id.test'), (HM, 'sk-lghm-0002@id.test'), (SW, 'sk-lgsw-0003@id.test'),
    (OLD, 'sk-lgol-0004@id.test'), (SK, 'sk-lgsk-0005@id.test'), (ADM, 'sk-lgad-0006@id.test');
  insert into public.profiles (id, role, handle, gender) values (SK, 'seeker', 'Gender Seeker', 'man'), (ADM, 'seeker', 'Gender Admin', 'woman');
  perform public.make_admin('SK-LGAD-0006');
  perform t.as_user(ADM); base := public.admin_learners();

  -- ── learners create their rows with a gender and a path ──
  perform t.as_user(WF); insert into public.profiles (id, role, handle, gender, learn_path) values (WF, 'learner', 'Gender Wife', 'woman', 'married');
  perform t.as_user(HM); insert into public.profiles (id, role, handle, gender, learn_path) values (HM, 'learner', 'Gender Husband', 'man', 'married');
  perform t.as_user(SW); insert into public.profiles (id, role, handle, gender, learn_path, was_learner) values (SW, 'learner', 'Gender Single', 'woman', 'single', true);
  perform t.as_user(OLD); insert into public.profiles (id, role, handle) values (OLD, 'learner', 'Gender Older');   -- from 0.14.0: neither
  perform t.as_admin();
  perform t.ok(not (select was_learner from public.profiles where id = SW), 'a new row cannot claim it began as a learner');
  perform t.as_user(SK);
  perform t.err(format('update public.profiles set learn_path = %L where id = %L', 'married', SK), 'profiles_learn_path_check', 'a seeker has no path');
  perform t.err(format('update public.profiles set was_learner = true where id = %L', SK), 'permission denied', 'was_learner cannot be set by hand');
  perform t.as_user(SW);
  perform t.err(format('update public.profiles set learn_path = %L where id = %L', 'divorced', SW), 'profiles_learn_path_check', 'only single or married');
  update public.profiles set learn_path = 'married' where id = SW;
  perform t.ok((select learn_path from public.profiles where id = SW) = 'married', 'a learner changes their own path');
  update public.profiles set learn_path = 'single' where id = SW;

  -- ── the totals, for admins only ──
  perform t.as_user(WF);
  perform t.err('select public.admin_learners()', 'Only an admin', 'not for a learner');
  perform t.as_user(ADM); r := public.admin_learners();
  perform t.ok((r->>'learners')::int - (base->>'learners')::int = 4, 'four new learners');
  perform t.ok((r->>'wives')::int - (base->>'wives')::int = 1 and (r->>'husbands')::int - (base->>'husbands')::int = 1, 'one wife and one husband');
  perform t.ok((r->>'single_women')::int - (base->>'single_women')::int = 1 and (r->>'single_men')::int = (base->>'single_men')::int, 'one unmarried woman, no unmarried man');
  perform t.ok((r->>'not_given')::int - (base->>'not_given')::int = 1, 'the older learner gave neither');
  perform t.ok((r->>'new_week')::int - (base->>'new_week')::int = 4, 'all four are new this week');
  perform t.ok(not (r::text ilike '%Gender%'), 'no names in the totals');

  -- ── become_seeker keeps the gender given at the start ──
  perform t.as_user(SW);
  perform t.ok(public.become_seeker(null), 'no need to ask again');
  perform t.ok((select role = 'seeker' and gender = 'woman' and learn_path is null and was_learner and not visible from public.profiles where id = SW),
    'a seeker now, still a woman, no path, counted as from learning');
  perform t.as_user(HM);
  perform t.ok(public.become_seeker('woman'), 'a different answer later is ignored');
  perform t.ok((select gender from public.profiles where id = HM) = 'man', 'the first answer stays');
  perform t.as_user(OLD);
  perform t.err('select public.become_seeker(null)', 'woman or man', 'an older learner without a gender is asked');
  perform t.ok(public.become_seeker('man'), 'and can answer then');
  perform t.as_user(ADM); r := public.admin_learners();
  perform t.ok((r->>'joined_matching')::int - (base->>'joined_matching')::int = 3, 'three joined the matrimonial service from learning');
  perform t.ok((r->>'learners')::int - (base->>'learners')::int = 1, 'one learner left');
end $$;
rollback;
select 'all step 30 checks passed' as result;
