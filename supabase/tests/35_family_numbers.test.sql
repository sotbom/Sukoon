-- Checks for step 35 (20261227060000_step_35_family_numbers.sql), on a database freshly built by harness.sh.
-- It runs the 05 checks first (they bring the helpers), then the migration twice (safe twice).
\ir 05_family_notices.test.sql
\ir ../migrations/20261227060000_step_35_family_numbers.sql
\ir ../migrations/20261227060000_step_35_family_numbers.sql

begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid(); X uuid := gen_random_uuid();
  bxa text := 's1.0a1b2c3d.' || repeat('A', 60); bxb text := 's1.0a1b2c3d.' || repeat('B', 60); bxa2 text := 's1.0a1b2c3d.' || repeat('C', 60);
  pid uuid; pid2 uuid; r jsonb;
begin
  perform t.ok((select count(*) from public.schema_steps where step = 35) = 1, 'step 35 is recorded once');
  insert into auth.users (id, email) select u, u::text from unnest(array[A, B, C, D, X]) u;
  insert into public.profiles (id, role, handle, gender, visible) values
    (A, 'seeker', 'Number Amber', 'man', true), (B, 'seeker', 'Number Basil', 'woman', true), (C, 'seeker', 'Number Cedar', 'man', true),
    (D, 'seeker', 'Number Dahlia', 'woman', true), (X, 'seeker', 'Number Xenia', 'woman', true);
  pid := t.ready_pair(A, B);
  perform t.as_user(A);
  perform t.ok(public.family_number(pid)->>'state' = 'none', 'nothing before a conversation');
  perform t.err(format('select public.give_family_number(%L, %L)', pid, bxa), 'after you both choose', 'refused before a conversation');
  perform public.start_conversation(pid);
  perform t.err(format('select public.give_family_number(%L, %L)', pid, bxa), 'after you both choose', 'refused before both chose their families');
  perform t.ok(public.family_number(pid)->>'state' = 'none', 'nothing before both chose their families');
  perform t.as_admin(); update public.conversations set families_at = now() where path_id = pid;

  -- ── one gives ──
  perform t.as_user(A);
  perform t.err(format('select public.give_family_number(%L, %L)', pid, '03001234567'), 'locked on your phone', 'a readable number is refused');
  perform t.err(format('select public.give_family_number(%L, %L)', pid, 's1.0a1b2c3d.' || repeat('A', 1600)), 'locked on your phone', 'a box that is too long is refused');
  r := public.give_family_number(pid, bxa);
  perform t.ok(r->>'mine' = bxa and not (r->>'peer_given')::boolean and r->>'theirs' is null, 'A gave a number and waits');
  perform t.as_user(B); r := public.family_number(pid);
  perform t.ok((r->>'peer_given')::boolean and r->>'theirs' is null and r->>'mine' is null, 'B learns that A gave one, not what it is');
  perform t.err('select box from public.family_numbers', 'permission denied', 'nobody reads the table');
  perform t.as_user(A); r := public.give_family_number(pid, null);
  perform t.ok(r->>'mine' is null, 'A can take it back while waiting');
  perform t.as_user(B); perform t.ok(not (public.family_number(pid)->>'peer_given')::boolean, 'and B sees that it is gone');

  -- ── both give: they open together ──
  perform t.as_user(A); perform public.give_family_number(pid, bxa);
  perform t.as_user(B); r := public.give_family_number(pid, bxb);
  perform t.ok(r->>'mine' = bxb and r->>'theirs' = bxa, 'B gives one, and A''s opens');
  perform t.as_user(A); perform t.ok(public.family_number(pid)->>'theirs' = bxb, 'and B''s opens for A');
  perform t.err(format('select public.give_family_number(%L, null)', pid), 'cannot be taken back', 'no taking back once both are open');
  perform public.give_family_number(pid, bxa2);
  perform t.as_user(B); perform t.ok(public.family_number(pid)->>'theirs' = bxa2, 'a wrong number can be corrected');

  -- ── nobody else ──
  perform t.as_user(X);
  perform t.err(format('select public.family_number(%L)', pid), 'not yours', 'an outsider cannot ask');
  perform t.err(format('select public.give_family_number(%L, %L)', pid, bxa), 'not yours', 'an outsider cannot write');
  perform t.as_user(null);
  perform t.err(format('select public.family_number(%L)', pid), 'Sign in first', 'not without signing in');
  perform t.err(format('select public._family_number(%L, %L)', pid, A), 'permission denied', 'the helper is closed');

  -- ── the end erases both ──
  perform t.as_user(A); perform public.end_conversation(pid);
  perform t.as_admin(); perform t.ok(not exists (select 1 from public.family_numbers n where n.path_id = pid), 'both are deleted when the conversation ends');
  perform t.as_user(B);
  perform t.ok(public.family_number(pid) = '{"state": "none"}', 'nothing is shown after the end');
  perform t.err(format('select public.give_family_number(%L, %L)', pid, bxb), 'already ended', 'nothing can be added after the end');

  -- ── a block erases them too ──
  pid2 := t.ready_pair(C, D);
  perform t.as_user(C); perform public.start_conversation(pid2);
  perform t.as_admin(); update public.conversations set families_at = now() where path_id = pid2;
  perform t.as_user(C); perform public.give_family_number(pid2, bxa);
  perform t.as_user(D); perform public.give_family_number(pid2, bxb); perform public.block_person(pid2);
  perform t.as_admin(); perform t.ok(not exists (select 1 from public.family_numbers n where n.path_id = pid2), 'a block deletes both numbers');
end $$;
rollback;
select 'all step 35 checks passed' as result;
