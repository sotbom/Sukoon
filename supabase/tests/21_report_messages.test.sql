-- Checks for 21_report_messages.sql, run against the local stand-in database (see harness.sh).
-- It runs the 20 checks first (and those before), then runs script 21 again (safe twice).
\ir 20_cases.test.sql
\ir ../21_report_messages.sql
update public.pilot_settings set invite_only = false;
update public.chat_settings set sealed_only = true;

begin;
do $$
declare
  O uuid := gen_random_uuid(); V uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); E uuid := gen_random_uuid();
  pid uuid; pid2 uuid; rid uuid; rid2 uuid; m1 bigint; m2 bigint; m3 bigint; mx bigint; r jsonb; F2 text; F3 text;
  -- A stamp and its fingerprint made by the app's own code (www/js/e2e.js frankOf), so the phone and the
  -- database are checked to agree on the same bytes, Urdu and symbols included.
  FK  text := 'uEKDQA04eds129fWI5th-yixLR45HqnAtnJg6xixrxo';
  TXT text := 'Salaam! Kaise hain? ✓ ہاں';
  FR  text := 'cd50db5931299677bdf0cf3b2ba0c7f371a9ebc1581e638c8e30892a1b1bc97e';
  FK2 text := 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  BODY0 text := 's1.0a1b2c3d.' || repeat('x', 60);
