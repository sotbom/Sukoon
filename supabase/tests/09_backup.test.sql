-- Checks for 09_backup.sql, run against the local stand-in database (see harness.sh).
-- It runs the 08 checks first, for the shared helpers.
\ir 08_interest_and_parting.test.sql
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid();
  salt text := 'c2FsdHNhbHRzYWx0c2FsdA=='; iv text := 'aXZpdml2aXZpdml2'; ct text := repeat('QUJD', 50);
  r jsonb;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B]) as g(u);

  execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); execute 'set local role anon';
  perform t.err('select public.my_backup()', 'permission denied', 'a visitor without an account has no copy');
  perform t.as_user(A);
  perform t.err('select * from public.backups', 'permission denied', 'the table cannot be read directly');
  perform t.ok(public.my_backup() is null, 'no copy yet');
  perform t.err(format('select public.save_backup(%L, 310000, %L, %L)', salt, iv, '{"journal":"readable"}'), 'not a locked copy', 'readable text is refused');
  perform t.err(format('select public.save_backup(%L, 10, %L, %L)', salt, iv, ct), 'not a locked copy', 'too few rounds is refused');
  perform t.err(format('select public.save_backup(%L, 310000, %L, %L)', salt, iv, repeat('A', 3000004)), 'not a locked copy', 'a copy over 3 MB is refused');

  perform public.save_backup(salt, 310000, iv, ct);
  r := public.my_backup();
  perform t.ok(r->>'ct' = ct and r->>'salt' = salt and (r->>'iter')::int = 310000 and r->>'iv' = iv, 'A reads back exactly what was saved');
  perform public.save_backup(salt, 310000, iv, ct || 'REVG');
  perform t.ok(public.my_backup()->>'ct' = ct || 'REVG', 'a new copy replaces the old one');
  execute 'reset role';
  perform t.ok((select count(*) from public.backups where user_id = A) = 1, 'one copy per account');

  perform t.as_user(B);
  perform t.ok(public.my_backup() is null, 'B cannot read A''s copy');
  perform public.forget_backup();
  execute 'reset role';
  perform t.ok(exists (select 1 from public.backups where user_id = A), 'B cannot remove A''s copy');

  perform t.as_user(A);
  perform public.forget_backup();
  perform t.ok(public.my_backup() is null, 'A can remove their own copy');

  perform public.save_backup(salt, 310000, iv, ct);
  execute 'reset role';
  delete from auth.users where id = A;
  perform t.ok(not exists (select 1 from public.backups where user_id = A), 'a deleted account takes its copy with it');
end $$;
rollback;
