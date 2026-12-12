-- Sukoon, step 21 (v0.9.9): admin roles and approvals (D-89).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 18.
--
-- What it adds:
--   admins.role      'owner'      everything, and the only role that adds, changes or removes admins
--                    'moderator'  an independent moderator: acts at once (suspend, lift, close a case, invitations)
--                    'dependent'  a dependent moderator: proposes an action; it happens only when an owner or an
--                                 independent moderator approves it, and never by the one who proposed it
--                    'viewer'     looks, never acts
--                    Admins already there when this step first runs become owners (they were added by the owner).
--                    make_admin() in the SQL Editor still makes an owner; an admin added in the app starts as a
--                    viewer unless the owner chooses another role.
--   admin_me()                    my own role (the app shows only the buttons it allows; the server checks anyway)
--   admin_add_admin_as(id, role)  the owner adds an admin with a role
--   admin_set_role(user, role)    the owner changes a role
--   admin_remove(user)            the owner removes an admin. There is always at least one owner.
--   admin_proposals                a dependent moderator's proposals: admin_propose(action, target, args, why),
--                    admin_proposals_list(open_only), admin_decide(id, yes, note)
--   admin_log.proposed_by          who proposed an action that someone else approved
-- Rules enforced here (by triggers, so every admin function of 11, 14 and 16 obeys them unchanged):
--   * a viewer cannot write to the log, to invitations or to the pilot settings: every action writes one of those.
--   * a dependent moderator can only propose. The action itself is done by the one who approves it.
--   * only an owner can add, change or remove an admin.

-- ───────────── 1. columns and tables ─────────────
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'admins' and column_name = 'role') then
    alter table public.admins add column role text not null default 'owner';   -- the admins already there: owners
  end if;
end $$;
alter table public.admins alter column role set default 'owner';
alter table public.admins drop constraint if exists admins_role_check;
alter table public.admins add constraint admins_role_check check (role in ('owner', 'moderator', 'dependent', 'viewer'));

alter table public.admin_log add column if not exists proposed_by uuid references public.profiles (id) on delete set null;
alter table public.admin_log drop constraint if exists admin_log_action_check;
alter table public.admin_log add constraint admin_log_action_check
  check (action in ('ban', 'unban', 'resolve_report', 'add_admin', 'purge_suspended',
                    'set_role', 'remove_admin', 'propose', 'approve', 'decline'));

create table if not exists public.admin_proposals (
  id          uuid primary key default gen_random_uuid(),
  proposer_id uuid references public.profiles (id) on delete set null,
  action      text not null check (action in ('ban', 'unban', 'resolve_report', 'invite')),
  target_id   uuid references public.profiles (id) on delete set null,
  args        jsonb not null default '{}'::jsonb check (jsonb_typeof(args) = 'object' and pg_column_size(args) < 4000),
  reason      text not null check (char_length(reason) between 3 and 500),
  created_at  timestamptz not null default now(),
  decided_by  uuid references public.profiles (id) on delete set null,
  decided_at  timestamptz,
  approved    boolean,
  decision    text check (char_length(decision) <= 500),
  outcome     text check (char_length(outcome) <= 200)
);
create index if not exists admin_proposals_open on public.admin_proposals (created_at) where decided_at is null;
alter table public.admin_proposals enable row level security;
revoke all on public.admin_proposals from anon, authenticated;

-- ───────────── 2. helpers ─────────────
create or replace function public._admin_role(p_user uuid) returns text
language sql security definer stable set search_path = '' as $$
  select a.role from public.admins a where a.user_id = p_user
$$;
revoke all on function public._admin_role(uuid) from public, anon, authenticated;

-- Raises unless the caller's role may do this. Nobody signed in (the SQL Editor, Supabase Cron) is not checked.
create or replace function public._admin_may(p_manage boolean default false) returns void
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); r text;
begin
  if me is null then return; end if;
  r := public._admin_role(me);
  if r is null then raise exception 'Only an admin can do this.'; end if;
  if p_manage and r <> 'owner' then raise exception 'Only an owner can add, change or remove admins.'; end if;
  if r = 'viewer' then raise exception 'Your role is viewer: you can look, but not act.'; end if;
  if r = 'dependent' and coalesce(current_setting('sukoon.approved', true), '') <> 'on' then
    raise exception 'Your role needs approval: propose this, and an owner or an independent moderator will decide.';
  end if;
end $$;
revoke all on function public._admin_may(boolean) from public, anon, authenticated;

create or replace function public._guard_admin_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.admin_id is null then return new; end if;     -- automatic (purge_due): no one's role is involved
  if new.action = 'propose' then
    if public._admin_role((select auth.uid())) = 'viewer' then raise exception 'Your role is viewer: you can look, but not act.'; end if;
    return new;
  end if;
  perform public._admin_may(new.action in ('add_admin', 'set_role', 'remove_admin'));
  if coalesce(current_setting('sukoon.proposer', true), '') <> '' then
    new.proposed_by := current_setting('sukoon.proposer', true)::uuid;
  end if;
  return new;
