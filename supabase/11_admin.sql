-- Sukoon, step 13 (v0.9.1): the Admin screen inside the app (D-63, D-76).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 10.
--
-- What it adds:
--   admins           the accounts that may use the Admin screen. Nobody can add a row from the app.
--   admin_log        every admin action: who, what, on whom, when. Read on the Admin screen.
--   reports.resolved_at / resolved_by / resolution   a report can be marked as dealt with
--   profiles.banned_at / ban_reason                  a suspended account
--   make_admin('SK-XXXX-XXXX') / remove_admin(...)    run by the owner in the SQL Editor only
--   am_i_admin()                    the app asks this to decide whether to show the Admin row in Me
--   admin_overview()                counts for the top of the Admin screen
--   admin_reports(open_only)        reports, with who reported whom (sign-in ID and chosen name only)
--   admin_resolve_report(id, note)  mark a report as dealt with
--   admin_no_wali()                 the reasons people gave for going on without a wali
--   admin_person('SK-XXXX-XXXX')    look one person up
--   admin_banned()                  everyone suspended now
--   admin_ban(user, reason) / admin_unban(user)
--   admin_actions()                 the last 100 admin actions
-- Rules enforced here, not in the app:
--   * every admin function first checks that the caller is in `admins`; otherwise "Only an admin can do this."
--   * the app can never add an admin: make_admin and remove_admin cannot be called with the public key.
--   * an admin cannot suspend themselves or another admin.
--   * a suspended person cannot sign in again (Supabase `auth.users.banned_until`), is taken out of Explore,
--     their interests are withdrawn and their open introductions come to rest (a conversation ends).
--     For the hour their current sign-in may still last, the database refuses new interest, new messages
--     and appearing in Explore.
--   * the admin sees sign-in IDs, chosen names, report notes and no-wali reasons. Never messages, answers,
--     photos or journals.

-- ───────────── 1. tables and columns ─────────────
create table if not exists public.admins (
  user_id  uuid primary key references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now()
);
create table if not exists public.admin_log (
  id        bigint generated always as identity primary key,
  admin_id  uuid references public.profiles (id) on delete set null,
  action    text not null check (action in ('ban', 'unban', 'resolve_report')),
  target_id uuid references public.profiles (id) on delete set null,
  note      text check (char_length(note) <= 500),
  at        timestamptz not null default now()
);
alter table public.admins    enable row level security;
alter table public.admin_log enable row level security;
revoke all on public.admins, public.admin_log from anon, authenticated;

alter table public.reports  add column if not exists resolved_at timestamptz;
alter table public.reports  add column if not exists resolved_by uuid references public.profiles (id) on delete set null;
alter table public.reports  add column if not exists resolution  text check (char_length(resolution) <= 500);
alter table public.profiles add column if not exists banned_at   timestamptz;
alter table public.profiles add column if not exists ban_reason  text check (char_length(ban_reason) <= 500);

