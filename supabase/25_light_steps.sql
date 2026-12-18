-- Sukoon, step 27 (v0.13.0, D-102): Explore opens step by step, with the seven lights.
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 24. If you ever run 03, 08, 15, 16 or 23 again, run this file again after it.
--
-- What a person may do in Explore, by the number of lights they have lit (owner, 18 Dec 2026):
--   after light 1   see other people in Explore and star them (without being visible themselves)
--   after light 3   appear in Explore ("Visible in Explore"), receive interest, and ANSWER interest
--   after light 7   send interest first: the full Explore
-- When someone who has not lit all seven answers an interest, it is mutual but WAITING: no shared path yet.
-- The shared path opens by itself when both have lit all seven. Until then either may withdraw.
--
-- What it adds:
--   profiles.lights       how many lights this person has lit (0 to 7). Told by the app; it only goes up
--   profiles.unlock_all   "Unlock everything" is on. Counts only for admins and testers
--   testers               people an admin marked as testers (they may use "Unlock everything")
--   light_settings        one switch: the step-by-step gate is on (the local test database turns it off for older walks)
--   set_my_lights(n), set_unlock_all(on), my_access()     for the app
--   admin_set_tester(user, on), admin_lights(user), admin_testers()   for the Admin screen
--   explore_list()        Explore: now also for people who are not visible, and with each person's number of lights
--   explore_people()      the same list without the number, for older apps
--   express_interest()    the steps above; a mutual interest that waits; push 'waiting'
--   star_person()         after light 1
--   my_notices()          adds "waiting": it is mutual, and the shared path opens when both lit all seven
-- Rules enforced here:
--   * nobody appears in Explore, or receives interest, before light 3
--   * nobody sends interest first before light 7
--   * a shared path is created only when both have lit all seven
--   * the server cannot read a person's lessons (they are locked with the password on the phone), so it trusts
--     the number the app sends. That number never goes down.

do $$ begin
  if to_regclass('public.schema_steps') is null or not exists (select 1 from public.schema_steps where step = 26) then
    raise exception 'Step 26 is missing. Run 24_storage_limits.sql first, then run this file again.';
  end if;
end $$;

-- ───────────── 1. tables and columns ─────────────
alter table public.profiles add column if not exists lights int not null default 0;
alter table public.profiles drop constraint if exists profiles_lights_range;
alter table public.profiles add constraint profiles_lights_range check (lights between 0 and 7);
alter table public.profiles add column if not exists unlock_all boolean not null default false;
-- Not in the list of columns a person may change directly: only set_my_lights and set_unlock_all change them.

create table if not exists public.testers (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  added_by   uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.testers enable row level security;
revoke all on public.testers from anon, authenticated;

create table if not exists public.light_settings (
  id   boolean primary key default true check (id),
  gate boolean not null default true
);
insert into public.light_settings (id) values (true) on conflict do nothing;
alter table public.light_settings enable row level security;
revoke all on public.light_settings from anon, authenticated;

alter table public.admin_log drop constraint if exists admin_log_action_check;
alter table public.admin_log add constraint admin_log_action_check
  check (action in ('ban', 'unban', 'resolve_report', 'add_admin', 'purge_suspended',
                    'set_role', 'remove_admin', 'propose', 'approve', 'decline', 'warn', 'suspension_ended', 'read_messages',
                    'answer_appeal', 'remove_photo', 'set_tester'));

alter table public.push_outbox drop constraint if exists push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('interest', 'mutual', 'further', 'wali_approved', 'families', 'message', 'wali_request', 'wali_news', 'warning', 'suspended', 'note', 'waiting'));
-- 23's push_text, with "waiting". It names nobody.
create or replace function public.push_text(p_kind text)
returns jsonb
language sql immutable set search_path = '' as $$
  select case p_kind
    when 'message'       then jsonb_build_object('title', 'Sukoon', 'body', 'Someone messaged you')
    when 'interest'      then jsonb_build_object('title', 'Sukoon', 'body', 'Someone is interested in you')
    when 'mutual'        then jsonb_build_object('title', 'Sukoon', 'body', 'You have a new mutual interest')
    when 'waiting'       then jsonb_build_object('title', 'Sukoon', 'body', 'You have a new mutual interest')
    when 'further'       then jsonb_build_object('title', 'Sukoon', 'body', 'There is news on one of your shared paths')
    when 'wali_approved' then jsonb_build_object('title', 'Sukoon', 'body', 'Your wali has answered')
    when 'families'      then jsonb_build_object('title', 'Sukoon', 'body', 'There is news on one of your shared paths')
    when 'wali_request'  then jsonb_build_object('title', 'Sukoon', 'body', 'You have a new request')
    when 'wali_news'     then jsonb_build_object('title', 'Sukoon', 'body', 'There is news about the person you stand beside')
    when 'warning'       then jsonb_build_object('title', 'Sukoon', 'body', 'You got a warning')
    when 'suspended'     then jsonb_build_object('title', 'Sukoon', 'body', 'Your account is suspended temporarily')
    when 'note'          then jsonb_build_object('title', 'Sukoon', 'body', 'You have a message from Sukoon')
  end