end $$;
revoke all on function public._guard_admin_log() from public, anon, authenticated;
drop trigger if exists admin_log_roles on public.admin_log;
create trigger admin_log_roles before insert on public.admin_log for each row execute function public._guard_admin_log();

create or replace function public._guard_admin_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public._admin_may(false);
  return coalesce(new, old);
end $$;
revoke all on function public._guard_admin_write() from public, anon, authenticated;
drop trigger if exists invites_roles on public.invites;
create trigger invites_roles before insert or update on public.invites for each row
  when (auth.uid() is not null and public._is_admin(auth.uid()))
  execute function public._guard_admin_write();
drop trigger if exists pilot_settings_roles on public.pilot_settings;
create trigger pilot_settings_roles before update on public.pilot_settings for each row
  when (auth.uid() is not null) execute function public._guard_admin_write();

-- An admin added from the app starts with the role chosen by the owner, or as a viewer.
create or replace function public._admin_new_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public._is_admin((select auth.uid())) then          -- added by an admin in the app (make_admin runs in the SQL Editor)
    new.role := coalesce(nullif(current_setting('sukoon.new_role', true), ''), 'viewer');
  end if;
  return new;
end $$;
revoke all on function public._admin_new_role() from public, anon, authenticated;
drop trigger if exists admins_new_role on public.admins;
create trigger admins_new_role before insert on public.admins for each row execute function public._admin_new_role();

-- ───────────── 3. roles ─────────────
create or replace function public.admin_me() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := public._admin();
begin
  return jsonb_build_object('id', me, 'role', public._admin_role(me));
end $$;
revoke all on function public.admin_me() from public, anon;
grant execute on function public.admin_me() to authenticated;

create or replace function public.admin_add_admin_as(p_sign_in text, p_role text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public._admin();
  if p_role is null or p_role not in ('owner', 'moderator', 'dependent', 'viewer') then raise exception 'Choose a role.'; end if;
  perform set_config('sukoon.new_role', p_role, true);
  perform public.admin_add_admin(p_sign_in);         -- 16: checks, and the log (owner only, by the trigger)
  perform set_config('sukoon.new_role', '', true);
  return true;
end $$;
revoke all on function public.admin_add_admin_as(text, text) from public, anon;
grant execute on function public.admin_add_admin_as(text, text) to authenticated;

create or replace function public.admin_set_role(p_user uuid, p_role text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); was text := public._admin_role(p_user);
begin
  if was is null then raise exception 'This person is not an admin.'; end if;
  if p_role is null or p_role not in ('owner', 'moderator', 'dependent', 'viewer') then raise exception 'Choose a role.'; end if;
  if was = p_role then return true; end if;
  if was = 'owner' and (select count(*) from public.admins a where a.role = 'owner') <= 1 then
    raise exception 'There must always be at least one owner.';
  end if;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'set_role', p_user, was || ' → ' || p_role);
  update public.admins set role = p_role where user_id = p_user;
  return true;
end $$;
revoke all on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.admin_set_role(uuid, text) to authenticated;

create or replace function public.admin_remove(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); was text := public._admin_role(p_user);
begin
  if was is null then raise exception 'This person is not an admin.'; end if;
  if was = 'owner' and (select count(*) from public.admins a where a.role = 'owner') <= 1 then
    raise exception 'There must always be at least one owner.';
  end if;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'remove_admin', p_user, was);
  delete from public.admins where user_id = p_user;
  return true;
end $$;
revoke all on function public.admin_remove(uuid) from public, anon;
grant execute on function public.admin_remove(uuid) to authenticated;

-- 18's list, with each admin's role.
create or replace function public.admin_list() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(public._who(a.user_id) || jsonb_build_object('added_at', a.added_at, 'role', a.role)
                     order by case a.role when 'owner' then 0 when 'moderator' then 1 when 'dependent' then 2 else 3 end, a.added_at)
                     from public.admins a), '[]'::jsonb);
end $$;
revoke all on function public.admin_list() from public, anon;
grant execute on function public.admin_list() to authenticated;

