-- Sukoon, step 18 (v0.9.6): the owner's answers to D-77, D-78 and D-81 (12 Dec 2026).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 15.
--
-- What it adds:
--   admin_add_admin('SK-XXXX-XXXX')   an admin makes another account an admin, from the Admin screen (D-77)
--   purge_due()                       deletes for good the accounts whose time has come:
--                                       * suspended for 30 days and not lifted (D-77)
--                                       * deletion asked for 14 days ago and not undone (D-78)
--                                     Runs every night by itself where Supabase Cron (pg_cron) is available, and
--                                     each time an admin opens the Admin screen.
--   delete_my_account()               now asks for deletion: the account is closed at once and deleted after 14 days
--   my_deletion()                     the app asks after sign-in: is this account waiting to be deleted, and when?
--   keep_my_account()                 undo, within the 14 days
--   stars, star_person(id, on)        a private star on a person in Explore (D-81). Nobody is ever told.
--   my_stars()                        the people I starred (only mine)
--   explore_people()                  new order: people I am interested in, then people I starred, then people
--                                     interested in me, then everyone else (the daily shuffle)
-- Rules enforced here:
--   * only an admin can add an admin. Removing an admin is still done only in the SQL Editor (remove_admin).
--   * an account waiting to be deleted cannot appear in Explore or send interest until it is kept.
--   * a star is seen only by the person who gave it: no notice, no count, nothing on the other side.

-- ───────────── 1. an admin adds an admin (D-77) ─────────────
-- The log knows two new actions: adding an admin, and deleting an account after a long suspension.
alter table public.admin_log drop constraint if exists admin_log_action_check;
alter table public.admin_log add constraint admin_log_action_check
  check (action in ('ban', 'unban', 'resolve_report', 'add_admin', 'purge_suspended'));

create or replace function public.admin_add_admin(p_sign_in text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); u uuid := public._user_by_sign_in(p_sign_in);
begin
  if u is null or not exists (select 1 from public.profiles p where p.id = u) then
    raise exception 'No account with that ID. It must have signed in once.';
  end if;
  if public._is_admin(u) then raise exception 'This person is already an admin.'; end if;
  if public._banned(u) then raise exception 'This person is suspended. Lift the suspension first.'; end if;
  insert into public.admins (user_id) values (u) on conflict do nothing;
  insert into public.admin_log (admin_id, action, target_id) values (me, 'add_admin', u);
  return true;
end $$;
revoke all on function public.admin_add_admin(text) from public, anon;
grant execute on function public.admin_add_admin(text) to authenticated;

-- ───────────── 2. deletion after 14 days, with an undo (D-78) ─────────────
alter table public.profiles add column if not exists delete_after timestamptz;

create or replace function public.delete_my_account()
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.profiles p where p.id = me) then
    delete from auth.users u where u.id = me;     -- nothing to keep: an account that never made its profile
    return true;
  end if;
  -- Everything they are part of comes to rest now, as when they step back themselves.
  update public.profiles set visible = false, delete_after = coalesce(delete_after, now() + interval '14 days') where id = me;
  update public.interests set withdrawn = true where from_id = me and not withdrawn;
  update public.paths set status = 'closed', closed_by = me, closed_at = now()
   where status = 'open' and (a_id = me or b_id = me);
  delete from public.wali_links l where l.wali_id = me;
  return true;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

create or replace function public.my_deletion() returns timestamptz
language sql security definer stable set search_path = '' as $$
  select p.delete_after from public.profiles p where p.id = (select auth.uid())
$$;
revoke all on function public.my_deletion() from public, anon;
grant execute on function public.my_deletion() to authenticated;

create or replace function public.keep_my_account() returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  update public.profiles set delete_after = null where id = me and delete_after is not null;
  if not found then raise exception 'This account is not waiting to be deleted.'; end if;
  return true;
end $$;
revoke all on function public.keep_my_account() from public, anon;
grant execute on function public.keep_my_account() to authenticated;

-- An account waiting to be deleted cannot be seen or send interest until it is kept.
create or replace function public._guard_leaving() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if tg_table_name = 'interests' then who := new.from_id; else who := new.id; end if;
  if exists (select 1 from public.profiles p where p.id = who and p.delete_after is not null) then
    raise exception 'This account is waiting to be deleted. Keep it first (Me).';
  end if;
  return new;
end $$;
revoke all on function public._guard_leaving() from public, anon, authenticated;
drop trigger if exists interests_leaving on public.interests;
create trigger interests_leaving before insert or update on public.interests
  for each row when (not new.withdrawn) execute function public._guard_leaving();
drop trigger if exists profiles_visible_leaving on public.profiles;
create trigger profiles_visible_leaving before update of visible on public.profiles
  for each row when (new.visible and not old.visible) execute function public._guard_leaving();