$$;
revoke all on function public.push_text(text) from public, anon, authenticated;

-- ───────────── 2. helpers (not callable from the app) ─────────────
create or replace function public._light_gate() returns boolean
language sql security definer stable set search_path = '' as $$
  select coalesce((select s.gate from public.light_settings s where s.id), true)
$$;
revoke all on function public._light_gate() from public, anon, authenticated;

create or replace function public._may_unlock(p_user uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select public._is_admin(p_user) or exists (select 1 from public.testers t where t.user_id = p_user)
$$;
revoke all on function public._may_unlock(uuid) from public, anon, authenticated;

-- The number of lights that counts: 7 with the gate off, or for an admin or tester with "Unlock everything" on.
create or replace function public._lights_of(p_user uuid) returns int
language sql security definer stable set search_path = '' as $$
  select case when not public._light_gate() then 7
              when p.unlock_all and public._may_unlock(p.id) then 7
              else p.lights end
    from public.profiles p where p.id = p_user
$$;
revoke all on function public._lights_of(uuid) from public, anon, authenticated;

-- A person creating their own row starts with no lights and nothing unlocked, and not visible yet.
create or replace function public._guard_profile_lights() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.lights := 0; new.unlock_all := false; new.visible := false;   -- the app never creates its row visible
    end if;
  end if;
  return new;
end $$;
revoke all on function public._guard_profile_lights() from public, anon, authenticated;
drop trigger if exists profiles_lights_insert on public.profiles;
create trigger profiles_lights_insert before insert on public.profiles for each row execute function public._guard_profile_lights();

-- Appearing in Explore waits for light 3.
create or replace function public._guard_visible_lights() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'seeker' and coalesce(public._lights_of(new.id), 0) < 3 then
    raise exception 'You can appear in Explore after your third light.';
  end if;
  return new;
end $$;
revoke all on function public._guard_visible_lights() from public, anon, authenticated;
drop trigger if exists profiles_visible_lights on public.profiles;
create trigger profiles_visible_lights before update of visible on public.profiles
  for each row when (new.visible and not old.visible) execute function public._guard_visible_lights();

-- Mutual interests of this person that wait for the lessons: open each shared path once both have lit all seven.
create or replace function public._open_waiting(p_user uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  if coalesce(public._lights_of(p_user), 0) < 7 then return 0; end if;
  for r in
    select i.to_id as other,
           case when i.created_at <= j.created_at then p_user else i.to_id end as first_one
      from public.interests i
      join public.interests j on j.from_id = i.to_id and j.to_id = i.from_id and not j.withdrawn
     where i.from_id = p_user and not i.withdrawn
       and not exists (select 1 from public.paths x where least(x.a_id, x.b_id) = least(p_user, i.to_id) and greatest(x.a_id, x.b_id) = greatest(p_user, i.to_id))
  loop
    if coalesce(public._lights_of(r.other), 0) < 7 then continue; end if;
    perform pg_advisory_xact_lock(hashtextextended(least(p_user, r.other)::text || greatest(p_user, r.other)::text, 0));
    if exists (select 1 from public.paths x where least(x.a_id, x.b_id) = least(p_user, r.other) and greatest(x.a_id, x.b_id) = greatest(p_user, r.other)) then continue; end if;
    insert into public.paths (a_id, b_id) values (r.first_one, case when r.first_one = p_user then r.other else p_user end);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public._open_waiting(uuid) from public, anon, authenticated;

-- ───────────── 3. what the app may ask ─────────────
create or replace function public.my_access() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); p public.profiles; eff int;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into p from public.profiles x where x.id = me;
  eff := coalesce(public._lights_of(me), 0);
  return jsonb_build_object(
    'lights', coalesce(p.lights, 0), 'counted', eff,
    'unlock_all', coalesce(p.unlock_all, false) and public._may_unlock(me),
    'may_unlock', public._may_unlock(me), 'tester', exists (select 1 from public.testers t where t.user_id = me),
    'gate', public._light_gate(),
    'browse', eff >= 1, 'appear', eff >= 3, 'answer', eff >= 3, 'express', eff >= 7);
end $$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;

-- The app tells the server how many lights are lit on the phone. The number only goes up.
create or replace function public.set_my_lights(p_n int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_n is null or p_n < 0 or p_n > 7 then raise exception 'The number of lights is between 0 and 7.'; end if;
  update public.profiles p set lights = greatest(p.lights, p_n) where p.id = me and p.role = 'seeker' and p.lights < p_n;
  perform public._open_waiting(me);
  return public.my_access();
end $$;
revoke all on function public.set_my_lights(int) from public, anon;
grant execute on function public.set_my_lights(int) to authenticated;

-- "Unlock everything": only an admin or a tester may switch it on.
create or replace function public.set_unlock_all(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if coalesce(p_on, false) and not public._may_unlock(me) then
    raise exception 'Only admins and testers can unlock everything.';
  end if;
  update public.profiles p set unlock_all = coalesce(p_on, false) where p.id = me;
  perform public._open_waiting(me);
  return public.my_access();
end $$;
revoke all on function public.set_unlock_all(boolean) from public, anon;
grant execute on function public.set_unlock_all(boolean) to authenticated;

-- ───────────── 4. testers (the Admin screen) ─────────────
create or replace function public.admin_set_tester(p_user uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin();
begin
  if not exists (select 1 from public.profiles p where p.id = p_user and p.role = 'seeker') then
    raise exception 'Only a seeker can be a tester.';
  end if;
  if coalesce(p_on, false) then
    insert into public.testers (user_id, added_by) values (p_user, me) on conflict do nothing;
  else
    delete from public.testers t where t.user_id = p_user;
    if not public._is_admin(p_user) then update public.profiles p set unlock_all = false where p.id = p_user; end if;
  end if;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'set_tester', p_user, case when coalesce(p_on, false) then 'tester' else 'not a tester' end);
  return coalesce(p_on, false);
end $$;
revoke all on function public.admin_set_tester(uuid, boolean) from public, anon;
grant execute on function public.admin_set_tester(uuid, boolean) to authenticated;

create or replace function public.admin_lights(p_user uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare p public.profiles;
begin
  perform public._admin();
  select * into p from public.profiles x where x.id = p_user;
  if p.id is null then return null; end if;
  return jsonb_build_object('lights', p.lights, 'counted', public._lights_of(p.id), 'unlock_all', p.unlock_all and public._may_unlock(p.id),
    'tester', exists (select 1 from public.testers t where t.user_id = p.id), 'admin', public._is_admin(p.id));
end $$;
revoke all on function public.admin_lights(uuid) from public, anon;
grant execute on function public.admin_lights(uuid) to authenticated;

create or replace function public.admin_testers() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(public._who(t.user_id) || jsonb_build_object('since', t.created_at, 'lights', p.lights, 'unlock_all', p.unlock_all)
                                    order by t.created_at desc)
                     from public.testers t join public.profiles p on p.id = t.user_id), '[]'::jsonb);
end $$;
revoke all on function public.admin_testers() from public, anon;
grant execute on function public.admin_testers() to authenticated;

-- ───────────── 5. Explore ─────────────
-- 16's explore_people, with two changes: I may look after my first light, visible or not; I see only people who
-- are visible and have lit at least three lights. Each person comes with the number of lights they have lit.
-- A new name, because the columns changed; explore_people() (for older apps) gives the same list without them.
create or replace function public.explore_list()
returns table (id uuid, handle text, gender text, card jsonb, interested boolean, admires boolean, lights int)
language plpgsql security definer stable set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  mine public.profiles;
  day  text := to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM-DD');
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mine from public.profiles x where x.id = me;
  if mine.id is null or mine.role <> 'seeker' or mine.gender is null then return; end if;
  if coalesce(public._lights_of(me), 0) < 1 then return; end if;
  return query
    select q.id, q.handle, q.gender, q.card, q.interested, q.admires, q.lights from (
      select p.id, p.handle, p.gender, p.card, public._lights_of(p.id) as lights,
             exists (select 1 from public.interests i where i.from_id = me and i.to_id = p.id and not i.withdrawn) as interested,
             exists (select 1 from public.interests i where i.from_id = p.id and i.to_id = me and not i.withdrawn) as admires
        from public.profiles p
       where p.role = 'seeker' and p.visible and p.gender is not null and p.gender <> mine.gender and p.id <> me
         and not exists (select 1 from public.paths x where least(x.a_id, x.b_id) = least(me, p.id) and greatest(x.a_id, x.b_id) = greatest(me, p.id))
    ) q
     where q.lights >= 3
     order by q.interested desc, exists (select 1 from public.stars s where s.user_id = me and s.target_id = q.id) desc, q.admires desc, md5(me::text || q.id::text || day), q.id
     limit 60;
end $$;
revoke all on function public.explore_list() from public, anon;
grant execute on function public.explore_list() to authenticated;

create or replace function public.explore_people()
returns table (id uuid, handle text, gender text, card jsonb, interested boolean, admires boolean)
language sql security definer stable set search_path = '' as $$
  select e.id, e.handle, e.gender, e.card, e.interested, e.admires from public.explore_list() e
$$;
revoke all on function public.explore_people() from public, anon;
grant execute on function public.explore_people() to authenticated;

-- 16's star_person: after the first light.
create or replace function public.star_person(p_target uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if coalesce(p_on, false) then
    if coalesce(public._lights_of(me), 0) < 1 then raise exception 'Explore opens after your first light.'; end if;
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

-- 03's express_interest with the steps of the lights. Returns { mutual, path_id } as before, and { mutual, waiting }
-- when it is mutual but one of the two has not lit all seven yet.
create or replace function public.express_interest(p_to uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me     uuid := (select auth.uid());
  mine   public.profiles;
  theirs public.profiles;
  pid    uuid;
  recent int;
  prior  public.interests;
  mylit  int;
  answer boolean;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mine   from public.profiles x where x.id = me;
  select * into theirs from public.profiles x where x.id = p_to;
  if mine.id is null or mine.role <> 'seeker' then raise exception 'Only a seeker can do this.'; end if;
  mylit := coalesce(public._lights_of(me), 0);
  answer := exists (select 1 from public.interests i where i.from_id = p_to and i.to_id = me and not i.withdrawn);
  if mylit < 3 then
    raise exception 'Interest opens after your third light.';
  elsif mylit < 7 and not answer then
    raise exception 'You can send interest first after all seven lights. Until then you can answer someone who is interested in you.';
  end if;
  if not mine.visible then
    raise exception 'Switch on “Visible in Explore” (Me) before you ask to be introduced.';
  end if;
  if theirs.id is null or theirs.id = me or theirs.role <> 'seeker' or not theirs.visible
     or theirs.gender is null or mine.gender is null or theirs.gender = mine.gender
     or coalesce(public._lights_of(p_to), 0) < 3 then
    raise exception 'That person is not available.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(least(me, p_to)::text || greatest(me, p_to)::text, 0));
  select p.id into pid from public.paths p where least(p.a_id, p.b_id) = least(me, p_to) and greatest(p.a_id, p.b_id) = greatest(me, p_to);
  if pid is not null then raise exception 'You already have an introduction with this person.'; end if;
  select * into prior from public.interests i where i.from_id = me and i.to_id = p_to;
  if prior.from_id is not null and not prior.withdrawn then
    return jsonb_build_object('mutual', answer, 'waiting', answer);
  elsif prior.from_id is not null then
    update public.interests i set withdrawn = false where i.from_id = me and i.to_id = p_to;
  else
    select count(*) into recent from public.interests i where i.from_id = me and i.created_at > now() - interval '24 hours';
    if recent >= 5 then raise exception 'That is enough introductions for today. Come back tomorrow.'; end if;
    insert into public.interests (from_id, to_id) values (me, p_to);
  end if;
  if answer then
    if mylit >= 7 and coalesce(public._lights_of(p_to), 0) >= 7 then
      insert into public.paths (a_id, b_id) values (p_to, me) returning id into pid;
      return jsonb_build_object('mutual', true, 'path_id', pid);
    end if;
    perform public._push(p_to, 'waiting');
    return jsonb_build_object('mutual', true, 'waiting', true);
  end if;
  return jsonb_build_object('mutual', false);
end $$;
revoke all on function public.express_interest(uuid) from public, anon;
grant execute on function public.express_interest(uuid) to authenticated;

-- ───────────── 6. notices ─────────────
-- 08's my_notices, with "waiting" (mutual, no shared path yet). An interest I already answered is "waiting", not "interest".
create or replace function public.my_notices()
returns table (kind text, peer uuid, handle text, at timestamptz)
language sql security definer stable set search_path = '' as $$
  with me as (select (select auth.uid()) as id),
  mine as (
    select p.*, case when p.a_id = me.id then p.b_id else p.a_id end as other
      from public.paths p, me where me.id in (p.a_id, p.b_id)
  ),
  ev as (
    select 'interest'::text as kind, null::uuid as peer, i.created_at as at
      from public.interests i, me
     where i.to_id = me.id and not i.withdrawn
       and not exists (select 1 from public.interests j where j.from_id = me.id and j.to_id = i.from_id and not j.withdrawn)
       and not exists (select 1 from public.paths p where least(p.a_id, p.b_id) = least(i.from_id, i.to_id)
                                                     and greatest(p.a_id, p.b_id) = greatest(i.from_id, i.to_id))
    union all
    select 'waiting', i.from_id, greatest(i.created_at, j.created_at)
      from public.interests i join public.interests j on j.from_id = i.to_id and j.to_id = i.from_id and not j.withdrawn, me
     where i.to_id = me.id and not i.withdrawn
       and not exists (select 1 from public.paths p where least(p.a_id, p.b_id) = least(i.from_id, i.to_id)
                                                     and greatest(p.a_id, p.b_id) = greatest(i.from_id, i.to_id))
    union all
    select 'mutual', m.other, m.created_at from mine m where m.status = 'open'
    union all
    select 'further', m.other, (select max(c.chosen_at) from public.path_choices c where c.path_id = m.id)
      from mine m where m.status = 'open'
       and (select count(*) from public.path_choices c where c.path_id = m.id and c.further) = 2
    union all
    select 'wali_approved', m.other, r.answered_at
      from mine m join public.wali_requests r on r.ref = m.id::text, me
     where r.seeker_id = me.id and r.status = 'approved' and m.status = 'open'
    union all
    select 'families', m.other, c.families_at
      from mine m join public.conversations c on c.path_id = m.id where c.families_at is not null
    union all
    select 'message', m.other, (select max(x.created_at) from public.messages x, me
                                  where x.path_id = m.id and x.author_id <> me.id and x.deleted_at is null)
      from mine m join public.conversations c on c.path_id = m.id where c.ended_at is null
    union all
    select 'ended', m.other, c.ended_at
      from mine m join public.conversations c on c.path_id = m.id, me
     where c.ended_at is not null and c.ended_by is not null and c.ended_by <> me.id
  )
  select ev.kind, ev.peer, pr.handle, ev.at
    from ev left join public.profiles pr on pr.id = ev.peer
   where ev.at is not null and ev.at > now() - interval '30 days'
   order by ev.at desc
   limit 50
$$;
revoke all on function public.my_notices() from public, anon;
grant execute on function public.my_notices() to authenticated;

insert into public.schema_steps (step, script) values (27, '25_light_steps.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 27 is in place: Explore opens step by step with the seven lights (look after 1, appear after 3, send interest after 7).' as result;
