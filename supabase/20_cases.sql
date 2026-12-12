-- Sukoon, step 22 (v0.10.0): cases, warnings and suspensions for some days (D-90).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 19.
--
-- What it adds:
--   profiles.banned_until   the end of a suspension for some days. Empty means "until lifted" (the old kind).
--   admin_suspend(user, reason, days)   suspend for 1 to 365 days, or with no days until lifted.
--                    A suspension for some days ends by itself: the person can sign in again on that day
--                    (Supabase lets them in) and the database stops treating them as suspended at the same moment.
--                    Only a suspension until lifted leads to deletion after 30 days (D-77, D-82).
--   warnings         a written warning from an admin to one person. The person reads it in the app as
--                    "A message from Sukoon", and gets a notification that names nobody.
--   admin_warn(user, message, report)   warn the reporter or the reported person (or anyone)
--   my_warnings(), seen_warning(id)     what the app asks after sign-in
--   admin_reports()  now gives, for both people in a case, their history: earlier warnings, suspensions and reports,
--                    and the warnings already given in this case
--   admin_person()   also gives warnings and suspensions
--   proposals        a dependent moderator can also propose a warning or a suspension for some days
-- Rules enforced here:
--   * only an owner, an independent moderator, or an approved proposal can warn or suspend (the triggers of step 21).
--   * an admin cannot be warned or suspended; nobody can warn or suspend themselves.
--   * the warned person never learns who reported them or which admin wrote; the notification says only
--     "You have a message from Sukoon".

-- ───────────── 1. suspensions that end by themselves ─────────────
alter table public.profiles add column if not exists banned_until timestamptz;

-- A new suspension (or a lifted one) clears an old end date, unless the same update sets a new one.
create or replace function public._ban_until_reset() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.banned_until is not distinct from old.banned_until then new.banned_until := null; end if;
  return new;
end $$;
revoke all on function public._ban_until_reset() from public, anon, authenticated;
drop trigger if exists profiles_ban_until on public.profiles;
create trigger profiles_ban_until before update of banned_at on public.profiles for each row
  when (new.banned_at is distinct from old.banned_at) execute function public._ban_until_reset();

-- Suspended now: suspended, and the end date (if any) has not come.
create or replace function public._banned(p_user uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_user and p.banned_at is not null
                   and (p.banned_until is null or p.banned_until > now()))
$$;
revoke all on function public._banned(uuid) from public, anon, authenticated;

create or replace function public._who(p_user uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select case when p.id is null then null else jsonb_build_object(
    'id', p.id, 'sign_in', public._sign_in_id(p.id), 'handle', p.handle, 'role', p.role,
    'banned', public._banned(p.id), 'banned_until', case when public._banned(p.id) then p.banned_until end,
    'admin', public._is_admin(p.id)) end
  from (select 1) one left join public.profiles p on p.id = p_user
$$;
revoke all on function public._who(uuid) from public, anon, authenticated;

-- The log knows warnings, and suspensions that ended by themselves.
alter table public.admin_log drop constraint if exists admin_log_action_check;
alter table public.admin_log add constraint admin_log_action_check
  check (action in ('ban', 'unban', 'resolve_report', 'add_admin', 'purge_suspended',
                    'set_role', 'remove_admin', 'propose', 'approve', 'decline', 'warn', 'suspension_ended'));

create or replace function public.admin_suspend(p_user uuid, p_reason text, p_days int default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); till timestamptz;
begin
  if p_days is not null and (p_days < 1 or p_days > 365) then raise exception 'Choose 1 to 365 days, or until lifted.'; end if;
  perform public.admin_ban(p_user, p_reason);          -- 11: every check, the log, and everything comes to rest
  if p_days is not null then
    till := now() + make_interval(days => p_days);
    update public.profiles set banned_until = till where id = p_user;
    update auth.users set banned_until = till where id = p_user;
    update public.admin_log l set note = left(l.note, 470) || ' (for ' || p_days || case when p_days = 1 then ' day)' else ' days)' end
     where l.id = (select max(z.id) from public.admin_log z where z.action = 'ban' and z.target_id = p_user);
  end if;
  return true;
end $$;
revoke all on function public.admin_suspend(uuid, text, int) from public, anon;
grant execute on function public.admin_suspend(uuid, text, int) to authenticated;

-- 11's counts, with only the suspensions that are still running.
create or replace function public.admin_overview() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return jsonb_build_object(
    'open_reports', (select count(*) from public.reports r where r.resolved_at is null),
    'no_wali',      (select count(*) from public.no_wali_declarations),
    'banned',       (select count(*) from public.profiles p where public._banned(p.id)),
    'seekers',      (select count(*) from public.profiles p where p.role = 'seeker'),
    'walis',        (select count(*) from public.profiles p where p.role = 'wali'),
    'visible',      (select count(*) from public.profiles p where p.visible),
    'conversations',(select count(*) from public.conversations c where c.ended_at is null));
end $$;
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- 16's list: suspended now, with the end date, or the deletion date for a suspension until lifted.
create or replace function public.admin_banned() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(public._who(p.id) || jsonb_build_object('banned_at', p.banned_at, 'ban_reason', p.ban_reason,
      'banned_until', p.banned_until, 'purge_at', case when p.banned_until is null then p.banned_at + interval '30 days' end)
      order by p.banned_at desc)
    from public.profiles p where public._banned(p.id)), '[]'::jsonb);
