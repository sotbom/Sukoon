-- Sukoon, step 24 (v0.10.2): a suspended person keeps learning; warnings and suspensions fill the screen (D-92).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 21.
--
-- What changes:
--   * A suspension no longer stops sign-in. Until now (steps 13 and 22) it set Supabase's `auth.users.banned_until`,
--     so a suspended person could not open their account at all, not even the lessons. The owner's rule (12 Dec):
--     a suspension blocks only Explore and conversations; learning, review and the journal stay open.
--     This script stops setting it, and clears it for everyone it was set for.
--   * The database guards stay as they were (step 13): a suspended person cannot send interest, write a message
--     or appear in Explore, and their open introductions came to rest when the suspension began.
--   * my_standing()   what the app asks on opening and every minute: am I suspended, since when, until when,
--                     and (for a suspension until lifted) the day the account is deleted unless it is lifted (D-83).
--                     Never the reason (only admins read it) and never which admin.
--   * a notification when a suspension begins: "Your account is suspended temporarily".
--   * a warning's notification now says "You got a warning" (the owner's words), still naming nobody.

-- ───────────── 1. sign-in stays open ─────────────
-- Every `banned_until` in auth.users was set by Sukoon's suspensions; nothing else in Sukoon sets it.
update auth.users u set banned_until = null where u.banned_until is not null;

-- 13's admin_ban, without the sign-in ban, and with a notification.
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
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'ban', p_user, why);
  perform public._push(p_user, 'suspended');
  return true;
end $$;
revoke all on function public.admin_ban(uuid, text) from public, anon;
grant execute on function public.admin_ban(uuid, text) to authenticated;

-- 22's admin_suspend, without the sign-in ban.
create or replace function public.admin_suspend(p_user uuid, p_reason text, p_days int default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); till timestamptz;
begin
  if p_days is not null and (p_days < 1 or p_days > 365) then raise exception 'Choose 1 to 365 days, or until lifted.'; end if;
  perform public.admin_ban(p_user, p_reason);          -- every check, the log, the notification, and everything comes to rest
  if p_days is not null then
    till := now() + make_interval(days => p_days);
    update public.profiles set banned_until = till where id = p_user;
    update public.admin_log l set note = left(l.note, 470) || ' (for ' || p_days || case when p_days = 1 then ' day)' else ' days)' end
     where l.id = (select max(z.id) from public.admin_log z where z.action = 'ban' and z.target_id = p_user);
  end if;
  return true;
end $$;
revoke all on function public.admin_suspend(uuid, text, int) from public, anon;
grant execute on function public.admin_suspend(uuid, text, int) to authenticated;

-- ───────────── 2. what the person sees ─────────────
create or replace function public.my_standing() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); p public.profiles;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into p from public.profiles x where x.id = me;
  if p.id is null or not public._banned(me) then return jsonb_build_object('suspended', false); end if;
  return jsonb_build_object('suspended', true, 'since', p.banned_at, 'until', p.banned_until,
    'deleted_after', case when p.banned_until is null then p.banned_at + interval '30 days' end);
end $$;
revoke all on function public.my_standing() from public, anon;
grant execute on function public.my_standing() to authenticated;

-- ───────────── 3. notifications ─────────────
alter table public.push_outbox drop constraint if exists push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('interest', 'mutual', 'further', 'wali_approved', 'families', 'message', 'wali_request', 'wali_news', 'warning', 'suspended'));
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
    when 'warning'       then jsonb_build_object('title', 'Sukoon', 'body', 'You got a warning')
    when 'suspended'     then jsonb_build_object('title', 'Sukoon', 'body', 'Your account is suspended temporarily')
  end
$$;
revoke all on function public.push_text(text) from public, anon, authenticated;

insert into public.schema_steps (step, script) values (24, '22_standing.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 24 is in place: a suspended person can sign in and keep learning; Explore and conversations stay closed to them.' as result;