-- ───────────── 4. proposals and approvals ─────────────
create or replace function public.admin_propose(p_action text, p_target uuid, p_args jsonb, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); why text := btrim(coalesce(p_reason, '')); a jsonb := coalesce(p_args, '{}'::jsonb); pid uuid;
begin
  if public._admin_role(me) <> 'dependent' then raise exception 'Only a dependent moderator proposes. Your role acts directly.'; end if;
  if p_action is null or p_action not in ('ban', 'unban', 'resolve_report', 'invite') then raise exception 'That action cannot be proposed.'; end if;
  if jsonb_typeof(a) <> 'object' then raise exception 'That proposal is not complete.'; end if;
  if char_length(why) < 3 or char_length(why) > 500 then raise exception 'Write a short reason (3 to 500 characters).'; end if;
  if p_action in ('ban', 'unban') and (p_target is null or not exists (select 1 from public.profiles p where p.id = p_target)) then
    raise exception 'No such person.';
  end if;
  if p_target = me then raise exception 'You cannot propose an action about yourself.'; end if;
  if p_action = 'resolve_report' and not exists (select 1 from public.reports r where r.id = (a->>'report')::uuid and r.resolved_at is null) then
    raise exception 'That report is not open.';
  end if;
  if exists (select 1 from public.admin_proposals x where x.decided_at is null and x.action = p_action
               and x.target_id is not distinct from p_target and x.args = a) then
    raise exception 'The same proposal is already waiting.';
  end if;
  insert into public.admin_proposals (proposer_id, action, target_id, args, reason) values (me, p_action, p_target, a, why) returning id into pid;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'propose', p_target, p_action || ': ' || why);
  return pid;
end $$;
revoke all on function public.admin_propose(text, uuid, jsonb, text) from public, anon;
grant execute on function public.admin_propose(text, uuid, jsonb, text) to authenticated;

create or replace function public.admin_proposals_list(p_open_only boolean default true) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', x.id, 'action', x.action, 'args', x.args, 'reason', x.reason, 'created_at', x.created_at,
      'proposer', public._who(x.proposer_id), 'target', public._who(x.target_id),
      'decided_at', x.decided_at, 'approved', x.approved, 'decision', x.decision, 'outcome', x.outcome,
      'decider', public._who(x.decided_by)) order by x.created_at desc)
    from public.admin_proposals x where not coalesce(p_open_only, true) or x.decided_at is null), '[]'::jsonb);
end $$;
revoke all on function public.admin_proposals_list(boolean) from public, anon;
grant execute on function public.admin_proposals_list(boolean) to authenticated;

-- An owner or an independent moderator approves (the action happens now, in their name, with the proposer
-- recorded) or declines. Never the one who proposed it.
create or replace function public.admin_decide(p_id uuid, p_yes boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); x public.admin_proposals; n text := nullif(btrim(coalesce(p_note, '')), ''); res text;
begin
  if public._admin_role(me) not in ('owner', 'moderator') then raise exception 'Only an owner or an independent moderator decides on proposals.'; end if;
  select * into x from public.admin_proposals p where p.id = p_id for update;
  if x.id is null then raise exception 'No such proposal.'; end if;
  if x.decided_at is not null then raise exception 'This proposal has already been decided.'; end if;
  if x.proposer_id = me then raise exception 'You cannot decide on your own proposal.'; end if;
  if char_length(n) > 500 then raise exception 'Keep the note under 500 characters.'; end if;
  if coalesce(p_yes, false) then
    perform set_config('sukoon.proposer', coalesce(x.proposer_id::text, ''), true);
    if x.action = 'ban' then perform public.admin_ban(x.target_id, x.reason); res := 'suspended';
    elsif x.action = 'unban' then perform public.admin_unban(x.target_id); res := 'suspension lifted';
    elsif x.action = 'resolve_report' then perform public.admin_resolve_report((x.args->>'report')::uuid, coalesce(x.args->>'note', x.reason)); res := 'case closed';
    elsif x.action = 'invite' then res := 'code ' || public.admin_create_invite(greatest(1, least(500, coalesce((x.args->>'uses')::int, 1))), x.args->>'note');
    end if;
    perform set_config('sukoon.proposer', '', true);
  end if;
  update public.admin_proposals set decided_by = me, decided_at = now(), approved = coalesce(p_yes, false), decision = n, outcome = res where id = x.id;
  insert into public.admin_log (admin_id, action, target_id, note, proposed_by)
    values (me, case when p_yes then 'approve' else 'decline' end, x.target_id, x.action || coalesce(': ' || n, ''), x.proposer_id);
  return jsonb_build_object('approved', coalesce(p_yes, false), 'outcome', res);
end $$;
revoke all on function public.admin_decide(uuid, boolean, text) from public, anon;
grant execute on function public.admin_decide(uuid, boolean, text) to authenticated;

-- 11's log, with who proposed an approved action.
create or replace function public.admin_actions() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('at', l.at, 'action', l.action, 'note', l.note,
             'admin', (select public._sign_in_id(l.admin_id)), 'target', public._who(l.target_id),
             'proposed_by', (select public._sign_in_id(l.proposed_by))) as x
    from public.admin_log l order by l.id desc limit 200) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_actions() from public, anon;
grant execute on function public.admin_actions() to authenticated;

insert into public.schema_steps (step, script) values (21, '19_admin_roles.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 21 is in place: admins have roles (owner, independent moderator, dependent moderator, viewer), and proposals wait for approval.' as result;