end $$;
revoke all on function public.admin_banned() from public, anon;
grant execute on function public.admin_banned() to authenticated;

-- 16's purge_due: first it ends the suspensions whose days are over (with a line in the log), then it deletes
-- only accounts suspended until lifted for 30 days, and accounts whose 14 days after asking are over.
create or replace function public.purge_due() returns int
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n int := 0; r record;
begin
  if me is not null and not public._is_admin(me) then raise exception 'Only an admin can do this.'; end if;
  for r in select p.id from public.profiles p where p.banned_at is not null and p.banned_until is not null and p.banned_until <= now()
  loop
    update public.profiles set banned_at = null, ban_reason = null, banned_until = null where id = r.id;
    update auth.users set banned_until = null where id = r.id and banned_until <= now();
    insert into public.admin_log (admin_id, action, target_id, note) values (null, 'suspension_ended', r.id, 'the days were over');
  end loop;
  for r in select p.id, p.handle, p.banned_at, p.banned_until, p.delete_after from public.profiles p
            where (p.banned_at is not null and p.banned_until is null and p.banned_at <= now() - interval '30 days')
               or (p.delete_after is not null and p.delete_after <= now())
  loop
    if r.banned_at is not null and r.banned_until is null and r.banned_at <= now() - interval '30 days' then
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

-- ───────────── 2. warnings ─────────────
create table if not exists public.warnings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  admin_id   uuid references public.profiles (id) on delete set null,
  report_id  uuid references public.reports (id) on delete set null,
  message    text not null check (char_length(message) between 3 and 1000),
  created_at timestamptz not null default now(),
  seen_at    timestamptz
);
create index if not exists warnings_user on public.warnings (user_id, created_at desc);
alter table public.warnings enable row level security;
revoke all on public.warnings from anon, authenticated;

-- The notification for a warning: fixed words, naming nobody.
alter table public.push_outbox drop constraint if exists push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('interest', 'mutual', 'further', 'wali_approved', 'families', 'message', 'wali_request', 'wali_news', 'warning'));
create or replace function public.push_text(p_kind text)
returns jsonb
language sql immutable set search_path = '' as $$
  select case p_kind
    when 'message'       then jsonb_build_object('title', 'Sukoon', 'body', 'Someone messaged you')
    when 'interest'      then jsonb_build_object('title', 'Sukoon', 'body', 'Someone is interested in you')
    when 'mutual'        then jsonb_build_object('title', 'Sukoon', 'body', 'You have a new mutual interest')
    when 'further'       then jsonb_build_object('title', 'Sukoon', 'body', 'There is news on one of your shared paths')
    when 'wali_approved' then jsonb_build_object('title', 'Sukoon', 'body', 'Your wali has answered')
    when 'families'      then jsonb_build_object('title', 'Sukoon', 'body', 'There is news on one of your shared paths')
    when 'wali_request'  then jsonb_build_object('title', 'Sukoon', 'body', 'You have a new request')
    when 'wali_news'     then jsonb_build_object('title', 'Sukoon', 'body', 'There is news about the person you stand beside')
    when 'warning'       then jsonb_build_object('title', 'Sukoon', 'body', 'You have a message from Sukoon')
  end
