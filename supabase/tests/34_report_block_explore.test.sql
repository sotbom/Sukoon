-- Checks for step 34 (20261227040000_step_34_report_block_explore.sql), on a database freshly built by harness.sh.
-- It runs the 05 checks first (they bring the helpers), then the migration twice (safe twice).
\ir 05_family_notices.test.sql
\ir ../migrations/20261227040000_step_34_report_block_explore.sql
\ir ../migrations/20261227040000_step_34_report_block_explore.sql
update public.pilot_settings set invite_only = false;
update public.chat_settings set sealed_only = false;

begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  F uuid := gen_random_uuid(); G uuid := gen_random_uuid(); H uuid := gen_random_uuid(); W uuid := gen_random_uuid(); ADM uuid := gen_random_uuid();
  rid uuid; r jsonb; pid uuid; n int;
begin
  update public.profiles set visible = false;      -- only the people made here
  update public.light_settings set gate = true;
  perform t.ok((select count(*) from public.schema_steps where step = 34) = 1, 'step 34 is recorded once');
  insert into auth.users (id, email) values (A, 'sk-rbea-0001@id.test'), (B, 'sk-rbeb-0002@id.test'), (C, 'sk-rbec-0003@id.test'), (D, 'sk-rbed-0004@id.test'),
    (F, 'sk-rbef-0005@id.test'), (G, 'sk-rbeg-0006@id.test'), (H, 'sk-rbeh-0007@id.test'), (W, 'sk-rbew-0008@id.test'), (ADM, 'sk-rbem-0009@id.test');
  insert into public.profiles (id, role, handle, gender) values
    (A, 'seeker', 'Card Amna', 'woman'), (B, 'seeker', 'Card Bilal', 'man'), (C, 'seeker', 'Card Kamran', 'man'), (D, 'seeker', 'Card Danish', 'man'),
    (F, 'seeker', 'Card Fahad', 'man'), (G, 'seeker', 'Card Ghazi', 'man'), (H, 'seeker', 'Card Hamza', 'man'), (W, 'wali', null, null), (ADM, 'seeker', 'Card Admin', 'woman');
  perform public.make_admin('SK-RBEM-0009');
  insert into public.consents (user_id, version) select x, public._terms_version() from unnest(array[A, B, C, D, F, G, H]) x;
  update public.profiles set lights = 7 where id in (A, B, C, D, F, G, H);
  update public.profiles set visible = true, card = '{"region":"Lahore","narratives":[{"label":"In my words","text":"Send me money"}]}' where id in (A, B, C, D, F, G, H);

  -- ── reporting a card ──
  perform t.as_user(A);
  perform t.ok((select count(*) from public.explore_list()) = 6, 'A sees the six men');
  perform t.err(format('select public.report_card(%L, %L)', B, 'rude'), 'one of the reasons', 'a reason from the list is needed');
  perform t.err(format('select public.report_card(%L, null)', B), 'one of the reasons', 'no reason is refused');
  perform t.err(format('select public.report_card(%L, %L)', A, 'other'), 'not available', 'nobody reports themselves');
  perform t.err(format('select public.report_card(%L, %L)', W, 'other'), 'not available', 'a wali has no card');
  perform t.err(format('select public.report_card(%L, %L, %L)', B, 'other', repeat('x', 1001)), 'under 1000', 'a long note is refused');
  rid := public.report_card(B, 'not_genuine', 'He asks for money');
  perform t.err(format('select public.report_card(%L, %L)', B, 'other'), 'already reported', 'one open report about the same card');
  perform t.err('select evidence from public.reports', 'permission denied', 'nobody reads reports from the app');
  perform t.ok((select count(*) from public.explore_list()) = 6, 'reporting alone does not block');
  perform t.as_user(B);
  perform t.err(format('select public.report_card(%L, %L)', C, 'other'), 'not available', 'a card I cannot see cannot be reported');
  perform t.as_admin(); perform set_config('request.jwt.claim.sub', '', true); set local role anon;
  perform t.err(format('select public.report_card(%L, %L)', B, 'other'), 'permission denied', 'not without an account');
  perform t.err(format('select public.block_profile(%L)', B), 'permission denied', 'no blocking without an account');
  -- the copy stays as it was
  perform t.as_admin(); update public.profiles set card = '{"region":"Karachi"}' where id = B;
  perform t.as_user(ADM); r := public.admin_report_evidence(rid);
  perform t.ok(r->>'subject' = 'card' and (r->>'evidence')::jsonb->>'handle' = 'Card Bilal' and r->>'evidence' like '%Send me money%', 'the admin reads the card as it was');
  perform t.as_user(A); perform t.err(format('select public.admin_report_evidence(%L)', rid), 'Only an admin', 'a seeker cannot read the copy');
  perform t.as_admin(); perform t.ok(exists (select 1 from public.admin_log l where l.admin_id = ADM and l.target_id = B and l.note = 'the reported card'), 'the reading is logged');
  update public.reports set resolved_at = now() where id = rid;
  -- the daily limit counts cards too
  perform t.as_user(A);
  perform public.report_card(B, 'other'); perform public.report_card(C, 'other'); perform public.report_card(D, 'other'); perform public.report_card(F, 'other');
  perform t.err(format('select public.report_card(%L, %L)', G, 'other'), 'several reports', 'five reports a day');

  -- ── blocking with interest one way, and stars both ways ──
  perform t.as_user(C); perform public.express_interest(A); perform public.star_person(A, true);
  perform t.as_user(A); perform public.star_person(C, true);
  perform t.ok(public.block_profile(C), 'A blocks C'); perform t.ok(public.block_profile(C), 'blocking twice is quiet');
  perform t.ok(not exists (select 1 from public.explore_list() e where e.id = C), 'C is gone for A');
  perform t.ok(not exists (select 1 from public.discover() e where e.id = C), 'also in the oldest list');
  perform t.ok(not exists (select 1 from public.my_notices() m where m.kind = 'interest'), 'no notice of his interest is left');
  perform t.err(format('select public.express_interest(%L)', C), 'not available', 'A cannot send interest to C');
  perform t.as_user(C);
  perform t.ok(not exists (select 1 from public.explore_list() e where e.id = A), 'A is gone for C');
  perform t.err(format('select public.express_interest(%L)', A), 'That person is not available.', 'C cannot send interest again, and is not told why');
  perform t.ok(not exists (select 1 from public.my_notices()), 'C is told nothing');
  perform t.as_admin();
  perform t.ok(not exists (select 1 from public.interests i where i.from_id = C and i.to_id = A and not i.withdrawn), 'his interest is taken back');
  perform t.ok(not exists (select 1 from public.stars s where (s.user_id, s.target_id) in ((A, C), (C, A))), 'the stars are gone');

  -- ── a waiting pair (mutual, lights not finished) never opens a path after a block ──
  update public.profiles set lights = 3 where id = D;
  perform t.as_user(A); perform public.express_interest(D);
  perform t.as_user(D); perform t.ok((public.express_interest(A)->>'waiting')::boolean, 'A and D wait for the lessons');
  perform public.block_profile(A);
  perform t.as_admin(); update public.profiles set lights = 7 where id = D; perform public._open_waiting(D);
  perform t.ok(not exists (select 1 from public.paths p where least(p.a_id, p.b_id) = least(A, D) and greatest(p.a_id, p.b_id) = greatest(A, D)), 'no path opens for a blocked pair');

  -- ── with a path, blocking closes it ──
  perform t.as_user(A); perform public.express_interest(F);
  perform t.as_user(F); pid := (public.express_interest(A)->>'path_id')::uuid;
  perform t.as_user(A); perform public.block_profile(F);
  perform t.as_admin();
  perform t.ok((select p.status = 'closed' and p.closed_by = A from public.paths p where p.id = pid), 'an open path closes');
  perform t.ok((select count(*) from public.blocks b where b.blocker_id = A and b.blocked_id = F) = 1, 'the block is kept once');

  -- ── only someone I could see can be blocked ──
  perform t.as_user(B); perform t.err(format('select public.block_profile(%L)', C), 'not available', 'a stranger I cannot see is refused');
  perform t.err(format('select public.block_profile(%L)', B), 'not available', 'nobody blocks themselves');
  perform t.as_user(A);
  perform t.err(format('select public._blocked_pair(%L, %L)', A, C), 'permission denied', 'nobody can ask whether there is a block');
  perform t.ok((select count(*) from public.explore_list()) = 3, 'the other three are still listed');
end $$;
rollback;
select 'all step 34 checks passed' as result;
