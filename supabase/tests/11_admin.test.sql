-- Checks for 11_admin.sql, run against the local stand-in database (see harness.sh).
-- It runs the 10 checks first (and those before), for the shared helpers, then runs script 11 again (safe twice).
\ir 10_push_count.test.sql
\ir ../11_admin.sql
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); W uuid := gen_random_uuid();
  pid uuid; rid uuid; j jsonb;
begin
  insert into auth.users (id, email) values
    (A, 'sk-adm1-0001@id.test'), (B, 'sk-bbbb-0002@id.test'), (C, 'sk-cccc-0003@id.test'), (W, 'sk-wali-0004@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Kind Admin','woman',false), (B,'seeker','Rude Stone','man',true), (C,'seeker','Calm Rain','woman',true), (W,'wali',null,null,false);
  insert into public.interests (from_id, to_id) values (B, C), (C, B);
  insert into public.paths (a_id, b_id) values (B, C) returning id into pid;
  insert into public.conversations (path_id, started_by) values (pid, B);
  insert into public.reports (reporter_id, reported_id, path_id, category, note) values (C, B, pid, 'disrespect', 'He was rude.') returning id into rid;
  insert into public.no_wali_declarations (user_id, category, reason) values (C, 'unsafe', 'My family is not safe to involve.');

  -- nobody but an admin
  execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); execute 'set local role anon';
  perform t.err('select public.am_i_admin()', 'permission denied', 'a visitor cannot even ask');
  perform t.as_user(B);
  perform t.ok(public.am_i_admin() = false, 'a normal person is not an admin');
  perform t.err('select public.admin_reports()', 'Only an admin', 'a normal person cannot read reports');
  perform t.err('select public.admin_no_wali()', 'Only an admin', 'a normal person cannot read no-wali reasons');
  perform t.err(format('select public.admin_ban(%L, %L)', C, 'just because'), 'Only an admin', 'a normal person cannot suspend anyone');
  perform t.err(format('select public.admin_unban(%L)', B), 'Only an admin', 'a normal person cannot lift a suspension');
  perform t.err('select public.make_admin(''SK-BBBB-0002'')', 'permission denied', 'nobody can make themselves admin from the app');
  perform t.err('insert into public.admins (user_id) values (auth.uid())', 'permission denied', 'the admins table cannot be written from the app');
  perform t.err('select * from public.admin_log', 'permission denied', 'the admin log cannot be read directly');
  perform t.err('update public.profiles set banned_at = null where id = auth.uid()', 'permission denied', 'a person cannot lift their own suspension');
  perform t.as_user(W);
  perform t.err('select public.admin_overview()', 'Only an admin', 'a wali is not an admin either');

  -- the owner makes an admin in the SQL Editor
  perform t.as_admin();
  perform t.ok(public.make_admin('sk-adm1-0001') like 'SK-ADM1-0001 is an admin%', 'make_admin by sign-in ID, any letter case');
  perform t.ok(public.make_admin('SK-ADM1-0001') is not null, 'making the same admin twice is harmless');
  perform t.err('select public.make_admin(''SK-NONE-0000'')', 'No account', 'an unknown ID is refused');

  perform t.as_user(A);
  perform t.ok(public.am_i_admin(), 'the admin is told so');
  j := public.admin_overview();
  perform t.ok((j->>'open_reports')::int >= 1 and (j->>'no_wali')::int >= 1, 'the overview counts open reports and no-wali reasons');
  j := (select x from jsonb_array_elements(public.admin_reports()) x where x->>'id' = rid::text);
  perform t.ok(j->'reported'->>'sign_in' = 'SK-BBBB-0002' and j->'reporter'->>'handle' = 'Calm Rain' and j->>'note' = 'He was rude.', 'a report shows who reported whom, by ID and chosen name, with the note');
  perform t.ok(not (public.admin_reports()::text ilike '%encrypted%') and not (public.admin_reports() ? 'card'), 'a report carries no card and no password data');
  j := (select x from jsonb_array_elements(public.admin_no_wali()) x where x->'person'->>'id' = C::text);
  perform t.ok(j->>'reason' = 'My family is not safe to involve.' and j->>'category' = 'unsafe', 'the admin reads the no-wali reason');
  perform t.ok(public.admin_person('sk-bbbb-0002')->>'reports_against' = '1', 'look a person up by sign-in ID');
  perform t.ok(public.admin_person('SK-NONE-0000') is null, 'an unknown ID finds nobody');

  -- suspending
  perform t.err(format('select public.admin_ban(%L, %L)', A, 'testing myself'), 'yourself', 'an admin cannot suspend themselves');
  perform t.err(format('select public.admin_ban(%L, %L)', B, 'x'), 'short reason', 'a reason is required');
  perform t.ok(public.admin_ban(B, 'Rude in the conversation'), 'the admin suspends a person');
  perform t.err(format('select public.admin_ban(%L, %L)', B, 'again please'), 'already suspended', 'twice is refused');
  perform t.as_admin();
  perform t.ok((select banned_at is not null and not visible from public.profiles where id = B), 'the person is suspended and out of Explore');
  perform t.ok((select banned_until > now() + interval '50 years' from auth.users where id = B), 'the person cannot sign in again');
  perform t.ok((select withdrawn from public.interests where from_id = B and to_id = C), 'their interest is withdrawn');
  perform t.ok((select status = 'closed' from public.paths where id = pid), 'their introduction comes to rest');
  perform t.ok((select ended_at is not null from public.conversations where path_id = pid), 'their conversation ends');
  perform t.ok(not (select withdrawn from public.interests where from_id = C and to_id = B), 'the other person''s own interest is not touched');

  -- the hour a sign-in may still last: the database refuses
  perform t.err(format('insert into public.messages (path_id, author_id, body) values (%L, %L, %L)', pid, B, 'hello'), 'suspended', 'a suspended person cannot send a message');
  perform t.err(format('update public.interests set withdrawn = false where from_id = %L', B), 'suspended', 'a suspended person cannot be interested again');
  perform t.err(format('update public.profiles set visible = true where id = %L', B), 'suspended', 'a suspended person cannot appear in Explore');

  perform t.as_user(A);
  perform t.ok(jsonb_array_length(public.admin_banned()) = 1 and public.admin_banned()->0->>'ban_reason' = 'Rude in the conversation', 'the suspended list shows the reason');

  -- dealing with a report
  perform t.ok(public.admin_resolve_report(rid, 'Suspended.'), 'the admin marks a report as dealt with');
  perform t.err(format('select public.admin_resolve_report(%L)', rid), 'not open', 'it cannot be dealt with twice');
  perform t.ok(not exists (select 1 from jsonb_array_elements(public.admin_reports()) x where x->>'id' = rid::text), 'it leaves the open list');
  perform t.ok(exists (select 1 from jsonb_array_elements(public.admin_reports(false)) x where x->>'id' = rid::text and x->>'resolution' = 'Suspended.'), 'it stays in the full list');

  -- lifting the suspension
  perform t.ok(public.admin_unban(B), 'the admin lifts the suspension');
  perform t.err(format('select public.admin_unban(%L)', B), 'not suspended', 'lifting twice is refused');
  perform t.as_admin();
  perform t.ok((select banned_at is null and ban_reason is null and not visible from public.profiles where id = B), 'the person is no longer suspended, and still out of Explore until they choose');
  perform t.ok((select banned_until is null from auth.users where id = B), 'the person can sign in again');
  perform t.ok((select status = 'closed' from public.paths where id = pid), 'the introduction that came to rest stays at rest');
  update public.profiles set visible = true where id = B;
  perform t.ok((select visible from public.profiles where id = B), 'they may appear in Explore again themselves');

  perform t.as_user(A);
  j := public.admin_actions();
  perform t.ok(j->0->>'action' = 'unban' and j->1->>'action' = 'resolve_report' and j->2->>'action' = 'ban' and j->2->>'admin' = 'SK-ADM1-0001', 'every action is in the log, newest first');

  -- admins are protected from each other; removing an admin
  perform t.as_admin(); perform public.make_admin('SK-CCCC-0003');
  perform t.as_user(A);
  perform t.err(format('select public.admin_ban(%L, %L)', C, 'another admin'), 'cannot be suspended', 'an admin cannot suspend another admin');
  perform t.as_admin(); perform public.remove_admin('SK-CCCC-0003');
  perform t.as_user(C);
  perform t.err('select public.admin_overview()', 'Only an admin', 'a removed admin loses the screen at once');

  perform set_config('request.jwt.claim.sub', '', true);
  perform t.err('select public.admin_overview()', 'Sign in first', 'admin functions need a sign-in');
end $$;
rollback;
select 'all 11_admin checks passed' as result;