$$;
revoke all on function public.push_text(text) from public, anon, authenticated;

create or replace function public.admin_warn(p_user uuid, p_message text, p_report uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); msg text := btrim(coalesce(p_message, '')); wid uuid;
begin
  if p_user = me then raise exception 'You cannot warn yourself.'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_user) then raise exception 'No such person.'; end if;
  if public._is_admin(p_user) then raise exception 'An admin cannot be warned here.'; end if;
  if char_length(msg) < 3 or char_length(msg) > 1000 then raise exception 'Write the warning (3 to 1000 characters). The person will read it.'; end if;
  if p_report is not null and not exists (select 1 from public.reports r where r.id = p_report and p_user in (r.reporter_id, r.reported_id)) then
    raise exception 'This person is not part of that case.';
  end if;
  -- The log first: its trigger refuses a viewer, and a dependent moderator without an approval.
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'warn', p_user, left(msg, 500));
  insert into public.warnings (user_id, admin_id, report_id, message) values (p_user, me, p_report, msg) returning id into wid;
  perform public._push(p_user, 'warning');
  return wid;
end $$;
revoke all on function public.admin_warn(uuid, text, uuid) from public, anon;
grant execute on function public.admin_warn(uuid, text, uuid) to authenticated;

-- The person's own warnings: the words and the day. Never who reported, nor which admin wrote.
create or replace function public.my_warnings() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'message', w.message, 'created_at', w.created_at, 'seen_at', w.seen_at)
                     order by w.created_at desc)
                     from (select * from public.warnings x where x.user_id = me order by x.created_at desc limit 50) w), '[]'::jsonb);
end $$;
revoke all on function public.my_warnings() from public, anon;
grant execute on function public.my_warnings() to authenticated;

