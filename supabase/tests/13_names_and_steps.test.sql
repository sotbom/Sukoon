-- Checks for 13_names_and_steps.sql, run against the local stand-in database (see harness.sh).
-- It runs the 12 checks first (and those before), for the shared helpers, then runs script 13 again (safe twice).
\ir 12_account.test.sql
\ir ../13_names_and_steps.sql
begin;
do $$
declare A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,D]) as g(u);
  insert into public.profiles (id, role, handle, gender) values (A,'seeker','Quiet Harbour','woman'), (C,'wali',null,null), (D,'wali',null,null);
  perform t.ok(true, 'two walis without a name are allowed');

  perform t.err(format('insert into public.profiles (id, role, handle, gender) values (%L, %L, %L, %L)', B, 'seeker', 'quiet HARBOUR', 'man'), 'profiles_handle_unique', 'a name in another letter case is refused');
  insert into public.profiles (id, role, handle, gender) values (B,'seeker','Bright Cedar','man');
  perform t.as_user(B);
  perform t.err('update public.profiles set handle = ''Quiet Harbour'' where id = auth.uid()', 'profiles_handle_unique', 'a person cannot take a name someone already has');
  perform t.ok(public.name_free('Quiet Harbour') = false, 'name_free: taken');
  perform t.ok(public.name_free('  quiet harbour ') = false, 'name_free ignores case and spaces');
  perform t.ok(public.name_free('Bright Cedar'), 'my own name counts as free for me');
  perform t.ok(public.name_free('Gentle Willow'), 'name_free: free');
  perform t.ok(public.name_free('Quiet Harbour')::text in ('true','false'), 'name_free says only yes or no');
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform t.err('select public.name_free(''x'')', 'Sign in first', 'name_free needs a sign-in');

  -- the steps that have run
  perform t.as_user(B);
  perform t.ok(public.setup_steps() @> array[1,4,5,6,7,8,9,10,11,12,13,14,15], 'every step is recorded: ' || public.setup_steps()::text);
  perform t.err('select * from public.schema_steps', 'permission denied', 'the table is read only through setup_steps()');
end $$;
rollback;

-- the clean-up of names that were already the same, run on a copy of the rule
begin;
do $$
declare A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); n int;
begin
  drop index public.profiles_handle_unique;
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B]) as g(u);
  insert into public.profiles (id, role, handle, gender, created_at) values (A,'seeker','Same Name','woman', now() - interval '1 day'), (B,'seeker','same name','man', now());
end $$;
\ir ../13_names_and_steps.sql
do $$
begin
  perform t.ok((select count(*) from public.profiles where handle = 'Same Name') = 1, 'the first to choose a name keeps it');
  perform t.ok((select count(*) from public.profiles where handle = 'same name (2)') = 1, 'the later one gets (2) until their app picks a new name');
  perform t.ok(to_regclass('public.profiles_handle_unique') is not null, 'then the rule is in place');
end $$;
rollback;
select 'all 13_names_and_steps checks passed' as result;
