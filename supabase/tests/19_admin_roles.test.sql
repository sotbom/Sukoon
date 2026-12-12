-- Checks for 19_admin_roles.sql, run against the local stand-in database (see harness.sh).
-- It runs the 18 checks first (and those before), then runs script 19 again (safe twice).
\ir 18_admin_console.test.sql
\ir ../19_admin_roles.sql
update public.pilot_settings set invite_only = false;
update public.chat_settings set sealed_only = false;

begin;
do $$
declare
  O uuid := gen_random_uuid(); M uuid := gen_random_uuid(); D uuid := gen_random_uuid(); V uuid := gen_random_uuid();
  X uuid := gen_random_uuid(); Y uuid := gen_random_uuid(); pid uuid; rid uuid; prop uuid; r jsonb;
begin
  insert into auth.users (id, email) values (O, 'sk-rown-0001@id.test'), (M, 'sk-rmod-0002@id.test'), (D, 'sk-rdep-0003@id.test'),
    (V, 'sk-rvie-0004@id.test'), (X, 'sk-rxxx-0005@id.test'), (Y, 'sk-ryyy-0006@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values
    (O,'seeker','Role Owner','woman',false), (M,'seeker','Role Mod','man',false), (D,'seeker','Role Dep','man',false),
    (V,'seeker','Role View','woman',false), (X,'seeker','Role Xena','woman',true), (Y,'seeker','Role Yusuf','man',true);
  perform public.make_admin('SK-ROWN-0001');
  perform t.ok(public._admin_role(O) = 'owner', 'make_admin in the SQL Editor makes an owner');

  -- ── the owner adds admins with roles; others cannot ──
  perform t.as_user(O);
  perform t.ok(public.admin_me()->>'role' = 'owner', 'admin_me says my role');
  perform public.admin_add_admin('SK-RVIE-0004');
  perform t.as_admin(); perform t.ok(public._admin_role(V) = 'viewer', 'added in the app without a role: a viewer');
  perform t.as_user(O);
  perform public.admin_add_admin_as('SK-RMOD-0002', 'moderator');
  perform public.admin_add_admin_as('SK-RDEP-0003', 'dependent');
  perform t.err('select public.admin_add_admin_as(''SK-RXXX-0005'', ''king'')', 'Choose a role', 'an unknown role is refused');
  perform t.as_user(M);
  perform t.err('select public.admin_add_admin_as(''SK-RXXX-0005'', ''viewer'')', 'Only an owner', 'a moderator cannot add an admin');
  perform t.err(format('select public.admin_set_role(%L, ''owner'')', M), 'Only an owner', 'a moderator cannot raise their own role');
  perform t.as_user(V);
  perform t.err('select public.admin_add_admin(''SK-RXXX-0005'')', 'Only an owner', 'a viewer cannot add an admin (the 0.9.6 call too)');
  perform t.as_admin();
  perform t.ok(not public._is_admin(X), 'and nothing was added');

  -- ── a viewer looks, never acts ──
  perform t.as_user(V);
  perform t.ok(jsonb_typeof(public.admin_overview()) = 'object' and jsonb_typeof(public.admin_reports(true)) = 'array', 'a viewer can look');
  perform t.err(format('select public.admin_ban(%L, ''rude words'')', X), 'viewer', 'a viewer cannot suspend');
  perform t.as_admin(); perform t.ok(not public._banned(X), 'and nothing happened');
  perform t.as_user(V);
  perform t.err('select public.admin_create_invite(1, null)', 'viewer', 'a viewer cannot make an invitation code');
  perform t.err('select public.admin_set_invite_only(false)', 'viewer', 'a viewer cannot change the pilot');
  perform t.err(format('select public.admin_propose(''ban'', %L, ''{}'', ''rude words'')', X), 'Only a dependent', 'a viewer cannot propose');

  -- ── an independent moderator acts at once ──
  perform t.as_user(M);
  perform t.ok(public.admin_ban(X, 'rude words'), 'an independent moderator suspends');
  perform t.ok(public.admin_unban(X), 'and lifts it');
  perform t.ok(length(public.admin_create_invite(1, 'cousin')) = 8, 'and makes invitation codes');

  -- ── a dependent moderator proposes; someone else approves ──
  perform t.as_admin(); update public.profiles set visible = true where id = X;   -- lifting leaves them out of Explore
  pid := t.ready_pair(X, Y);
  perform t.as_user(X); perform public.report_person(pid, 'disrespect', 'rude');
  perform t.as_admin(); select id into rid from public.reports where reporter_id = X;
  perform t.as_user(D);
  perform t.err(format('select public.admin_ban(%L, ''rude words'')', Y), 'needs approval', 'a dependent moderator cannot suspend directly');
  perform t.as_admin(); perform t.ok(not public._banned(Y), 'and nothing happened');
  perform t.as_user(D);
  perform t.err(format('select public.admin_resolve_report(%L, ''done'')', rid), 'needs approval', 'nor close a case directly');
  perform t.err(format('select public.admin_propose(''ban'', %L, ''{}'', ''x'')', Y), 'short reason', 'a proposal needs a reason');
  perform t.err(format('select public.admin_propose(''ban'', %L, ''{}'', ''about myself'')', D), 'yourself', 'nobody proposes about themselves');
  prop := public.admin_propose('ban', Y, '{}', 'Rude to two people');
  perform t.err(format('select public.admin_propose(''ban'', %L, ''{}'', ''Rude again'')', Y), 'already waiting', 'the same proposal is not made twice');
  perform t.err(format('select public.admin_decide(%L, true)', prop), 'Only an owner or an independent', 'a dependent moderator cannot approve, even another''s');
  perform t.as_user(V);
  perform t.err(format('select public.admin_decide(%L, true)', prop), 'Only an owner or an independent', 'a viewer cannot approve');
  perform t.ok(jsonb_array_length(public.admin_proposals_list(true)) = 1, 'a viewer sees the waiting proposal');
  perform t.as_user(M);
  r := public.admin_decide(prop, true, 'Agreed');
  perform t.ok((r->>'approved')::boolean and r->>'outcome' = 'suspended', 'an independent moderator approves: it happens');
  perform t.as_admin();
  perform t.ok(public._banned(Y), 'the person is suspended');
  perform t.ok(exists (select 1 from public.admin_log l where l.action = 'ban' and l.target_id = Y and l.admin_id = M and l.proposed_by = D), 'the log says who approved and who proposed');
  perform t.ok(exists (select 1 from public.admin_log l where l.action = 'approve' and l.proposed_by = D), 'the approval itself is logged');
  perform t.as_user(M);
  perform t.err(format('select public.admin_decide(%L, false)', prop), 'already been decided', 'a proposal is decided once');

  perform t.as_user(D);
  prop := public.admin_propose('resolve_report', null, jsonb_build_object('report', rid, 'note', 'suspended'), 'Dealt with by the suspension');
  perform t.as_user(O);
  r := public.admin_decide(prop, false, 'Keep it open for now');
  perform t.ok(not (r->>'approved')::boolean, 'an owner can decline');
  perform t.as_admin(); perform t.ok((select resolved_at is null from public.reports where id = rid), 'a declined proposal changes nothing');
  perform t.as_user(D);
  prop := public.admin_propose('invite', null, '{"uses": 3, "note": "family"}', 'Three cousins');
  perform t.as_user(O);
  perform t.ok(public.admin_decide(prop, true)->>'outcome' like 'code %', 'an approved invitation makes a code');

  -- ── the owner manages roles; there is always an owner ──
  perform t.as_user(O);
  perform t.err(format('select public.admin_set_role(%L, ''viewer'')', O), 'at least one owner', 'the last owner cannot step down');
  perform t.err(format('select public.admin_remove(%L)', O), 'at least one owner', 'nor be removed');
  perform t.ok(public.admin_set_role(V, 'moderator'), 'the owner changes a role');
  perform t.as_admin(); perform t.ok(public._admin_role(V) = 'moderator', 'the new role holds');
  perform t.as_user(O);
  perform t.ok(public.admin_remove(V), 'the owner removes an admin');
  perform t.as_admin(); perform t.ok(not public._is_admin(V), 'removed');
  perform t.as_user(O);
  r := public.admin_list();
  perform t.ok(r->0->>'role' = 'owner' and exists (select 1 from jsonb_array_elements(r) e where e->>'role' = 'dependent'), 'the list gives each role, owners first');
  r := public.admin_actions();
  perform t.ok(exists (select 1 from jsonb_array_elements(r) e where e->>'action' = 'remove_admin') and exists (select 1 from jsonb_array_elements(r) e where e->>'proposed_by' = 'SK-RDEP-0003'), 'the log shows role changes and proposers');

  -- automatic deletions still work when no one is signed in
  perform t.as_user(null);
  perform t.ok(public.purge_due() >= 0, 'purge_due still runs by itself');

  perform t.as_admin();
  perform t.ok(exists (select 1 from public.schema_steps where step = 21), 'step 21 is recorded');
end $$;
rollback;
select 'all 19_admin_roles checks passed' as result;
