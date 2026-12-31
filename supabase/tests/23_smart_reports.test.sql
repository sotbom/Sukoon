-- Checks for 23_smart_reports.sql, run against the local stand-in database (see harness.sh).
-- It runs the 22 checks first (and those before), then runs script 23 twice (safe twice).
\ir 22_standing.test.sql
\ir ../23_smart_reports.sql
\ir ../23_smart_reports.sql
update public.pilot_settings set invite_only = false;
update public.chat_settings set sealed_only = true;

begin;
do $$
declare
  O uuid := gen_random_uuid(); V uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); E uuid := gen_random_uuid();
  pid uuid; p3 uuid; rid uuid; rph uuid; ran uuid; wid uuid; wid2 uuid; nid uuid; aid uuid; aid2 uuid; prop uuid;
  m1 bigint; m2 bigint; r jsonb; ev jsonb;
  FK  text := 'uEKDQA04eds129fWI5th-yixLR45HqnAtnJg6xixrxo';
  TXT text := 'Salaam! Kaise hain? ✓ ہاں';
  FR  text := 'cd50db5931299677bdf0cf3b2ba0c7f371a9ebc1581e638c8e30892a1b1bc97e';
  BODY0 text := 's1.0a1b2c3d.' || repeat('x', 60);
  JPG_A text := 'data:image/jpeg;base64,' || repeat('QUFB', 40);
  JPG_B text := 'data:image/jpeg;base64,' || repeat('QkJC', 40);
