-- Checks for step 33 (migrations/20261221140000_step_33_rishta_outcome.sql), run against the local stand-in
-- database (see harness.sh). It runs the 05 checks first, for the shared helpers (t.ready_pair and the rest),
-- then step 33 twice (safe twice).
\ir 05_family_notices.test.sql
\ir ../migrations/20261221140000_step_33_rishta_outcome.sql
\ir ../migrations/20261221140000_step_33_rishta_outcome.sql

-- Two seekers in an open conversation who both chose to take it to their families. Returns the path.
create or replace function t.families_pair(x uuid, y uuid) returns uuid language plpgsql as $$
declare pid uuid;
begin
  pid := t.ready_pair(x, y);
  perform t.as_user(x); perform public.start_conversation(pid);
  perform t.as_admin(); update public.conversations set families_at = now() where path_id = pid;   -- the families question, answered by both
  return pid;
end $$;
grant execute on all functions in schema t to public;

begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  E uuid := gen_random_uuid(); F uuid := gen_random_uuid(); ADM uuid := gen_random_uuid();
  pid uuid; pid2 uuid; other uuid; r jsonb; base jsonb;
begin
  perform t.ok((select count(*) from public.schema_steps where step = 33) = 1, 'step 33 is recorded once');
  insert into auth.users (id, email) values (A, 'sk-rsaa-0001@id.test'), (B, 'sk-rsbb-0002@id.test'), (C, 'sk-rscc-0003@id.test'),
    (D, 'sk-rsdd-0004@id.test'), (E, 'sk-rsee-0005@id.test'), (F, 'sk-rsff-0006@id.test'), (ADM, 'sk-rsad-0007@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values
    (A, 'seeker', 'Rishta Amber', 'man', true), (B, 'seeker', 'Rishta Basil', 'woman', true),
    (C, 'seeker', 'Rishta Cedar', 'man', true), (D, 'seeker', 'Rishta Dahlia', 'woman', true),
    (E, 'seeker', 'Rishta Elm', 'man', true), (F, 'seeker', 'Rishta Fern', 'woman', true),
    (ADM, 'seeker', 'Rishta Admin', 'woman', false);
  perform public.make_admin('SK-RSAD-0007');
  perform t.as_user(ADM); base := public.admin_rishta();

  -- ── before the families: nothing to answer ──
  pid := t.ready_pair(A, B);
  -- an open introduction of A's elsewhere, and an interest in B, to see them come to rest after a marriage
  perform t.as_admin();
  insert into public.paths (a_id, b_id) values (A, D) returning id into other;
  insert into public.interests (from_id, to_id) values (C, B);
  perform t.as_user(A); perform public.start_conversation(pid);
  perform t.ok(public.rishta_outcome(pid)->>'state' = 'none', 'no outcome before the families question');
  perform t.err(format('select public.tell_rishta(%L, %L)', pid, 'married'), 'take it to your families', 'cannot answer before the families');
  perform t.as_admin(); update public.conversations set families_at = now() where path_id = pid;

  -- ── not asked by itself for the first days, but may answer at any time ──
  perform t.as_user(A); r := public.rishta_outcome(pid);
  perform t.ok(r->>'state' = 'open' and not (r->>'due')::boolean and r->>'mine' is null, 'open, not asked yet in the first days');
  perform t.as_user(C);
  perform t.err(format('select public.rishta_outcome(%L)', pid), 'not yours', 'a stranger cannot read it');
  perform t.err(format('select public.tell_rishta(%L, %L)', pid, 'ended'), 'not yours', 'a stranger cannot answer');
  perform t.as_user(A);
  perform t.err(format('select public.tell_rishta(%L, %L)', pid, 'divorced'), 'answers listed', 'only the answers listed');
  perform t.err(format('select public.tell_rishta(%L, %L, %L)', pid, 'ended', 'money'), 'reasons listed', 'only the reasons listed');

  -- ── after a few days the app asks; "still talking" asks again later ──
  perform t.as_admin(); update public.conversations set families_at = now() - interval '8 days' where path_id = pid;
  perform t.as_user(A);
  perform t.ok((public.rishta_outcome(pid)->>'due')::boolean, 'asked after seven days');
  r := public.tell_rishta(pid, 'waiting');
  perform t.ok(r->>'mine' = 'waiting' and not (r->>'due')::boolean and r->>'state' = 'open', 'still talking: not asked again at once');
  perform t.as_admin(); update public.rishta_answers set answered_at = now() - interval '8 days' where path_id = pid and user_id = A;
  perform t.as_user(A);
  perform t.ok((public.rishta_outcome(pid)->>'due')::boolean, 'asked again some days later');
  perform t.as_admin(); update public.rishta_settings set ask_again_days = 30;
  perform t.as_user(A);
  perform t.ok(not (public.rishta_outcome(pid)->>'due')::boolean, 'the days can be changed by the owner');
  perform t.as_admin(); update public.rishta_settings set ask_again_days = 7;

  -- ── married needs both ──
  perform t.as_user(A); r := public.tell_rishta(pid, 'married');
  perform t.ok(r->>'state' = 'open' and r->>'mine' = 'married', 'one "married" alone changes nothing yet');
  perform t.ok((select role from public.profiles where id = A) = 'seeker', 'still a seeker until both say it');
  perform t.as_user(B); r := public.rishta_outcome(pid);
  perform t.ok((r->>'peer_married')::boolean and (r->>'due')::boolean, 'the other is asked to confirm, right away');
  perform t.as_user(B); r := public.tell_rishta(pid, 'married');
  perform t.ok(r->>'state' = 'married' and r->>'at' is not null, 'both said it: married');
  perform t.as_admin();
  perform t.ok((select bool_and(role = 'learner' and learn_path = 'married' and not visible) from public.profiles where id in (A, B)),
    'both are now learners on the married path, out of Explore');
  perform t.ok((select ended_at is not null and ended_by is null and end_reason = 'married' and outcome = 'married'
                  from public.conversations where path_id = pid), 'the conversation ended, nobody named as the one who ended it');
  perform t.ok((select status from public.paths where id = pid) = 'closed', 'the path came to rest');
  perform t.ok((select status from public.paths where id = other) = 'closed', 'their other introductions came to rest');
  perform t.ok((select withdrawn from public.interests where from_id = C and to_id = B), 'interest in them was withdrawn');
  perform t.as_user(A);
  perform t.ok(public.tell_rishta(pid, 'married')->>'state' = 'married', 'a second tap is harmless');
  perform t.err(format('select public.tell_rishta(%L, %L)', pid, 'ended'), 'already ended', 'a married outcome does not change');
  perform t.ok(not exists (select 1 from public.my_notices() n where n.kind = 'ended'), 'no "ended" notice for a marriage');

  -- ── it did not work out: one is enough, the reason stays private ──
  pid2 := t.families_pair(E, F);
  perform t.as_user(F); r := public.tell_rishta(pid2, 'ended', 'families');
  perform t.ok(r->>'state' = 'ended' and r->>'mine' = 'ended', 'one person ends it');
  perform t.as_admin();
  perform t.ok((select ended_by = F and end_reason = 'rishta' and outcome = 'ended' from public.conversations where path_id = pid2), 'ended by the one who told');
  perform t.ok((select status from public.paths where id = pid2) = 'closed', 'the pair never meets again');
  perform t.ok((select bool_and(role = 'seeker') from public.profiles where id in (E, F)), 'both stay in the matrimonial service');
  perform t.as_user(E);
  perform t.ok(public.rishta_outcome(pid2)->>'state' = 'ended', 'the other sees that it ended');
  perform t.ok(not (public.rishta_outcome(pid2)::text ilike '%families%' and public.rishta_outcome(pid2)::text ilike '%reason%'),
    'the other never reads the reason');
  perform t.err(format('select public.tell_rishta(%L, %L)', pid2, 'married'), 'already ended', 'cannot say married after it ended');
  perform t.as_admin();
  perform t.ok(public._busy_path(F) is null and public._busy_path(E) is null, 'Explore is no longer paused for either of them');
  perform t.as_user(F);
  perform t.ok(public.tell_rishta(pid2, 'ended')->>'state' = 'ended', 'a second tap is harmless');

  -- ── the totals, for admins only ──
  perform t.as_user(E);
  perform t.err('select public.admin_rishta()', 'Only an admin', 'not for a seeker');
  perform t.as_user(ADM); r := public.admin_rishta();
  perform t.ok((r->>'married')::int - (base->>'married')::int = 1 and (r->>'ended')::int - (base->>'ended')::int = 1, 'one married, one ended');
  perform t.ok((r#>>'{reasons,families}')::int - (base#>>'{reasons,families}')::int = 1, 'one reason: the families');
  perform t.ok(not (r::text ilike '%Rishta%'), 'no names in the totals');

  -- ── the tables are reached only through the functions ──
  perform t.as_user(A);
  perform t.err('select * from public.rishta_answers', 'permission denied', 'nobody reads the answers directly');
  perform t.err('update public.rishta_settings set ask_after_days = 0', 'permission denied', 'nobody changes the days from the app');
end $$;
rollback;
select 'all step 33 checks passed' as result;
