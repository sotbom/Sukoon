-- Checks for 08_interest_and_parting.sql, run against the local stand-in database (see harness.sh).
-- It runs the 07 checks first (which run the 06 and 05 checks), for the shared helpers. The 05 checks run
-- script 05 again, which puts back the older my_notices(), so script 08 is run again here (safe twice).
\ir 07_push.test.sql
\ir ../08_interest_and_parting.sql
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  E uuid := gen_random_uuid(); F uuid := gen_random_uuid();
  pid uuid; pid2 uuid; j jsonb; n int;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,D,E,F]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Quiet River','woman',true), (B,'seeker','Steady Cedar','man',true),
    (C,'seeker','Hidden Oak','man',true), (D,'seeker','Calm Lake','woman',true),
    (E,'seeker','Bright Fig','woman',true), (F,'seeker','Warm Stone','man',true);
  -- 61 earlier men, so that C (who joined last) would be beyond the limit of 60 without the glow
  insert into auth.users (id, email) select g, g::text from (select gen_random_uuid() as g from generate_series(1, 61)) x;
  insert into public.profiles (id, role, handle, gender, visible, created_at)
    select u.id, 'seeker', 'Early ' || row_number() over (), 'man', true, now() - interval '1 day' from auth.users u
     where not exists (select 1 from public.profiles p where p.id = u.id);
  update public.profiles set created_at = now() + interval '1 hour' where id = C;

  -- ── the glow ──
  perform t.as_user(C); perform public.express_interest(A);
  perform t.as_user(A);
  perform t.ok((select count(*) from public.explore_people()) = 60, 'Explore still shows at most 60');
  perform t.ok((select admires from public.explore_people() where id = C), 'A sees that C is interested in her, even beyond the first 60');
  perform t.ok((select id from public.explore_people() limit 1) = C, 'the person who is interested comes first');
  perform t.ok((select count(*) from public.explore_people() where admires) = 1, 'nobody else glows');
  perform t.ok(not exists (select 1 from public.discover() where id = C), 'the older discover() was the one that hid C');
  perform t.as_user(C);
  perform t.ok(not (select admires from public.explore_people() where id = A), 'C does not glow for himself: A has not answered');
  perform t.ok((select interested from public.explore_people() where id = A), 'C sees his own interest as sent');
  perform t.as_user(C); perform public.withdraw_interest(A);
  perform t.as_user(A);
  perform t.ok(not exists (select 1 from public.explore_people() where id = C and admires), 'a withdrawn interest stops glowing (and C is back in line after the first 60)');
  perform t.as_user(C); perform public.express_interest(A);
  perform t.as_user(A); perform public.express_interest(C);
  perform t.ok(not exists (select 1 from public.explore_people() where id = C), 'answering with interest makes it mutual, and it leaves Explore');
  update public.profiles set visible = false where id = A;
  perform t.as_user(A);
  perform t.ok((select count(*) from public.explore_people()) = 0, 'invisible: nobody is shown, as before');
  perform t.as_user(null);
  perform t.err('select * from public.explore_people()', 'Sign in first', 'signed out: refused');

  -- ── parting words ──
  pid := t.ready_pair(D, B);
  perform t.as_user(D); perform public.start_conversation(pid);
  perform t.as_user(F);
  perform t.err(format('select public.end_conversation_kindly(%L, %L, true)', pid, 'not mine'), 'not yours', 'a stranger cannot end it');
  perform t.err(format('select public.parting(%L)', pid), 'not yours', 'a stranger cannot read the reason');
  perform t.as_user(D);
  perform t.err(format('select public.end_conversation_kindly(%L, %L, true)', pid, repeat('x', 401)), 'under 400', 'a reason is kept short');
  perform public.end_conversation_kindly(pid, '  Our families live too far apart.  ', true);
  execute 'reset role';
  perform t.ok((select ended_by = D and end_reason = 'closed' from public.conversations where path_id = pid), 'it ends as before');
  perform t.ok((select status from public.paths where id = pid) = 'closed', 'and the path closes');
  perform t.as_user(B);
  perform t.err('select * from public.parting_words', 'permission denied', 'reasons cannot be read directly by a person');
  j := public.parting(pid);
  perform t.ok(j->>'reason' = 'Our families live too far apart.' and not (j->>'mine')::boolean, 'B reads the reason D chose to share, trimmed');
  perform t.ok(exists (select 1 from public.my_notices() where kind = 'ended' and peer = D), 'B is told that D ended the conversation');
  perform t.as_user(D);
  perform t.ok((public.parting(pid)->>'mine')::boolean, 'D sees her own words as hers');
  perform t.ok(not exists (select 1 from public.my_notices() where kind = 'ended'), 'D is not told about her own ending');
  perform public.end_conversation_kindly(pid, 'a second thought', true);
  perform t.ok(public.parting(pid)->>'reason' = 'Our families live too far apart.', 'ending twice does not change the words');

  -- a reason kept private
  pid2 := t.ready_pair(E, F);
  perform t.as_user(E); perform public.start_conversation(pid2);
  perform public.end_conversation_kindly(pid2, 'I am not ready yet.', false);
  perform t.as_user(F);
  j := public.parting(pid2);
  perform t.ok(j->>'reason' is null and not (j->>'shared')::boolean, 'F is not shown a reason E kept private');
  perform t.as_user(E);
  perform t.ok(public.parting(pid2)->>'reason' = 'I am not ready yet.', 'E can still see what she wrote');

  -- no reason at all, and a block
  execute 'reset role';
  delete from public.paths where id in (pid, pid2);
  -- from step 16 (14_pilot.sql) appearing in Explore needs the promises: everyone here has accepted them
  if to_regclass('public.consents') is not null then
    execute 'insert into public.consents (user_id, version) select id, 1 from public.profiles on conflict do nothing';
  end if;
  update public.profiles set visible = true where id in (B, D, E, F);   -- a conversation takes both out of Explore
  pid := t.ready_pair(E, B);
  perform t.as_user(E); perform public.start_conversation(pid);
  perform public.end_conversation_kindly(pid, '   ', true);
  execute 'reset role';
  perform t.ok(not exists (select 1 from public.parting_words where path_id = pid), 'no reason: nothing is kept');
  perform t.as_user(B);
  perform t.ok(public.parting(pid)->>'reason' is null, 'and nothing is shown');
  execute 'reset role'; delete from public.paths where id = pid;
  update public.profiles set visible = true where id in (D, F);
  pid := t.ready_pair(D, F);
  perform t.as_user(D); perform public.start_conversation(pid);
  perform public.block_person(pid);
  perform public.end_conversation_kindly(pid, 'after a block', true);
  execute 'reset role';
  perform t.ok(not exists (select 1 from public.parting_words where path_id = pid), 'a block never carries a reason');
  perform t.as_user(F);
  perform t.ok(exists (select 1 from public.my_notices() where kind = 'ended' and peer = D), 'after a block F is told only that it ended');
  perform t.ok((public.conversation_state(pid)->>'end_reason') is null, 'and is never told it was a block');
end $$;
rollback;