begin
  insert into auth.users (id, email) values (O, 'sk-eown-0001@id.test'), (V, 'sk-evie-0002@id.test'), (D, 'sk-edep-0003@id.test'),
    (A, 'sk-eaaa-0004@id.test'), (B, 'sk-ebbb-0005@id.test'), (C, 'sk-eccc-0006@id.test'), (E, 'sk-eeee-0007@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values
    (O,'seeker','Ev Owner','woman',false), (V,'seeker','Ev View','man',false), (D,'seeker','Ev Dep','man',false),
    (A,'seeker','Ev Amna','woman',true), (B,'seeker','Ev Bilal','man',true), (C,'seeker','Ev Chand','woman',true), (E,'seeker','Ev Ehsan','man',true);
  perform public.make_admin('SK-EOWN-0001');
  perform t.as_user(O);
  perform public.admin_add_admin_as('SK-EVIE-0002', 'viewer');
  perform public.admin_add_admin_as('SK-EDEP-0003', 'dependent');

  perform t.as_admin();
  perform t.ok(public._frank(FK, TXT) = FR, 'the database makes the same fingerprint as the app');
  F2 := public._frank(FK2, 'Send me your number now.'); F3 := public._frank(FK2, 'Please stop.');

  pid := t.ready_pair(A, B);
  pid2 := t.ready_pair(C, E);
  perform t.as_user(A); perform public.start_conversation(pid);
  perform t.as_user(C); perform public.start_conversation(pid2);
  perform t.as_user(B);
  m1 := (public.send_sealed(pid, BODY0, FR, null, null)->>'id')::bigint;                         -- Bilal wrote TXT
  perform t.as_user(B);
  m2 := (public.send_sealed(pid, BODY0, F2, null, null)->>'id')::bigint;
  perform t.as_user(A);
  m3 := (public.send_sealed(pid, BODY0, F3, null, null)->>'id')::bigint;
  perform t.as_user(E);
  mx := (public.send_sealed(pid2, BODY0, FR, null, null)->>'id')::bigint;

  -- ── the reporter shares messages ──
  perform t.as_user(A);
  perform t.err(format('select public.report_with_messages(%L, ''disrespect'', null, %L)', pid,
    jsonb_build_array(jsonb_build_object('id', m1, 'text', 'Salaam! (changed)', 'fk', FK))), 'does not match', 'a changed message is refused');
  perform t.err(format('select public.report_with_messages(%L, ''disrespect'', null, %L)', pid,
    jsonb_build_array(jsonb_build_object('id', m1, 'text', TXT))), 'could not be proven', 'a message without its stamp is refused');
  perform t.err(format('select public.report_with_messages(%L, ''disrespect'', null, %L)', pid,
    jsonb_build_array(jsonb_build_object('id', mx, 'text', TXT, 'fk', FK))), 'not part of this conversation', 'a message of another conversation is refused');
  perform t.err(format('select public.report_with_messages(%L, ''disrespect'', null, %L)', pid2, '[]'), 'not yours', 'nobody reports a conversation that is not theirs');
  perform t.err(format('select public.report_with_messages(%L, ''disrespect'', null, %L)', pid, '{}'), 'Choose the messages', 'messages must be a list');
  perform t.err(format('select public.report_with_messages(%L, ''disrespect'', null, %L)', pid,
    (select jsonb_agg(jsonb_build_object('id', g)) from generate_series(1, 101) g)), 'at most 100', 'at most 100 messages');
  perform t.as_admin();
  perform t.ok(not exists (select 1 from public.reports where reporter_id = A), 'a refused report leaves nothing behind');

  perform t.as_user(A);
  rid := public.report_with_messages(pid, 'pressure', 'He asked for my number',
    jsonb_build_array(jsonb_build_object('id', m1, 'text', TXT, 'fk', FK),
                      jsonb_build_object('id', m2, 'text', 'Send me your number now.', 'fk', FK2),
                      jsonb_build_object('id', m3, 'text', 'Please stop.', 'fk', FK2)));
  perform t.ok(rid is not null, 'a report with three proven messages');
  perform t.as_admin();
  perform t.ok((select shared_count from public.reports where id = rid) = 3, 'three are kept with the report');
  perform t.ok(not exists (select 1 from public.push_outbox o where o.user_id = B and o.kind <> 'message'), 'the reported person is not told');

  -- ── admins read them ──
  perform t.as_user(V);
  r := public.admin_reports(true);
  perform t.ok((select (x->>'shared')::int from jsonb_array_elements(r) x where x->>'id' = rid::text) = 3, 'the case says 3 messages were shared');
  perform t.err(format('select public.admin_report_messages(%L)', rid), 'viewer', 'a viewer cannot read shared messages');
  perform t.as_user(D);
  r := public.admin_report_messages(rid);
  perform t.ok(jsonb_array_length(r->'messages') = 3, 'a dependent moderator can read them, to propose');
  perform t.as_user(O);
  r := public.admin_report_messages(rid);
  perform t.ok(r->'messages'->0->>'text' = TXT and r->'messages'->0->>'side' = 'reported' and r->'messages'->0->>'author' = 'SK-EBBB-0005', 'an owner reads them, with who wrote each');
  perform t.ok(r->'messages'->2->>'side' = 'reporter', 'the reporter''s own messages are marked');
  perform t.as_admin();
  perform t.ok((select count(*) from public.admin_log where action = 'read_messages' and target_id = B) = 2, 'every reading is in the log');

  -- ── a message deleted for everyone cannot be shared ──
  perform t.as_user(B); perform public.delete_message(m2);
  perform t.as_user(A);
  perform t.err(format('select public.report_with_messages(%L, ''other'', null, %L)', pid,
    jsonb_build_array(jsonb_build_object('id', m2, 'text', 'Send me your number now.', 'fk', FK2))), 'deleted', 'a deleted message cannot be shared');
  perform t.as_admin();
  perform t.ok((select count(*) from public.report_messages where report_id = rid) = 3, 'but a copy already shared stays with the case');

  -- ── erased 90 days after the case is closed ──
  perform t.as_user(O);
  perform public.admin_resolve_report(rid, 'Warned him');
  perform public.purge_due();
  perform t.as_admin();
  perform t.ok((select count(*) from public.report_messages where report_id = rid) = 3, 'kept while the 90 days run');
  update public.reports set resolved_at = now() - interval '91 days' where id = rid;
  perform t.as_user(O);
  perform public.purge_due();
  perform t.as_admin();
  perform t.ok((select count(*) from public.report_messages where report_id = rid) = 0 and (select shared_erased_at from public.reports where id = rid) is not null,
               'erased 90 days after the case was closed');
  perform t.as_user(O);
  r := public.admin_report_messages(rid);
  perform t.ok(jsonb_array_length(r->'messages') = 0 and r->>'erased_at' is not null, 'the case says they were erased');

  perform t.as_admin();
  perform t.ok(exists (select 1 from public.schema_steps where step = 23), 'step 23 is recorded');
end $$;
rollback;
select 'all 21_report_messages checks passed' as result;