begin
  insert into auth.users (id, email) values (O, 'sk-sown-0001@id.test'), (V, 'sk-svie-0002@id.test'), (D, 'sk-sdep-0003@id.test'),
    (A, 'sk-saaa-0004@id.test'), (B, 'sk-sbbb-0005@id.test'), (C, 'sk-sccc-0006@id.test'), (E, 'sk-seee-0007@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values
    (O,'seeker','Sm Owner','woman',false), (V,'seeker','Sm View','man',false), (D,'seeker','Sm Dep','man',false),
    (A,'seeker','Sm Amna','woman',true), (B,'seeker','Sm Bilal','man',true), (C,'seeker','Sm Chand','woman',true), (E,'seeker','Sm Ehsan','man',true);
  perform public.make_admin('SK-SOWN-0001');
  perform t.as_user(O);
  perform public.admin_add_admin_as('SK-SVIE-0002', 'viewer');
  perform public.admin_add_admin_as('SK-SDEP-0003', 'dependent');

  -- ── an answer of the seven lights ──
  perform t.as_user(C); perform public.express_interest(E);
  perform t.as_user(E); p3 := (public.express_interest(C)->>'path_id')::uuid;
  perform t.as_user(C); perform public.seal_light(p3, 'niyyah', 'To build a calm home.');
  perform t.as_user(E); perform public.seal_light(p3, 'niyyah', 'Send me your number and we can talk there.');
  perform t.as_user(E); perform public.seal_light(p3, 'aaina', 'What is your salary?');
  perform t.as_user(C);
  perform t.err(format('select public.report_answer(%L, ''aaina'', ''beyond_question'')', p3), 'can read', 'an answer I cannot read yet cannot be reported');
  perform t.err(format('select public.report_answer(%L, ''niyyah'', ''pressure'')', p3), 'reasons listed', 'only the answer reasons are accepted');
  perform t.err(format('select public.report_photo(%L, ''indecent'')', p3), 'shown to you', 'a picture that is not shown cannot be reported');
  ran := public.report_answer(p3, 'niyyah', 'beyond_question', 'Asked for my number');
  perform t.ok(ran is not null, 'an answer I can read is reported');
  perform t.err(format('select public.report_answer(%L, ''niyyah'', ''off_question'')', p3), 'already reported', 'the same answer is not reported twice while open');
  perform t.as_user(A);
  perform t.err(format('select public.report_answer(%L, ''niyyah'', ''off_question'')', p3), 'not yours', 'nobody reports an answer of a path that is not theirs');
  perform t.as_admin();
  perform t.ok((select evidence from public.reports where id = ran) = 'Send me your number and we can talk there.', 'the answer is copied into the report');
  perform t.ok((select subject || '/' || light from public.reports where id = ran) = 'answer/niyyah', 'the report says which light');
  perform t.ok((select status from public.paths where id = p3) = 'open', 'reporting alone does not end the path');
  perform t.as_user(C);
  perform public.seal_light(p3, 'aaina', 'I would rather not say yet.');
  perform public.report_answer(p3, 'aaina', 'off_question', null, true);
  perform t.as_admin();
  perform t.ok((select status from public.paths where id = p3) = 'closed', 'the reporter may end the path at the same time');

  -- ── a picture ──
  pid := t.ready_pair(A, B);
  perform t.as_user(A); perform public.set_my_photo(JPG_A); perform public.reveal_photo(pid, true);
  perform t.as_user(B); perform public.set_my_photo(JPG_B);
  perform t.as_user(A);
  perform t.err(format('select public.report_photo(%L, ''indecent'')', pid), 'shown to you', 'a face not yet revealed cannot be reported');
  perform t.as_user(B); perform public.reveal_photo(pid, true);
  perform t.as_user(A);
  perform t.err(format('select public.report_photo(%L, ''off_question'')', pid), 'reasons listed', 'only the picture reasons are accepted');
  rph := public.report_photo(pid, 'not_them', 'This is a film star');
  perform t.ok(not (public.photo_state(pid)->>'revealed')::boolean, 'both faces are hidden at once');
  perform t.as_admin();
  perform t.ok((select evidence from public.reports where id = rph) = JPG_B, 'the picture is copied into the report');
  perform t.ok(not exists (select 1 from public.warnings where user_id = B), 'the owner of the picture is not told of the report');

  perform t.as_user(V);
  r := public.admin_reports(true);
  perform t.ok((select x->>'subject' from jsonb_array_elements(r) x where x->>'id' = rph::text) = 'photo', 'the case says it is about a picture');
  perform t.ok((select (x->>'evidence')::boolean from jsonb_array_elements(r) x where x->>'id' = rph::text), 'the case says a copy is kept');
  perform t.ok(position(JPG_B in r::text) = 0, 'the case list does not carry the picture itself');
  perform t.err(format('select public.admin_report_evidence(%L)', rph), 'viewer', 'a viewer cannot see the picture');
  perform t.as_user(D);
  ev := public.admin_report_evidence(rph);
  perform t.ok(ev->>'evidence' = JPG_B and (ev->>'still_theirs')::boolean, 'a moderator sees the picture, and that it is still on the account');
  perform t.as_admin();
  perform t.ok(exists (select 1 from public.admin_log where admin_id = D and action = 'read_messages' and note like '%picture'), 'looking at it is logged');
  perform t.as_user(D);
  perform t.err(format('select public.admin_remove_photo(%L)', rph), 'approval', 'a dependent moderator cannot remove a picture directly');
  perform t.err(format('select public.admin_remove_photo(%L)', ran), 'not about a picture', 'only a picture report removes a picture');
  prop := public.admin_propose('remove_photo', null, jsonb_build_object('report', rph), 'Not her own face');
  perform t.as_user(O);
  r := public.admin_decide(prop, true, null);
  perform t.ok(r->>'outcome' = 'picture removed', 'an owner approves the removal');
  perform t.as_admin();
  perform t.ok(not exists (select 1 from public.photos where user_id = B), 'the picture is gone');
  perform t.ok(not exists (select 1 from public.photo_reveals where user_id = B), 'and every agreement to show it');
  perform t.ok((select count(*) from public.warnings where user_id = B and kind = 'note' and message like 'Your photos were removed%') = 1, 'the owner is told, in a note');
  perform t.ok((select (public._history(B)->>'warnings')::int) = 0, 'a note is not a warning');
  perform t.ok((select proposed_by from public.admin_log where action = 'remove_photo' and target_id = B) = D, 'the log keeps who proposed it');
  perform t.as_user(O);
  perform t.err(format('select public.admin_remove_photo(%L)', rph), 'no picture now', 'a picture already gone cannot be removed again');

  -- ── your side of a warning ──
  perform t.as_user(A); perform public.start_conversation(pid);
  perform t.as_user(B);
  m1 := (public.send_sealed(pid, BODY0, FR, null, null)->>'id')::bigint;     -- Bilal wrote TXT
  perform t.as_user(A);
  m2 := (public.send_sealed(pid, BODY0, FR, null, null)->>'id')::bigint;
  perform public.report_person(pid, 'disrespect', 'Rude');
  perform t.as_admin();
  select id into rid from public.reports where reporter_id = A and subject = 'conversation' order by created_at desc limit 1;
  perform t.as_user(O);
  wid := public.admin_warn(B, 'Please speak with respect.', rid);
  wid2 := public.admin_warn(B, 'A second warning.', rid);
  perform t.as_user(B);
  r := public.my_warnings();
  perform t.ok((select x->>'kind' from jsonb_array_elements(r) x where x->>'id' = wid::text) = 'warning', 'my warnings say which are warnings');
  perform t.ok((select x->'appeal' from jsonb_array_elements(r) x where x->>'id' = wid::text) = 'null'::jsonb, 'no side given yet');
  perform t.as_admin();
  select id into nid from public.warnings where user_id = B and kind = 'note' limit 1;
  perform t.as_user(B);
  perform t.err(format('select public.send_appeal(%L, ''That was not me at all.'')', nid), 'not yours', 'a note cannot be replied to');
  perform t.err(format('select public.send_appeal(%L, ''no'')', wid), '3 to 2000', 'a side needs some words');
  perform t.err(format('select public.send_appeal(%L, %L, %L)', wid, 'She misread me.',
    jsonb_build_array(jsonb_build_object('path', pid, 'id', m1, 'text', 'Salaam! (changed)', 'fk', FK))), 'does not match', 'a changed message cannot be tagged');
  perform t.err(format('select public.send_appeal(%L, %L, %L)', wid, 'She misread me.',
    jsonb_build_array(jsonb_build_object('path', p3, 'id', 1, 'text', 'x'))), 'not from one of your', 'a message of someone else''s conversation cannot be tagged');
  perform t.err(format('select public.send_appeal(%L, %L, %L)', wid, 'She misread me.',
    (select jsonb_agg(jsonb_build_object('path', pid, 'id', g, 'text', 'x')) from generate_series(1, 31) g)), 'at most 30', 'at most 30 messages');
  perform t.as_admin();
  perform t.ok(not exists (select 1 from public.appeals where user_id = B), 'a refused reply leaves nothing behind');
  perform t.as_user(B);
  aid := public.send_appeal(wid, 'She misread my greeting. I was polite throughout.',
    jsonb_build_array(jsonb_build_object('path', pid, 'id', m1, 'text', TXT, 'fk', FK),
                      jsonb_build_object('path', pid, 'id', 987654321, 'text', 'An older message, erased on the server', 'at', '2026-11-01T10:00:00Z', 'mine', false)));
  perform t.ok(aid is not null, 'a side with two tagged messages');
  perform t.err(format('select public.send_appeal(%L, ''Once more, please.'')', wid), 'already given', 'one side per warning');
  r := public.my_warnings();
  perform t.ok((select x->>'appeal' from jsonb_array_elements(r) x where x->>'id' = wid::text) = 'sent', 'my warning says my side was sent');
  perform t.as_admin();
  perform t.ok((select proven from public.appeal_messages where appeal_id = aid and message_id = m1), 'a message still on the server is proven');
  perform t.ok((select author_id = A and not proven from public.appeal_messages where appeal_id = aid and message_id is null), 'an erased one is kept, unchecked, as the other person''s');

  perform t.as_user(V);
  r := public.admin_appeals(true);
  perform t.ok((select (x->>'tagged')::int from jsonb_array_elements(r) x where x->>'id' = aid::text) = 2, 'admins see the side, with two tagged messages');
  perform t.ok((select x->'warning'->>'message' from jsonb_array_elements(r) x where x->>'id' = aid::text) = 'Please speak with respect.', 'next to the warning it answers');
  perform t.ok((public.admin_overview()->>'open_appeals')::int = 1, 'the overview counts one side waiting');
  perform t.err(format('select public.admin_appeal_messages(%L)', aid), 'viewer', 'a viewer cannot read the tagged messages');
  perform t.err(format('select public.admin_answer_appeal(%L, ''kept'')', aid), 'viewer', 'a viewer cannot answer');
  perform t.as_user(D);
  perform t.err(format('select public.admin_answer_appeal(%L, ''kept'')', aid), 'approval', 'a dependent moderator cannot answer directly');
  perform t.as_user(O);
  ev := public.admin_appeal_messages(aid);
  perform t.ok(jsonb_array_length(ev->'messages') = 2, 'an owner reads the tagged messages');
  perform t.ok((select count(*) from jsonb_array_elements(ev->'messages') m where (m->>'proven')::boolean and m->>'text' = TXT) = 1, 'the proven one, as written');
  perform t.err(format('select public.admin_answer_appeal(%L, ''lifted'')', aid), 'Only a suspension', 'a warning cannot be lifted');
  perform t.err(format('select public.admin_answer_appeal(%L, ''forgotten'')', aid), 'Choose', 'an unknown answer is refused');
  perform public.admin_answer_appeal(aid, 'withdrawn', 'Thank you for explaining.');
  perform t.err(format('select public.admin_answer_appeal(%L, ''kept'')', aid), 'already been answered', 'a side is answered once');
  perform t.as_admin();
  perform t.ok((select withdrawn_at is not null from public.warnings where id = wid), 'the warning is withdrawn');
  perform t.ok((select (public._history(B)->>'warnings')::int) = 1, 'a withdrawn warning no longer counts');
  perform t.ok(exists (select 1 from public.warnings where user_id = B and kind = 'note' and message like 'We read your side of the warning of%withdrawn%Thank you for explaining.'), 'the person reads the answer');
  perform t.as_user(B);
  perform t.ok((select x->>'appeal' from jsonb_array_elements(public.my_warnings()) x where x->>'id' = wid::text) = 'answered', 'my warning says my side was answered');
  perform t.err(format('select public.send_appeal(%L, ''About the withdrawn one.'')', wid), 'withdrawn', 'a withdrawn warning takes no second side');

  -- ── your side of a suspension ──
  perform t.err('select public.send_appeal(null, ''I am not even suspended.'')', 'not suspended', 'no side of a suspension that is not there');
  perform t.as_user(O);
  perform public.admin_suspend(B, 'Rude again', 3);
  perform t.as_user(B);
  aid2 := public.send_appeal(null, 'I was not rude. Please read the messages.', '[]');
  perform t.err('select public.send_appeal(null, ''Again, please.'')', 'already given', 'one side per suspension');
  perform t.ok(public.my_standing()->>'appeal' = 'sent', 'my standing says my side was sent');
  perform t.as_user(V);
  perform t.ok((select (x->'suspension'->>'lasts')::boolean from jsonb_array_elements(public.admin_appeals(true)) x where x->>'id' = aid2::text), 'admins see that the suspension still lasts');
  perform t.as_user(O);
  perform t.err(format('select public.admin_answer_appeal(%L, ''withdrawn'')', aid2), 'Only a warning', 'a suspension is not withdrawn, it is lifted');
  perform t.as_user(D);
  prop := public.admin_propose('answer_appeal', null, jsonb_build_object('appeal', aid2, 'outcome', 'lifted', 'note', 'Reviewed the messages.'), 'The messages were fine');
  perform t.as_user(O);
  r := public.admin_decide(prop, true, null);
  perform t.ok(r->>'outcome' = 'suspension lifted', 'an owner approves lifting it');
  perform t.as_user(B);
  perform t.ok(not (public.my_standing()->>'suspended')::boolean, 'the suspension is lifted');
  perform t.as_admin();
  perform t.ok(exists (select 1 from public.warnings where user_id = B and kind = 'note' and message like 'We read your side of your suspension. The suspension is lifted%'), 'the person reads that it is lifted');
  perform t.ok((select outcome from public.appeals where id = aid2) = 'lifted', 'the side is answered: lifted');

  -- ── erased 90 days after ──
  update public.appeals set answered_at = now() - interval '91 days' where id = aid;
  perform t.as_user(O);
  perform public.admin_resolve_report(rph, 'Picture removed');
  perform t.as_admin();
  update public.reports set resolved_at = now() - interval '91 days' where id = rph;
  perform public.purge_due();
  perform t.ok((select body is null and erased_at is not null from public.appeals where id = aid), 'a side answered 90 days ago is erased');
  perform t.ok(not exists (select 1 from public.appeal_messages where appeal_id = aid), 'with its tagged messages');
  perform t.ok((select body is not null from public.appeals where id = aid2), 'a recent side stays');
  perform t.ok((select evidence is null and evidence_erased_at is not null from public.reports where id = rph), 'a copied picture is erased 90 days after the case closed');
  perform t.ok((select evidence is not null from public.reports where id = ran), 'an open case keeps its copy');

  perform t.ok(exists (select 1 from public.schema_steps where step = 25), 'step 25 is recorded');
end $$;
rollback;
select 'all 23_smart_reports checks passed' as result;