-- ───────────── 3. deleting for good, when the time has come ─────────────
-- Suspended 30 days ago and not lifted (D-77), or deletion asked 14 days ago and not undone (D-78).
-- The admin log keeps a line for each suspended account deleted (its ID and name, as text: the account is gone).
-- Reports keep no name once the account is gone, as with any deleted account.
create or replace function public.purge_due() returns int
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n int := 0; r record;
begin
  -- Supabase Cron runs this with no signed-in person. From the app, only an admin may run it.
  if me is not null and not public._is_admin(me) then raise exception 'Only an admin can do this.'; end if;
  for r in select p.id, p.handle, p.banned_at, p.delete_after from public.profiles p
            where (p.banned_at is not null and p.banned_at <= now() - interval '30 days')
               or (p.delete_after is not null and p.delete_after <= now())
  loop
    if r.banned_at is not null and r.banned_at <= now() - interval '30 days' then
      insert into public.admin_log (admin_id, action, target_id, note)
      values (null, 'purge_suspended', null,
              coalesce(public._sign_in_id(r.id), '?') || coalesce(' (' || r.handle || ')', '') || ', suspended ' || to_char(r.banned_at at time zone 'Asia/Karachi', 'DD Mon YYYY'));
    end if;
    delete from public.wali_links l where l.wali_id = r.id;
    delete from auth.users u where u.id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.purge_due() from public, anon;
grant execute on function public.purge_due() to authenticated;

-- The Admin screen shows the day each suspended account will be deleted.
create or replace function public.admin_banned() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(public._who(p.id) || jsonb_build_object('banned_at', p.banned_at, 'ban_reason', p.ban_reason,
      'purge_at', p.banned_at + interval '30 days')
      order by p.banned_at desc)
    from public.profiles p where p.banned_at is not null), '[]'::jsonb);
end $$;
revoke all on function public.admin_banned() from public, anon;
grant execute on function public.admin_banned() to authenticated;

-- Every night at 02:30 Pakistan time, where Supabase Cron is available. Without it, the Admin screen runs it.
do $cron$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('sukoon-purge-due', '30 21 * * *', 'select public.purge_due()');
  end if;
exception when others then
  raise notice 'Supabase Cron is not on, so accounts are deleted when an admin opens the Admin screen. (%)', sqlerrm;
end $cron$;

-- ───────────── 4. stars (D-81) ─────────────
create table if not exists public.stars (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  target_id  uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, target_id),
  check (user_id <> target_id)
);
alter table public.stars enable row level security;
revoke all on public.stars from anon, authenticated;     -- only through star_person and explore_people

create or replace function public.star_person(p_target uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if coalesce(p_on, false) then
    if p_target = me or not exists (select 1 from public.profiles p where p.id = p_target and p.role = 'seeker') then
      raise exception 'That person cannot be starred.';
    end if;
    insert into public.stars (user_id, target_id) values (me, p_target) on conflict do nothing;
  else
    delete from public.stars s where s.user_id = me and s.target_id = p_target;
  end if;
  return coalesce(p_on, false);
end $$;
revoke all on function public.star_person(uuid, boolean) from public, anon;
grant execute on function public.star_person(uuid, boolean) to authenticated;

-- The people I starred, for the app to mark them. Only my own stars.
create or replace function public.my_stars() returns uuid[]
language sql security definer stable set search_path = '' as $$
  select coalesce(array_agg(s.target_id order by s.created_at), '{}') from public.stars s where s.user_id = (select auth.uid())
$$;
revoke all on function public.my_stars() from public, anon;
grant execute on function public.my_stars() to authenticated;

-- Same columns as before (so older apps keep working); only the order changes.
create or replace function public.explore_people()
returns table (id uuid, handle text, gender text, card jsonb, interested boolean, admires boolean)
language plpgsql security definer stable set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  mine public.profiles;
  day  text := to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM-DD');
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mine from public.profiles x where x.id = me;
  if mine.id is null or mine.role <> 'seeker' or mine.gender is null or not mine.visible then return; end if;
  return query
    select q.id, q.handle, q.gender, q.card, q.interested, q.admires from (
      select p.id, p.handle, p.gender, p.card,
             exists (select 1 from public.interests i where i.from_id = me and i.to_id = p.id and not i.withdrawn) as interested,
             exists (select 1 from public.interests i where i.from_id = p.id and i.to_id = me and not i.withdrawn) as admires
        from public.profiles p
       where p.role = 'seeker' and p.visible and p.gender is not null and p.gender <> mine.gender and p.id <> me
         and not exists (select 1 from public.paths x where least(x.a_id, x.b_id) = least(me, p.id) and greatest(x.a_id, x.b_id) = greatest(me, p.id))
    ) q
     order by q.interested desc, exists (select 1 from public.stars s where s.user_id = me and s.target_id = q.id) desc, q.admires desc, md5(me::text || q.id::text || day), q.id
     limit 60;
end $$;
revoke all on function public.explore_people() from public, anon;
grant execute on function public.explore_people() to authenticated;

insert into public.schema_steps (step, script) values (18, '16_admins_deletion_stars.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 18 is in place: admins can add admins, deletion waits 14 days, long suspensions end in deletion, and people can star.' as result;