create or replace function public.seen_warning(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  update public.warnings set seen_at = coalesce(seen_at, now()) where id = p_id and user_id = me;
  return found;
end $$;
revoke all on function public.seen_warning(uuid) from public, anon;
grant execute on function public.seen_warning(uuid) to authenticated;

-- ───────────── 3. a person's history, for cases and People ─────────────
create or replace function public._history(p_user uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select case when p_user is null then null else jsonb_build_object(
    'warnings',        (select count(*) from public.warnings w where w.user_id = p_user),
    'suspensions',     (select count(*) from public.admin_log l where l.action = 'ban' and l.target_id = p_user),
    'reports_against', (select count(*) from public.reports r where r.reported_id = p_user),
    'reports_made',    (select count(*) from public.reports r where r.reporter_id = p_user),
    'last_warning',    (select max(w.created_at) from public.warnings w where w.user_id = p_user)) end
$$;
revoke all on function public._history(uuid) from public, anon, authenticated;

create or replace function public.admin_reports(p_open_only boolean default true) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
    select jsonb_build_object(
      'id', r.id, 'created_at', r.created_at, 'category', r.category, 'note', r.note,
      'resolved_at', r.resolved_at, 'resolution', r.resolution,
      'reporter', public._who(r.reporter_id), 'reported', public._who(r.reported_id),
      'reporter_history', public._history(r.reporter_id), 'reported_history', public._history(r.reported_id),
      'against', (select count(*) from public.reports z where z.reported_id = r.reported_id),
      'warned', coalesce((select jsonb_agg(jsonb_build_object('who', public._sign_in_id(w.user_id), 'at', w.created_at,
                            'by', public._sign_in_id(w.admin_id), 'message', w.message) order by w.created_at)
                          from public.warnings w where w.report_id = r.id), '[]'::jsonb)) as x
    from public.reports r
    where not coalesce(p_open_only, true) or r.resolved_at is null
    order by r.created_at desc limit 200) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_reports(boolean) from public, anon;
grant execute on function public.admin_reports(boolean) to authenticated;

create or replace function public.admin_person(p_sign_in text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare u uuid; p public.profiles;
begin
  perform public._admin();
  u := public._user_by_sign_in(p_sign_in);
  select * into p from public.profiles x where x.id = u;
  if p.id is null then return null; end if;
  return public._who(p.id) || public._history(p.id) || jsonb_build_object(
    'gender', p.gender, 'created_at', p.created_at, 'visible', p.visible,
    'banned_at', case when public._banned(p.id) then p.banned_at end, 'ban_reason', case when public._banned(p.id) then p.ban_reason end,
    'no_wali',         exists (select 1 from public.no_wali_declarations d where d.user_id = p.id),
    'in_conversation', public._busy_path(p.id) is not null,
    'warning_list',    coalesce((select jsonb_agg(jsonb_build_object('at', w.created_at, 'message', w.message, 'seen_at', w.seen_at,
                                  'by', public._sign_in_id(w.admin_id)) order by w.created_at desc)
                                 from (select * from public.warnings z where z.user_id = p.id order by z.created_at desc limit 20) w), '[]'::jsonb));
end $$;
revoke all on function public.admin_person(text) from public, anon;
grant execute on function public.admin_person(text) to authenticated;

-- ───────────── 4. a dependent moderator can propose a warning or a suspension for some days ─────────────
alter table public.admin_proposals drop constraint if exists admin_proposals_action_check;
alter table public.admin_proposals add constraint admin_proposals_action_check
  check (action in ('ban', 'unban', 'resolve_report', 'invite', 'warn', 'suspend'));

create or replace function public.admin_propose(p_action text, p_target uuid, p_args jsonb, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); why text := btrim(coalesce(p_reason, '')); a jsonb := coalesce(p_args, '{}'::jsonb); pid uuid; d int;
begin
  if public._admin_role(me) <> 'dependent' then raise exception 'Only a dependent moderator proposes. Your role acts directly.'; end if;
  if p_action is null or p_action not in ('ban', 'unban', 'resolve_report', 'invite', 'warn', 'suspend') then raise exception 'That action cannot be proposed.'; end if;
  if jsonb_typeof(a) <> 'object' then raise exception 'That proposal is not complete.'; end if;
  if char_length(why) < 3 or char_length(why) > 500 then raise exception 'Write a short reason (3 to 500 characters).'; end if;
  if p_action in ('ban', 'unban', 'warn', 'suspend') and (p_target is null or not exists (select 1 from public.profiles p where p.id = p_target)) then
    raise exception 'No such person.';
  end if;
  if p_target = me then raise exception 'You cannot propose an action about yourself.'; end if;
  if p_action = 'resolve_report' and not exists (select 1 from public.reports r where r.id = (a->>'report')::uuid and r.resolved_at is null) then
    raise exception 'That report is not open.';
  end if;
  if p_action = 'warn' and char_length(btrim(coalesce(a->>'message', ''))) not between 3 and 1000 then
    raise exception 'Write the warning (3 to 1000 characters). The person will read it.';
  end if;
  if p_action = 'suspend' and a ? 'days' and jsonb_typeof(a->'days') <> 'null' then
    d := (a->>'days')::int;
    if d < 1 or d > 365 then raise exception 'Choose 1 to 365 days, or until lifted.'; end if;
  end if;
  if exists (select 1 from public.admin_proposals x where x.decided_at is null and x.action = p_action
               and x.target_id is not distinct from p_target and x.args = a) then
    raise exception 'The same proposal is already waiting.';
  end if;
  insert into public.admin_proposals (proposer_id, action, target_id, args, reason) values (me, p_action, p_target, a, why) returning id into pid;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'propose', p_target, p_action || ': ' || left(why, 480));
  return pid;
end $$;
revoke all on function public.admin_propose(text, uuid, jsonb, text) from public, anon;
grant execute on function public.admin_propose(text, uuid, jsonb, text) to authenticated;

-- 19's admin_decide, with warnings and suspensions for some days.
create or replace function public.admin_decide(p_id uuid, p_yes boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); x public.admin_proposals; n text := nullif(btrim(coalesce(p_note, '')), ''); res text; d int;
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
    elsif x.action = 'warn' then perform public.admin_warn(x.target_id, x.args->>'message', nullif(x.args->>'report', '')::uuid); res := 'warned';
    elsif x.action = 'suspend' then
      d := nullif(x.args->>'days', '')::int;
      perform public.admin_suspend(x.target_id, x.reason, d);
      res := case when d is null then 'suspended until lifted' when d = 1 then 'suspended for 1 day' else 'suspended for ' || d || ' days' end;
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

insert into public.schema_steps (step, script) values (22, '20_cases.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 22 is in place: admins can warn either person in a case, and suspend for some days or until lifted.' as result;
