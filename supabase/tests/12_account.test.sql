-- Checks for 12_account.sql, run against the local stand-in database (see harness.sh).
-- It runs the 11 checks first (and those before), for the shared helpers, then runs script 12 again (safe twice).
\ir 11_admin.test.sql
\ir ../12_account.sql
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); W uuid := gen_random_uuid(); K uuid := gen_random_uuid();
  pid uuid;
begin
  insert into auth.users (id, email) values (A, 'sk-del1-0001@id.test'), (B, 'sk-stay-0002@id.test'), (W, 'sk-wali-0003@id.test'), (K, 'sk-ward-0004@id.test');
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Leaving Soon','woman',true), (B,'seeker','Staying Here','man',true), (W,'wali',null,null,false), (K,'seeker','Ward Person','man',false);
  insert into public.interests (from_id, to_id) values (A, B), (B, A);
  insert into public.paths (a_id, b_id) values (A, B) returning id into pid;
  insert into public.conversations (path_id, started_by) values (pid, A);
  insert into public.messages (path_id, author_id, body) values (pid, A, 'hello');
  insert into public.reports (reporter_id, reported_id, path_id, category) values (B, A, pid, 'other');
  insert into public.backups (user_id, salt, iter, iv, ct) values (A, 'c2FsdHNhbHRzYWx0c2FsdA==', 310000, 'aXZpdml2aXZpdml2', 'Y2lwaGVydGV4dGNpcGhlcnRleHQ=');
  insert into public.wali_links (seeker_id, code, status, wali_id, accepted_at) values (K, 'CODE12345678', 'accepted', W, now());

  perform set_config('request.jwt.claim.sub', '', true); execute 'set local role anon';
  perform t.err('select public.delete_my_account()', 'permission denied', 'a visitor cannot call it');
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform t.err('select public.delete_my_account()', 'Sign in first', 'it needs a sign-in');

  -- A deletes their own account
  perform t.as_user(A);
  perform t.ok(public.delete_my_account(), 'a person deletes their own account');
  execute 'reset role';
  perform t.ok(not exists (select 1 from auth.users where id = A), 'the sign-in is gone: they cannot sign in again');
  perform t.ok(not exists (select 1 from public.profiles where id = A), 'the profile and card are gone');
  perform t.ok(not exists (select 1 from public.backups where user_id = A), 'the locked copy of their progress is gone');
  perform t.ok(not exists (select 1 from public.messages where author_id = A), 'their messages are gone');
  perform t.ok(not exists (select 1 from public.interests where from_id = A or to_id = A), 'their interests are gone');
  perform t.ok(not exists (select 1 from public.paths where id = pid), 'the introduction is gone for both');
  perform t.ok(exists (select 1 from public.profiles where id = B), 'the other person is not touched');
  perform t.ok((select reported_id is null and reporter_id = B from public.reports where path_id is null and category = 'other' and reporter_id = B limit 1), 'a report about them stays for the admin, without them');

  -- a wali deletes their account: the ward's invitation goes, so the ward can invite someone else
  perform t.as_user(W);
  perform t.ok(public.delete_my_account(), 'a wali deletes their account');
  execute 'reset role';
  perform t.ok(not exists (select 1 from public.wali_links where seeker_id = K), 'the ward has no accepted wali that does not exist');
  perform t.ok(exists (select 1 from public.profiles where id = K), 'the ward stays');

  -- one person cannot delete another
  perform t.as_user(B);
  perform t.ok(public.delete_my_account(), 'B deletes only B');
  execute 'reset role';
  perform t.ok(exists (select 1 from public.profiles where id = K), 'nobody else is deleted');
end $$;
rollback;
select 'all 12_account checks passed' as result;
