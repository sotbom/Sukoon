-- Sukoon, step 15 (v0.9.3): unique chosen names (B-05) and a record of which setup steps have run (B-22).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 12.
--
-- What it adds:
--   * no two people can have the same chosen name, whatever the letter case (index profiles_handle_unique).
--     If two already share one, the one who chose it first keeps it; the other gets "(2)" added for now, and
--     their app picks a new free name the next time it saves their profile, and tells them.
--   name_free(name)    the app asks before a person takes a name: true when nobody else has it
--   schema_steps       one row per setup step that has run (step number, script, when)
--   setup_steps()      the step numbers that have run, for the Admin screen and for clearer messages
-- Rules enforced here:
--   * the database refuses a name another person already has (the app cannot get round it).
--   * name_free() says only yes or no; it never says who has the name.

-- ───────────── 1. unique names ─────────────
-- Anyone who shares a name with someone who chose it earlier gets " (2)", " (3)" … added, so the index can be made.
with ranked as (
  select id, handle, row_number() over (partition by lower(handle) order by created_at, id) as n
    from public.profiles where handle is not null
)
update public.profiles p set handle = left(r.handle, 34) || ' (' || r.n || ')'
  from ranked r where p.id = r.id and r.n > 1;
create unique index if not exists profiles_handle_unique on public.profiles (lower(handle)) where handle is not null;

create or replace function public.name_free(p_handle text)
returns boolean
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  return not exists (select 1 from public.profiles p where lower(p.handle) = lower(btrim(coalesce(p_handle, ''))) and p.id <> me);
end $$;
revoke all on function public.name_free(text) from public, anon;
grant execute on function public.name_free(text) to authenticated;

-- ───────────── 2. which setup steps have run ─────────────
create table if not exists public.schema_steps (
  step       int primary key,
  script     text not null,
  applied_at timestamptz not null default now()
);
alter table public.schema_steps enable row level security;
revoke all on public.schema_steps from anon, authenticated;

-- Steps before this one did not record themselves: recognise each by something it made.
insert into public.schema_steps (step, script)
select s.step, s.script from (values
  (1,  '01_foundation.sql',          to_regclass('public.profiles') is not null),
  (4,  '02_wali_requests.sql',       to_regclass('public.wali_requests') is not null),
  (5,  '03_paths.sql',               to_regclass('public.paths') is not null),
  (6,  '04_conversation.sql',        to_regclass('public.conversations') is not null),
  (7,  '05_family_notices.sql',      to_regclass('public.family_choices') is not null),
  (8,  '06_photos.sql',              to_regclass('public.photos') is not null),
  (9,  '07_push.sql',                to_regclass('public.push_outbox') is not null),
  (10, '08_interest_and_parting.sql', to_regclass('public.parting_words') is not null),
  (11, '09_backup.sql',              to_regclass('public.backups') is not null),
  (12, '10_push_count.sql',          to_regclass('public.push_seen') is not null),
  (13, '11_admin.sql',               to_regclass('public.admins') is not null),
  (14, '12_account.sql',             to_regprocedure('public.delete_my_account()') is not null),
  (15, '13_names_and_steps.sql',     true)
) as s(step, script, present)
where s.present
on conflict (step) do nothing;

create or replace function public.setup_steps()
returns int[]
language sql security definer stable set search_path = '' as $$
  select coalesce(array_agg(s.step order by s.step), '{}') from public.schema_steps s
$$;
revoke all on function public.setup_steps() from public, anon;
grant execute on function public.setup_steps() to authenticated;

notify pgrst, 'reload schema';
select 'Sukoon step 15 is in place: chosen names are unique, and the server remembers which steps have run.' as result;
