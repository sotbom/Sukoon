-- Checks for 16_admins_deletion_stars.sql, run against the local stand-in database (see harness.sh).
-- It runs the 15 checks first (and those before), for the shared helpers, then runs script 16 again (safe twice).
\ir 15_explore_rotation.test.sql
\ir ../16_admins_deletion_stars.sql
begin;
do $$
declare
  ADM uuid := gen_random_uuid(); A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid();
  D uuid := gen_random_uuid(); E uuid := gen_random_uuid(); W uuid := gen_random_uuid(); K uuid := gen_random_uuid();
  pid uuid; first3 uuid[]; n int;
begin
  update public.profiles set visible = false;   -- only the people made here
  insert into auth.users (id, email) values (ADM, 'sk-sadm-0001@id.test'), (A, 'sk-saaa-0002@id.test'), (B, 'sk-sbbb-0003@id.test'),
    (C, 'sk-sccc-0004@id.test'), (D, 'sk-sddd-0005@id.test'), (E, 'sk-seee-0006@id.test'), (W, 'sk-swal-0007@id.test'), (K, 'sk-swar-0008@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values
    (ADM,'seeker','Star Admin','woman',false), (A,'seeker','Star Anna','woman',true), (B,'seeker','Star Bilal','man',true),
    (C,'seeker','Star Kamran','man',true), (D,'seeker','Star Danish','man',true), (E,'seeker','Star Ehsan','man',true),
    (W,'wali',null,null,false), (K,'seeker','Star Ward','woman',false);
  insert into public.wali_links (seeker_id, code, status, wali_id, accepted_at) values (K, 'STARCODE1234', 'accepted', W, now());
  perform public.make_admin('SK-SADM-0001');

  -- ── 1. an admin adds an admin from the app (D-77) ──
  perform t.as_user(A);
  perform t.err('select public.admin_add_admin(''SK-SBBB-0003'')', 'Only an admin', 'a normal person cannot add an admin');
  perform t.as_user(ADM);
  perform t.err('select public.admin_add_admin(''SK-NONE-0000'')', 'No account', 'an unknown ID is refused');
  perform t.ok(public.admin_add_admin('sk-sbbb-0003'), 'an admin adds another admin by sign-in ID');
  perform t.err('select public.admin_add_admin(''SK-SBBB-0003'')', 'already an admin', 'adding twice is refused plainly');
  perform t.ok(exists (select 1 from jsonb_array_elements(public.admin_actions()) x where x->>'action' = 'add_admin' and x->'target'->>'id' = B::text), 'it is written to the log');
  perform t.as_user(B);
  perform t.ok(public.am_i_admin(), 'the new admin is an admin');
  perform t.err('select public.remove_admin(''SK-SADM-0001'')', 'permission denied', 'removing an admin is still SQL Editor only');
  execute 'reset role';
  perform public.remove_admin('SK-SBBB-0003');

  -- ── 2. stars (D-81) ──
  perform t.as_user(A);
  perform t.err('select * from public.stars', 'permission denied', 'nobody reads the stars table directly');
  perform t.err(format('select public.star_person(%L, true)', A), 'cannot be starred', 'nobody stars themselves');
  perform t.err(format('select public.star_person(%L, true)', W), 'cannot be starred', 'a wali cannot be starred');
  perform t.ok(public.star_person(D, true), 'A stars D');
  perform t.ok(public.star_person(D, true), 'starring twice is harmless');
  perform t.ok(public.my_stars() = array[D], 'A sees her own star');
  perform t.as_user(C);
  perform public.star_person(A, false);                               -- nothing to remove: harmless
  execute 'reset role';
  insert into public.interests (from_id, to_id) values (A, E), (C, A);   -- A is interested in E; C in A
  perform t.as_user(D);
  perform t.ok(public.my_stars() = '{}', 'D does not see that A starred him');
  perform t.ok(not exists (select 1 from public.explore_people() e where e.id = A and e.admires), 'a star is not interest: D is not told');
  execute 'reset role';
  perform t.ok(not exists (select 1 from public.push_outbox o where o.user_id = D), 'no notification for a star');
  perform t.as_user(A);
  select array_agg(e.id) into first3 from (select e.id from public.explore_people() e limit 3) e;
  perform t.ok(first3 = array[E, D, C], 'order: my interest, then my stars, then those interested in me, then the rest');
  perform public.star_person(D, false);
  perform t.ok(public.my_stars() = '{}', 'a star can be taken back');

  -- ── 3. deletion waits 14 days, and can be undone (D-78) ──
  execute 'reset role';
  insert into public.interests (from_id, to_id) values (D, A);
  perform t.as_user(A);
  perform t.ok(public.my_deletion() is null, 'not waiting to be deleted');
  perform t.ok(public.delete_my_account(), 'A asks to delete her account');
  perform t.ok(public.my_deletion() between now() + interval '13 days 23 hours' and now() + interval '14 days 1 hour', 'deleted in 14 days');
  execute 'reset role';
  perform t.ok(exists (select 1 from auth.users where id = A), 'the account is still there for now');
  perform t.ok((select not visible from public.profiles where id = A), 'out of Explore at once');
  perform t.ok(not exists (select 1 from public.interests where from_id = A and not withdrawn), 'her interest is withdrawn at once');
  perform t.as_user(D);
  perform t.ok(not exists (select 1 from public.explore_people() e where e.id = A), 'others no longer see her');
  perform t.as_user(A);
  perform t.err('update public.profiles set visible = true where id = auth.uid()', 'waiting to be deleted', 'she cannot appear in Explore while waiting');
  execute 'reset role';
  perform t.err(format('insert into public.interests (from_id, to_id) values (%L, %L)', A, B), 'waiting to be deleted', 'the database itself refuses her interest while waiting');
  perform t.as_user(A);
  perform t.ok(public.keep_my_account(), 'she keeps her account (undo)');
  perform t.ok(public.my_deletion() is null, 'no longer waiting');
  perform t.err('select public.keep_my_account()', 'not waiting', 'undo twice is refused plainly');
  perform t.ok(public.delete_my_account(), 'she asks again');
  perform t.as_admin(); perform set_config('request.jwt.claim.sub', '', true);   -- as Supabase Cron runs it: nobody signed in
  perform t.ok(public.purge_due() = 0, 'nothing is deleted before the 14 days');
  update public.profiles set delete_after = now() - interval '1 minute' where id = A;
  perform t.as_user(C);
  perform t.err('select public.purge_due()', 'Only an admin', 'a normal person cannot run the deletion');
  perform t.as_user(ADM);
  perform t.ok(public.purge_due() = 1, 'after 14 days the account is deleted');
  execute 'reset role';
  perform t.ok(not exists (select 1 from auth.users where id = A) and not exists (select 1 from public.profiles where id = A), 'gone for good');
  perform t.ok(not exists (select 1 from public.admin_log where action = 'purge_suspended' and note like 'SK-SAAA%'), 'a person who left is not written in the admin log');

  -- a wali who asks to delete is removed from the ward's invitation at once
  perform t.as_user(W);
  perform t.ok(public.delete_my_account(), 'a wali asks to delete');
  execute 'reset role';
  perform t.ok(not exists (select 1 from public.wali_links where seeker_id = K and wali_id = W), 'the ward can invite someone else at once');

  -- an account that never made a profile goes at once
  insert into auth.users (id, email) values (gen_random_uuid(), 'sk-none-0009@id.test');
  perform t.as_user((select id from auth.users where email = 'sk-none-0009@id.test'));
  perform t.ok(public.delete_my_account(), 'an account with no profile');
  execute 'reset role';
  perform t.ok(not exists (select 1 from auth.users where email = 'sk-none-0009@id.test'), 'is deleted at once');

  -- ── 4. suspended for 30 days and not lifted: deleted (D-77) ──
  perform t.as_user(ADM);
  perform public.admin_ban(C, 'Reported three times');
  perform public.admin_ban(E, 'Testing a lifted suspension');
  perform t.ok((select (x->>'purge_at')::timestamptz > now() + interval '29 days' from jsonb_array_elements(public.admin_banned()) x where x->>'id' = C::text), 'the admin sees when it will be deleted');
  perform public.admin_unban(E);
  perform t.as_admin(); perform set_config('request.jwt.claim.sub', '', true);
  update public.profiles set banned_at = now() - interval '29 days' where id = C;
  perform t.ok(public.purge_due() = 0, 'not before 30 days');
  update public.profiles set banned_at = now() - interval '31 days' where id = C;
  perform t.ok(public.purge_due() = 1, 'after 30 days the suspended account is deleted');
  perform t.ok(not exists (select 1 from auth.users where id = C), 'gone for good');
  perform t.ok(exists (select 1 from public.profiles where id = E), 'a lifted suspension is never deleted');
  perform t.ok(exists (select 1 from public.admin_log where action = 'purge_suspended' and note like 'SK-SCCC-0004 (Star Kamran), suspended %'), 'the log keeps a line saying who was deleted');
  perform t.as_user(ADM);
  perform t.ok(exists (select 1 from jsonb_array_elements(public.admin_actions()) x where x->>'action' = 'purge_suspended' and x->>'admin' is null), 'the Admin log shows it');
  execute 'reset role';
  perform t.ok(pg_get_functiondef('public.explore_people()'::regprocedure) like '%Asia/Karachi%', 'the daily shuffle stays');
  perform t.ok(exists (select 1 from public.schema_steps where step = 18), 'step 18 is recorded');
end $$;
rollback;
select 'all 16_admins_deletion_stars checks passed' as result;
