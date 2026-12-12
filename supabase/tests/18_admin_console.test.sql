-- Checks for 18_admin_console.sql, run against the local stand-in database (see harness.sh).
-- It runs the 17 checks first (and those before), then runs script 18 again (safe twice).
\ir 17_private_chat.test.sql
\ir ../18_admin_console.sql
update public.pilot_settings set invite_only = false;
update public.chat_settings set sealed_only = false;

begin;
do $$
declare
  ADM uuid := gen_random_uuid(); A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); W uuid := gen_random_uuid();
  pid uuid; r jsonb; wk jsonb; before jsonb;
begin
  insert into auth.users (id, email) values (ADM, 'sk-cadm-0001@id.test'), (A, 'sk-caaa-0002@id.test'), (B, 'sk-cbbb-0003@id.test'), (W, 'sk-cwal-0004@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values
    (ADM,'seeker','Console Admin','woman',false), (A,'seeker','Console Anna','woman',true), (B,'seeker','Console Bilal','man',true), (W,'wali',null,null,false);
  perform public.make_admin('SK-CADM-0001');

  perform t.as_user(A);
  perform t.err('select public.admin_stats()', 'Only an admin', 'a normal person cannot read the statistics');
  perform t.err('select public.admin_list()', 'Only an admin', 'a normal person cannot list the admins');

  perform t.as_user(ADM);
  before := public.admin_stats(12);
  perform t.ok(jsonb_array_length(before->'weeks') = 12, 'twelve weeks, one entry each');
  perform t.ok(jsonb_array_length(public.admin_stats(1)->'weeks') = 4 and jsonb_array_length(public.admin_stats(500)->'weeks') = 52, 'between 4 and 52 weeks');
  wk := before->'weeks'->11;
  perform t.ok((wk->>'seekers')::int >= 3 and (wk->>'walis')::int >= 1, 'this week counts the new seekers and walis');
  perform t.ok((wk->>'week')::date = date_trunc('week', now() at time zone 'Asia/Karachi')::date, 'the last week is this week, in Pakistan time');

  pid := t.ready_pair(A, B);
  perform t.as_user(A); perform public.start_conversation(pid);
  perform public.report_person(pid, 'disrespect', 'rude');
  perform t.as_user(ADM);
  r := public.admin_stats(12);
  perform t.ok((r->'weeks'->11->>'mutual')::int = (before->'weeks'->11->>'mutual')::int + 1, 'a mutual introduction is counted');
  perform t.ok((r->'weeks'->11->>'conversations')::int = (before->'weeks'->11->>'conversations')::int + 1, 'an opened conversation is counted');
  perform t.ok((r->'weeks'->11->>'reports')::int = (before->'weeks'->11->>'reports')::int + 1, 'a report is counted');
  perform t.ok(r->'open_oldest' <> 'null'::jsonb, 'the oldest open report is known');
  perform t.ok(r::text not like '%Console Anna%' and r::text not like '%rude%', 'the statistics name nobody and quote nothing');

  r := public.admin_list();
  perform t.ok(exists (select 1 from jsonb_array_elements(r) x where x->>'id' = ADM::text and x->>'sign_in' = 'SK-CADM-0001' and x ? 'added_at'), 'the admin list gives sign-in ID and since when');
  perform t.ok(not exists (select 1 from jsonb_array_elements(r) x where x->>'id' = A::text), 'only admins are listed');

  perform t.as_admin();
  perform t.ok(exists (select 1 from public.schema_steps where step = 20), 'step 20 is recorded');
end $$;
rollback;
select 'all 18_admin_console checks passed' as result;
