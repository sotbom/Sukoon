-- Sukoon, step 16 (v0.9.4): the closed pilot. Invitation codes, the promises before Explore, and the
-- no-wali pledges kept on the server (B-06, B-07, B-12).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 13.
--
-- What it adds:
--   pilot_settings      one row: invite_only (true: a seeker needs an invitation code before appearing in Explore)
--   invites             invitation codes the admin makes: how many people each may admit, a note, revoked or not
--   pilot_members       who has been admitted, and with which code. Seekers who already exist when this
--                       script first runs are admitted, so nobody testing today is locked out.
--   consents            the promises a person accepted before appearing in Explore (18 or older, free to marry,
--                       honest and kind, the privacy statement), with the version and the time
--   no_wali_declarations.pledged_at   when the three no-wali pledges were confirmed
--   pilot_status()                   what the app needs to know: invite only? am I admitted? which promises?
--   redeem_invite(code)              a seeker enters a code
--   accept_terms(version)            a seeker accepts the promises of this version
--   declare_no_wali(category, reason, pledged)   replaces the two-argument one: the time the pledges were confirmed is kept
--   admin_invites(), admin_create_invite(uses, note), admin_revoke_invite(code), admin_set_invite_only(on)
-- Rules enforced here:
--   * nobody appears in Explore without having accepted the current promises, and, while invite_only is on,
--     without having been admitted (an admin is always admitted).
--   * a code works only while it is not revoked and has uses left; each person uses one code once.
--   * codes are read and made only by admins.

-- ───────────── 1. tables ─────────────
do $$
declare first_run boolean := to_regclass('public.pilot_members') is null;
begin
  create table if not exists public.pilot_settings (
    id          boolean primary key default true check (id),
    invite_only boolean not null default true
  );
  insert into public.pilot_settings (id) values (true) on conflict do nothing;

  create table if not exists public.invites (
    code       text primary key check (code ~ '^[A-Z0-9]{8}$'),
    uses_left  int not null check (uses_left between 0 and 500),
    note       text check (char_length(note) <= 200),
    created_by uuid references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    revoked_at timestamptz
  );
  create table if not exists public.pilot_members (
    user_id   uuid primary key references public.profiles (id) on delete cascade,
    code      text references public.invites (code) on delete set null,
    joined_at timestamptz not null default now()
  );
  -- the first time only: everyone already here is admitted
  if first_run then
    insert into public.pilot_members (user_id) select p.id from public.profiles p where p.role = 'seeker' on conflict do nothing;
  end if;

  create table if not exists public.consents (
    user_id     uuid primary key references public.profiles (id) on delete cascade,
    version     int not null,
    accepted_at timestamptz not null default now()
  );
end $$;
alter table public.no_wali_declarations add column if not exists pledged_at timestamptz;

alter table public.pilot_settings enable row level security;
alter table public.invites        enable row level security;
alter table public.pilot_members  enable row level security;
alter table public.consents       enable row level security;
revoke all on public.pilot_settings, public.invites, public.pilot_members, public.consents from anon, authenticated;

-- The promises shown before Explore. Raise this number when their words change: everyone accepts again.
create or replace function public._terms_version() returns int language sql immutable as $$ select 1 $$;
revoke all on function public._terms_version() from public, anon, authenticated;

-- ───────────── 2. what a person may do ─────────────
create or replace function public.pilot_status()
returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  return jsonb_build_object(
    'invite_only', (select s.invite_only from public.pilot_settings s),
    'member', exists (select 1 from public.pilot_members m where m.user_id = me) or public._is_admin(me),
    'terms', (select c.version from public.consents c where c.user_id = me),
    'terms_now', public._terms_version());
end $$;
revoke all on function public.pilot_status() from public, anon;
grant execute on function public.pilot_status() to authenticated;

