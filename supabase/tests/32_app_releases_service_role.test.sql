-- Checks for step 32 (migrations/20261221130000_step_32_app_releases_service_role.sql), run against the local stand-in
-- database (see harness.sh). It runs the step 31 checks first (and those before), then step 32 twice (safe twice).
\ir 31_app_updates.test.sql
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
\ir ../migrations/20261221130000_step_32_app_releases_service_role.sql
\ir ../migrations/20261221130000_step_32_app_releases_service_role.sql

begin;
do $$ begin
  perform t.ok((select count(*) from public.schema_steps where step = 32) = 1, 'step 32 is recorded once');
  perform t.ok(has_table_privilege('service_role', 'public.app_releases', 'INSERT')
           and has_table_privilege('service_role', 'public.app_releases', 'UPDATE')
           and has_table_privilege('service_role', 'public.app_releases', 'DELETE'), 'the release function may write releases');
  perform t.ok(not has_table_privilege('anon', 'public.app_releases', 'INSERT')
           and not has_table_privilege('authenticated', 'public.app_releases', 'INSERT')
           and not has_table_privilege('authenticated', 'public.app_releases', 'UPDATE'), 'phones still only read');
  perform t.ok(has_table_privilege('anon', 'public.app_releases', 'SELECT'), 'and can still read');
end $$;
-- as the service role (as the Edge Function): write a release
set local role service_role;
insert into public.app_releases (version, notes, web_url, web_sha256) values ('9.9.9', 'x', 'https://x/a.zip', repeat('c', 64))
  on conflict (version) do update set notes = excluded.notes;
reset role;
do $$ begin perform t.ok((select count(*) from public.app_releases where version = '9.9.9') = 1, 'a release is recorded as the service role'); end $$;
rollback;
select 'all step 32 checks passed' as result;