-- ───────────── 2. helpers ─────────────
create or replace function public._is_admin(p_user uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select p_user is not null and exists (select 1 from public.admins a where a.user_id = p_user)
$$;
revoke all on function public._is_admin(uuid) from public, anon, authenticated;

create or replace function public._admin() returns uuid
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not public._is_admin(me) then raise exception 'Only an admin can do this.'; end if;
  return me;
end $$;
revoke all on function public._admin() from public, anon, authenticated;

create or replace function public._banned(p_user uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_user and p.banned_at is not null)
$$;
revoke all on function public._banned(uuid) from public, anon, authenticated;

-- The sign-in ID (SK-XXXX-XXXX) is the part of the hidden e-mail before the @.
create or replace function public._sign_in_id(p_user uuid) returns text
language sql security definer stable set search_path = '' as $$
  select upper(split_part(u.email, '@', 1)) from auth.users u where u.id = p_user
$$;
revoke all on function public._sign_in_id(uuid) from public, anon, authenticated;

create or replace function public._user_by_sign_in(p_sign_in text) returns uuid
language sql security definer stable set search_path = '' as $$
  select u.id from auth.users u where lower(split_part(u.email, '@', 1)) = lower(btrim(coalesce(p_sign_in, ''))) limit 1
$$;
revoke all on function public._user_by_sign_in(text) from public, anon, authenticated;

create or replace function public._who(p_user uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select case when p.id is null then null else jsonb_build_object(
    'id', p.id, 'sign_in', public._sign_in_id(p.id), 'handle', p.handle, 'role', p.role,
    'banned', p.banned_at is not null, 'admin', public._is_admin(p.id)) end
  from (select 1) one left join public.profiles p on p.id = p_user
$$;
revoke all on function public._who(uuid) from public, anon, authenticated;

-- ───────────── 3. making an admin (SQL Editor only) ─────────────
--   select public.make_admin('SK-XXXX-XXXX');     the account must exist and have signed in once
create or replace function public.make_admin(p_sign_in text) returns text
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._user_by_sign_in(p_sign_in);
begin
  if u is null or not exists (select 1 from public.profiles p where p.id = u) then
    raise exception 'No account with the ID %. Check the ID in the app (Me › your key).', p_sign_in;
  end if;
  insert into public.admins (user_id) values (u) on conflict do nothing;
  return public._sign_in_id(u) || ' is an admin. Open Me in the app and pull down, or reopen the app.';
end $$;
revoke all on function public.make_admin(text) from public, anon, authenticated;

create or replace function public.remove_admin(p_sign_in text) returns text
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._user_by_sign_in(p_sign_in);
begin
  delete from public.admins a where a.user_id = u;
  return coalesce(public._sign_in_id(u), p_sign_in) || ' is no longer an admin.';
end $$;
revoke all on function public.remove_admin(text) from public, anon, authenticated;

-- ───────────── 4. what the app may ask ─────────────
create or replace function public.am_i_admin() returns boolean
language sql security definer stable set search_path = '' as $$
  select public._is_admin((select auth.uid()))
$$;
revoke all on function public.am_i_admin() from public, anon;
grant execute on function public.am_i_admin() to authenticated;

create or replace function public.admin_overview() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return jsonb_build_object(
    'open_reports', (select count(*) from public.reports r where r.resolved_at is null),
    'no_wali',      (select count(*) from public.no_wali_declarations),
    'banned',       (select count(*) from public.profiles p where p.banned_at is not null),
    'seekers',      (select count(*) from public.profiles p where p.role = 'seeker'),
    'walis',        (select count(*) from public.profiles p where p.role = 'wali'),
    'visible',      (select count(*) from public.profiles p where p.visible),
    'conversations',(select count(*) from public.conversations c where c.ended_at is null));
end $$;
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

create or replace function public.admin_reports(p_open_only boolean default true) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
    select jsonb_build_object(
      'id', r.id, 'created_at', r.created_at, 'category', r.category, 'note', r.note,
      'resolved_at', r.resolved_at, 'resolution', r.resolution,
      'reporter', public._who(r.reporter_id),
      'reported', public._who(r.reported_id),
      'against', (select count(*) from public.reports z where z.reported_id = r.reported_id)) as x
    from public.reports r
    where not coalesce(p_open_only, true) or r.resolved_at is null
    order by r.created_at desc limit 200) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_reports(boolean) from public, anon;
grant execute on function public.admin_reports(boolean) to authenticated;

create or replace function public.admin_resolve_report(p_id uuid, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); n text := nullif(btrim(coalesce(p_note, '')), ''); target uuid;
begin
  if char_length(n) > 500 then raise exception 'Keep the note under 500 characters.'; end if;
  update public.reports r set resolved_at = now(), resolved_by = me, resolution = n
   where r.id = p_id and r.resolved_at is null returning r.reported_id into target;
  if not found then raise exception 'That report is not open.'; end if;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'resolve_report', target, n);
  return true;
end $$;
revoke all on function public.admin_resolve_report(uuid, text) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text) to authenticated;

create or replace function public.admin_no_wali() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'person', public._who(d.user_id), 'category', d.category, 'reason', d.reason, 'created_at', d.created_at)
      order by d.created_at desc)
    from public.no_wali_declarations d), '[]'::jsonb);
end $$;
revoke all on function public.admin_no_wali() from public, anon;
grant execute on function public.admin_no_wali() to authenticated;