create or replace function public.redeem_invite(p_code text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')); inv public.invites;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.profiles p where p.id = me and p.role = 'seeker') then raise exception 'Only a person looking for a match needs a code.'; end if;
  if exists (select 1 from public.pilot_members m where m.user_id = me) then return true; end if;
  select * into inv from public.invites i where i.code = c for update;
  if inv.code is null or inv.revoked_at is not null or inv.uses_left < 1 then
    raise exception 'That invitation code does not work. Check it, or ask the person who invited you for a new one.';
  end if;
  update public.invites set uses_left = uses_left - 1 where code = c;
  insert into public.pilot_members (user_id, code) values (me, c);
  return true;
end $$;
revoke all on function public.redeem_invite(text) from public, anon;
grant execute on function public.redeem_invite(text) to authenticated;

create or replace function public.accept_terms(p_version int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_version is distinct from public._terms_version() then raise exception 'The promises have changed. Please read them again.'; end if;
  insert into public.consents (user_id, version) values (me, p_version)
    on conflict (user_id) do update set version = excluded.version, accepted_at = now();
  return true;
end $$;
revoke all on function public.accept_terms(int) from public, anon;
grant execute on function public.accept_terms(int) to authenticated;

-- Appearing in Explore needs the current promises, and (while invite_only) an admission.
-- Only for a person's own request from the app: the owner in the SQL Editor (no sign-in) is not stopped.
create or replace function public._guard_pilot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is distinct from new.id then return new; end if;
  if not exists (select 1 from public.consents c where c.user_id = new.id and c.version >= public._terms_version()) then
    raise exception 'Please read and accept the promises before appearing in Explore.';
  end if;
  if (select s.invite_only from public.pilot_settings s)
     and not exists (select 1 from public.pilot_members m where m.user_id = new.id) and not public._is_admin(new.id) then
    raise exception 'Sukoon is in a closed pilot. Enter your invitation code first.';
  end if;
  return new;
end $$;
revoke all on function public._guard_pilot() from public, anon, authenticated;
drop trigger if exists profiles_visible_pilot on public.profiles;
create trigger profiles_visible_pilot before update of visible on public.profiles
  for each row when (new.visible and not old.visible) execute function public._guard_pilot();

-- ───────────── 3. the no-wali pledges, kept with the declaration ─────────────
drop function if exists public.declare_no_wali(text, text);
-- p_pledged: true from 0.9.4 on (the time is kept); left out by older apps (accepted, no time kept); false is refused.
create or replace function public.declare_no_wali(p_category text, p_reason text, p_pledged boolean default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); why text := btrim(coalesce(p_reason, ''));
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_category not in ('none', 'unsafe', 'blocking', 'other') then raise exception 'Choose one of the situations listed.'; end if;
  if char_length(why) < 10 or char_length(why) > 500 then raise exception 'Write your reason in a sentence or two.'; end if;
  if p_pledged is false then raise exception 'Please confirm the three promises.'; end if;
  insert into public.no_wali_declarations (user_id, category, reason, pledged_at) values (me, p_category, why, case when p_pledged then now() end)
    on conflict (user_id) do update set category = excluded.category, reason = excluded.reason, created_at = now(), pledged_at = excluded.pledged_at;
  return true;
end $$;
revoke all on function public.declare_no_wali(text, text, boolean) from public, anon;
grant execute on function public.declare_no_wali(text, text, boolean) to authenticated;

-- ───────────── 4. the admin's side ─────────────
create or replace function public.admin_invites()
returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return jsonb_build_object(
    'invite_only', (select s.invite_only from public.pilot_settings s),
    'members', (select count(*) from public.pilot_members),
    'codes', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'uses_left', i.uses_left, 'note', i.note,
        'created_at', i.created_at, 'revoked', i.revoked_at is not null,
        'used', (select count(*) from public.pilot_members m where m.code = i.code)) order by i.created_at desc)
      from public.invites i), '[]'::jsonb));
end $$;
revoke all on function public.admin_invites() from public, anon;
grant execute on function public.admin_invites() to authenticated;

create or replace function public.admin_create_invite(p_uses int default 1, p_note text default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); c text; n text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_uses is null or p_uses not between 1 and 500 then raise exception 'A code can admit 1 to 500 people.'; end if;
  if char_length(n) > 200 then raise exception 'Keep the note under 200 characters.'; end if;
  loop
    -- 8 letters and digits that are hard to confuse (no 0/O, 1/I/L)
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') into c from generate_series(1, 8);
    exit when not exists (select 1 from public.invites i where i.code = c);
  end loop;
  insert into public.invites (code, uses_left, note, created_by) values (c, p_uses, n, me);
  return c;
end $$;
revoke all on function public.admin_create_invite(int, text) from public, anon;
grant execute on function public.admin_create_invite(int, text) to authenticated;

create or replace function public.admin_revoke_invite(p_code text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public._admin();
  update public.invites set revoked_at = now() where code = upper(p_code) and revoked_at is null;
  if not found then raise exception 'That code is not active.'; end if;
  return true;
end $$;
revoke all on function public.admin_revoke_invite(text) from public, anon;
grant execute on function public.admin_revoke_invite(text) to authenticated;

create or replace function public.admin_set_invite_only(p_on boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public._admin();
  update public.pilot_settings set invite_only = coalesce(p_on, true);
  return coalesce(p_on, true);
end $$;
revoke all on function public.admin_set_invite_only(boolean) from public, anon;
grant execute on function public.admin_set_invite_only(boolean) to authenticated;

-- the admin's no-wali list also shows when the pledges were confirmed
create or replace function public.admin_no_wali() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'person', public._who(d.user_id), 'category', d.category, 'reason', d.reason, 'created_at', d.created_at, 'pledged_at', d.pledged_at)
      order by d.created_at desc)
    from public.no_wali_declarations d), '[]'::jsonb);
end $$;

insert into public.schema_steps (step, script) values (16, '14_pilot.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 16 is in place: invitation codes, the promises before Explore, and the no-wali pledges.' as result;
