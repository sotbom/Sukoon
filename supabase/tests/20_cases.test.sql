-- Checks for 20_cases.sql, run against the local stand-in database (see harness.sh).
-- It runs the 19 checks first (and those before), then runs script 20 again (safe twice).
\ir 19_admin_roles.test.sql
\ir ../20_cases.sql
update public.pilot_settings set invite_only = false;
update public.chat_settings set sealed_only = false;

begin;
do $$
declare
  O uuid := gen_random_uuid(); M uuid := gen_random_uuid(); D uuid := gen_random_uuid(); V uuid := gen_random_uuid();
  X uuid := gen_random_uuid(); Y uuid := gen_random_uuid(); Z uuid := gen_random_uuid();
  pid uuid; rid uuid; prop uuid; wid uuid; r jsonb; c jsonb; n int;
begin
  insert into auth.users (id, email) values (O, 'sk-cown-0001@id.test'), (M, 'sk-cmod-0002@id.test'), (D, 'sk-cdep-0003@id.test'),
    (V, 'sk-cvie-0004@id.test'), (X, 'sk-cxxx-0005@id.test'), (Y, 'sk-cyyy-0006@id.test'), (Z, 'sk-czzz-0007@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values
    (O,'seeker','Case Owner','woman',false), (M,'seeker','Case Mod','man',false), (D,'seeker','Case Dep','man',false),
    (V,'seeker','Case View','woman',false), (X,'seeker','Case Xena','woman',true), (Y,'seeker','Case Yusuf','man',true),
    (Z,'seeker','Case Zara','woman',true);
  perform public.make_admin('SK-COWN-0001');
  perform t.as_user(O);
  perform public.admin_add_admin_as('SK-CMOD-0002', 'moderator');
  perform public.admin_add_admin_as('SK-CDEP-0003', 'dependent');
  perform public.admin_add_admin_as('SK-CVIE-0004', 'viewer');

  -- a case: Xena reports Yusuf
  pid := t.ready_pair(X, Y);
  perform t.as_user(X); perform public.report_person(pid, 'disrespect', 'rude words');
  perform t.as_admin(); select id into rid from public.reports where reporter_id = X;

  -- ── the case shows both people, with their history ──
  perform t.as_user(V);
  c := (select e from jsonb_array_elements(public.admin_reports(true)) e where e->>'id' = rid::text);
  perform t.ok(c->'reporter'->>'sign_in' = 'SK-CXXX-0005' and c->'reported'->>'sign_in' = 'SK-CYYY-0006', 'a case shows the ID of the reporter and of the reported person');
  perform t.ok((c->'reported_history'->>'reports_against')::int = 1 and (c->'reporter_history'->>'reports_made')::int = 1 and (c->'reported_history'->>'warnings')::int = 0,
               'and the history of both');

  -- ── warnings ──
  perform t.err(format('select public.admin_warn(%L, ''Please be kind'', %L)', Y, rid), 'viewer', 'a viewer cannot warn');
  perform t.as_user(D);
  perform t.err(format('select public.admin_warn(%L, ''Please be kind'', %L)', Y, rid), 'needs approval', 'a dependent moderator cannot warn directly');
  perform t.as_user(M);
  perform t.err(format('select public.admin_warn(%L, ''ok'', %L)', Y, rid), '3 to 1000', 'a warning needs words');
  perform t.err(format('select public.admin_warn(%L, ''Please be kind'', %L)', Z, rid), 'not part of that case', 'only the two people of a case can be warned in its name');
  perform t.err(format('select public.admin_warn(%L, ''Please be kind'')', M), 'yourself', 'nobody warns themselves');
  perform t.err(format('select public.admin_warn(%L, ''Please be kind'')', O), 'admin cannot be warned', 'an admin cannot be warned');
  perform t.as_admin(); delete from public.push_tokens where user_id = Y;
  insert into public.push_tokens (token, user_id) values ('tok-yusuf-0123456789abcdef', Y);
  perform t.as_user(M);
  wid := public.admin_warn(Y, 'Please speak with respect. Another report will mean a suspension.', rid);
  perform t.ok(wid is not null, 'an independent moderator warns the reported person');
  perform t.ok(public.admin_warn(X, 'Please report only what happened.', rid) is not null, 'and can warn the reporter too');
  perform t.as_admin();
  perform t.ok(exists (select 1 from public.push_outbox o where o.user_id = Y and o.kind = 'warning'), 'the warned person gets a notification');
  perform t.ok(public.push_text('warning')->>'body' = 'You have a message from Sukoon', 'which names nobody');
  perform t.ok(exists (select 1 from public.admin_log l where l.action = 'warn' and l.target_id = Y and l.admin_id = M), 'the warning is in the log');

  perform t.as_user(Y);
  r := public.my_warnings();
  perform t.ok(jsonb_array_length(r) = 1 and r->0->>'message' like 'Please speak%' and r->0->>'seen_at' is null, 'the person reads their warning');
  perform t.ok(not (r->0 ? 'admin_id') and not (r->0 ? 'report_id') and not (r->0 ? 'by'), 'without who wrote it or which report');
  perform t.ok(public.seen_warning(wid), 'and marks it seen');
  perform t.ok(public.my_warnings()->0->>'seen_at' is not null, 'it stays seen');
  perform t.as_user(X);
  perform t.ok(not public.seen_warning(wid), 'nobody else can mark it');
  perform t.ok(jsonb_array_length(public.my_warnings()) = 1, 'and each person sees only their own');
  perform t.as_user(null);
  perform t.err('select public.my_warnings()', 'Sign in', 'nobody signed out reads warnings');

  perform t.as_user(V);
  c := (select e from jsonb_array_elements(public.admin_reports(true)) e where e->>'id' = rid::text);
  perform t.ok(jsonb_array_length(c->'warned') = 2 and (c->'reported_history'->>'warnings')::int = 1, 'the case shows the warnings given');
  r := public.admin_person('SK-CYYY-0006');
  perform t.ok((r->>'warnings')::int = 1 and jsonb_array_length(r->'warning_list') = 1 and r->'warning_list'->0->>'by' = 'SK-CMOD-0002', 'People shows the warnings too');

  -- ── a suspension for some days ──
  perform t.as_user(M);
  perform t.err(format('select public.admin_suspend(%L, ''rude again'', 0)', Y), '1 to 365', 'days must be 1 to 365');
  perform t.err(format('select public.admin_suspend(%L, ''rude again'', 400)', Y), '1 to 365', 'not more than a year');
  perform t.ok(public.admin_suspend(Y, 'rude again', 3), 'suspend for 3 days');
  perform t.as_admin();
  perform t.ok(public._banned(Y), 'they are suspended');
  perform t.ok((select banned_until from public.profiles where id = Y) between now() + interval '71 hours' and now() + interval '73 hours', 'until 3 days from now');
  perform t.ok((select banned_until from auth.users where id = Y) = (select banned_until from public.profiles where id = Y), 'sign-in opens again on the same day');
  perform t.ok((select note from public.admin_log where action = 'ban' and target_id = Y order by id desc limit 1) = 'rude again (for 3 days)', 'the log says for how long');
  perform t.as_user(V);
  r := (select e from jsonb_array_elements(public.admin_banned()) e where e->>'id' = Y::text);
  perform t.ok(r->>'banned_until' is not null and r->>'purge_at' is null, 'a suspension for some days is never deleted after 30 days');
  perform t.ok(public.admin_reports(true)->0->'reported'->>'banned_until' is not null, 'the case shows until when');

  -- the days are over: the person counts as free at once, and purge_due tidies up
  perform t.as_admin();
  update public.profiles set banned_at = now() - interval '40 days', banned_until = now() - interval '1 minute' where id = Y;
  update auth.users set banned_until = now() - interval '1 minute' where id = Y;
  perform t.ok(not public._banned(Y), 'when the days are over, they are no longer suspended');
  perform t.as_user(Y);
  perform t.as_admin(); n := public._terms_version(); perform t.as_user(Y);
  perform public.accept_terms(n);
  update public.profiles set visible = true where id = Y;
  perform t.ok((select visible from public.profiles where id = Y), 'and can come back to Explore themselves');
  perform t.as_user(O);
  perform public.purge_due();
  perform t.as_admin();
  perform t.ok(exists (select 1 from public.profiles where id = Y and banned_at is null and banned_until is null), 'purge_due ends the old suspension and does not delete them');
  perform t.ok((select banned_until from auth.users where id = Y) is null, 'sign-in is clear');
  perform t.ok(exists (select 1 from public.admin_log where action = 'suspension_ended' and target_id = Y), 'the log says the suspension ended');
  perform t.ok((select (public._history(Y)->>'suspensions')::int) = 1, 'and the history still counts it');

  -- a suspension until lifted is still the old kind, and suspending again clears an old end date
  perform t.as_user(M);
  perform t.ok(public.admin_suspend(Z, 'threats', null), 'suspend until lifted');
  perform t.as_admin();
  perform t.ok((select banned_until from public.profiles where id = Z) is null and (select banned_until from auth.users where id = Z) > now() + interval '50 years', 'with no end date');
  perform t.as_user(V);
  perform t.ok((select e->>'purge_at' from jsonb_array_elements(public.admin_banned()) e where e->>'id' = Z::text) is not null, 'which is deleted after 30 days unless lifted');
  perform t.as_user(M);
  perform public.admin_unban(Z);
  perform public.admin_suspend(Z, 'threats again', 7);
  perform public.admin_unban(Z);
  perform t.as_admin();
  perform t.ok((select banned_until from public.profiles where id = Z) is null and not public._banned(Z), 'lifting clears the end date');
  perform t.as_user(M);
  perform public.admin_ban(Z, 'the old call');
  perform t.as_admin();
  perform t.ok((select banned_until from public.profiles where id = Z) is null, 'the 0.9 call still suspends until lifted');
  perform t.as_user(M); perform public.admin_unban(Z);

  -- ── a dependent moderator proposes a warning and a suspension ──
  perform t.as_user(D);
  perform t.err(format('select public.admin_propose(''warn'', %L, ''{"message": "x"}'', ''rude words'')', X), '3 to 1000', 'a proposed warning needs words');
  perform t.err(format('select public.admin_propose(''suspend'', %L, ''{"days": 999}'', ''rude words'')', X), '1 to 365', 'a proposed suspension needs sensible days');
  prop := public.admin_propose('warn', X, jsonb_build_object('message', 'Be kind in your notes.', 'report', rid), 'second time');
  perform t.as_user(O);
  r := public.admin_decide(prop, true, null);
  perform t.ok(r->>'outcome' = 'warned', 'an owner approves the warning');
  perform t.as_admin();
  perform t.ok((select count(*) from public.warnings where user_id = X) = 2, 'and it is given');
  perform t.ok(exists (select 1 from public.admin_log l where l.action = 'warn' and l.target_id = X and l.proposed_by = D), 'the log names who proposed it');
  perform t.as_user(D);
  prop := public.admin_propose('suspend', X, '{"days": 7}', 'third time');
  perform t.as_user(M);
  r := public.admin_decide(prop, true, null);
  perform t.ok(r->>'outcome' = 'suspended for 7 days', 'an independent moderator approves 7 days');
  perform t.as_admin();
  perform t.ok(public._banned(X) and (select banned_until from public.profiles where id = X) > now() + interval '6 days', 'and it is done');

  perform t.as_user(V);
  r := public.admin_overview();
  perform t.ok((r->>'banned')::int >= 1, 'the count shows suspensions running now');

  perform t.as_admin();
  perform t.ok(exists (select 1 from public.schema_steps where step = 22), 'step 22 is recorded');
end $$;
rollback;
select 'all 20_cases checks passed' as result;
