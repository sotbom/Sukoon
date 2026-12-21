-- Sukoon, step 32 (v0.15.0): the Edge Function "release" may write app_releases (D-109, D-110).
-- A migration (D-105): Supabase runs it by itself when the pull request that adds it is merged into main. Safe twice.
--
-- Why: the first publish (21 Dec) uploaded both files, then stopped with "permission denied for table app_releases".
-- This Supabase project does not give new tables to the service role by itself, and step 31 granted only reading
-- (to anon and authenticated). The Edge Function "release" uses the service role, so it needs this grant.
-- Nobody else gains anything: anon and authenticated still only read.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.app_releases to service_role;
  end if;
end $$;

insert into public.schema_steps (step, script) values (32, '20261221130000_step_32_app_releases_service_role.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 32 is in place: the release function can record app updates.' as result;