create or replace function public.admin_person(p_sign_in text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare u uuid; p public.profiles;
begin
  perform public._admin();
  u := public._user_by_sign_in(p_sign_in);
  select * into p from public.profiles x where x.id = u;
  if p.id is null then return null; end if;
  return public._who(p.id) || jsonb_build_object(
    'gender', p.gender, 'created_at', p.created_at, 'visible', p.visible,
    'banned_at', p.banned_at, 'ban_reason', p.ban_reason,
    'reports_against', (select count(*) from public.reports r where r.reported_id = p.id),
    'reports_made',    (select count(*) from public.reports r where r.reporter_id = p.id),
    'no_wali',         exists (select 1 from public.no_wali_declarations d where d.user_id = p.id),
    'in_conversation', public._busy_path(p.id) is not null);
end $$;
revoke all on function public.admin_person(text) from public, anon;
grant execute on function public.admin_person(text) to authenticated;

create or replace function public.admin_banned() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(public._who(p.id) || jsonb_build_object('banned_at', p.banned_at, 'ban_reason', p.ban_reason)
      order by p.banned_at desc)
    from public.profiles p where p.banned_at is not null), '[]'::jsonb);
end $$;
revoke all on function public.admin_banned() from public, anon;
grant execute on function public.admin_banned() to authenticated;

create or replace function public.admin_ban(p_user uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); why text := btrim(coalesce(p_reason, ''));
begin
  if p_user = me then raise exception 'You cannot suspend yourself.'; end if;
  if public._is_admin(p_user) then raise exception 'An admin cannot be suspended. Remove them as admin first, in the SQL Editor.'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_user) then raise exception 'No such person.'; end if;
  if public._banned(p_user) then raise exception 'This person is already suspended.'; end if;
  if char_length(why) < 3 or char_length(why) > 500 then raise exception 'Write a short reason (3 to 500 characters). Only admins read it.'; end if;
  update public.profiles set banned_at = now(), ban_reason = why, visible = false where id = p_user;
  update public.interests set withdrawn = true where from_id = p_user and not withdrawn;
  update public.paths set status = 'closed', closed_by = p_user, closed_at = now()
   where status = 'open' and (a_id = p_user or b_id = p_user);
  update auth.users set banned_until = now() + interval '100 years' where id = p_user;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'ban', p_user, why);
  return true;
end $$;
revoke all on function public.admin_ban(uuid, text) from public, anon;
grant execute on function public.admin_ban(uuid, text) to authenticated;

-- Lifting a suspension lets the person sign in again. They stay out of Explore until they switch it on.
-- Introductions that came to rest do not come back.
create or replace function public.admin_unban(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin();
begin
  if not public._banned(p_user) then raise exception 'This person is not suspended.'; end if;
  update public.profiles set banned_at = null, ban_reason = null where id = p_user;
  update auth.users set banned_until = null where id = p_user;
  insert into public.admin_log (admin_id, action, target_id) values (me, 'unban', p_user);
  return true;
end $$;
revoke all on function public.admin_unban(uuid) from public, anon;
grant execute on function public.admin_unban(uuid) to authenticated;

create or replace function public.admin_actions() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('at', l.at, 'action', l.action, 'note', l.note,
      'admin', public._sign_in_id(l.admin_id), 'target', public._who(l.target_id)) as x
    from public.admin_log l order by l.id desc limit 100) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_actions() from public, anon;
grant execute on function public.admin_actions() to authenticated;

-- ───────────── 5. a suspended person cannot act, even before their sign-in runs out ─────────────
create or replace function public._guard_banned() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if tg_table_name = 'interests' then who := new.from_id;
  elsif tg_table_name = 'messages' then who := new.author_id;
  else who := new.id; end if;
  if public._banned(who) then raise exception 'This account is suspended.'; end if;
  return new;
end $$;
revoke all on function public._guard_banned() from public, anon, authenticated;
drop trigger if exists interests_banned on public.interests;
create trigger interests_banned before insert or update on public.interests
  for each row when (not new.withdrawn) execute function public._guard_banned();
drop trigger if exists messages_banned on public.messages;
create trigger messages_banned before insert on public.messages for each row execute function public._guard_banned();
drop trigger if exists profiles_visible_banned on public.profiles;
create trigger profiles_visible_banned before update of visible on public.profiles
  for each row when (new.visible and not old.visible) execute function public._guard_banned();

notify pgrst, 'reload schema';
select 'Sukoon step 13 is in place: the Admin screen is ready. Next: select public.make_admin(''SK-XXXX-XXXX''); with your own ID.' as result;
