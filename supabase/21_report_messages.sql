-- Sukoon, step 23 (v0.10.1): messages shared in a report, proven by their fingerprints (D-91).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 20.
--
-- What it adds:
--   report_with_messages(path, category, note, messages)
--                    a report, with the messages the reporter chose to share: the last 5, 10 or 15, or every
--                    message from a point they chose. The phone sends the words of each message and its stamp;
--                    the database checks each one against the fingerprint it kept when the message was sent
--                    (step 19). A message that does not match is refused, so nobody can change what was said.
--   report_messages  the shared messages, readable by admins (owner's choice, 12 Dec, D-87). They are erased
--                    90 days after the case is closed.
--   admin_report_messages(report)   an owner or a moderator reads them. A viewer cannot. Every reading is logged.
--   admin_reports()  also says how many messages were shared in each case, and when they will be erased.
-- Rules enforced here:
--   * only messages of the conversation the report is about, and only the reporter's own conversation.
--   * at most 100 messages in one report; each one proven.
--   * the reported person is never told.

-- ───────────── 1. tables ─────────────
create table if not exists public.report_messages (
  report_id  uuid not null references public.reports (id) on delete cascade,
  message_id bigint not null,
  author_id  uuid references public.profiles (id) on delete set null,
  body       text not null check (char_length(body) between 1 and 2000),
  topic      text,
  sent_at    timestamptz not null,
  primary key (report_id, message_id)
);
alter table public.report_messages enable row level security;
revoke all on public.report_messages from anon, authenticated;

alter table public.reports add column if not exists shared_count     int not null default 0;
alter table public.reports add column if not exists shared_erased_at timestamptz;

-- The log knows when an admin reads shared messages.
alter table public.admin_log drop constraint if exists admin_log_action_check;
alter table public.admin_log add constraint admin_log_action_check
  check (action in ('ban', 'unban', 'resolve_report', 'add_admin', 'purge_suspended',
                    'set_role', 'remove_admin', 'propose', 'approve', 'decline', 'warn', 'suspension_ended', 'read_messages'));

-- 19's log guard: reading shared messages is open to every role but a viewer, like proposing.
create or replace function public._guard_admin_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.admin_id is null then return new; end if;     -- automatic (purge_due): no one's role is involved
  if new.action in ('propose', 'read_messages') then
    if public._admin_role((select auth.uid())) = 'viewer' then
      raise exception 'Your role is viewer: you can look at cases, but not at the messages shared in them.';
    end if;
    return new;
  end if;
  perform public._admin_may(new.action in ('add_admin', 'set_role', 'remove_admin'));
  if coalesce(current_setting('sukoon.proposer', true), '') <> '' then
    new.proposed_by := current_setting('sukoon.proposer', true)::uuid;
  end if;
  return new;
end $$;
revoke all on function public._guard_admin_log() from public, anon, authenticated;

-- ───────────── 2. the fingerprint check ─────────────
-- pgcrypto gives HMAC. On Supabase it lives in the schema `extensions`; the check finds it wherever it is.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create or replace function public._frank(p_fk text, p_text text) returns text
language plpgsql security definer stable set search_path = '' as $$
declare sch text; k text := translate(coalesce(p_fk, ''), '-_', '+/'); out text;
begin
  select n.nspname into sch from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto';
  k := k || repeat('=', (4 - length(k) % 4) % 4);
  execute format('select encode(%I.hmac(convert_to($1, ''UTF8''), decode($2, ''base64''), ''sha256''), ''hex'')', sch)
    into out using p_text, k;
  return out;
end $$;
revoke all on function public._frank(text, text) from public, anon, authenticated;

-- ───────────── 3. a report with messages ─────────────
create or replace function public.report_with_messages(p_path uuid, p_category text, p_note text, p_messages jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid; e jsonb; m public.messages; txt text; fk text; n int := 0;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_messages is null or jsonb_typeof(p_messages) <> 'array' then raise exception 'Choose the messages to share.'; end if;
  if jsonb_array_length(p_messages) > 100 then raise exception 'Share at most 100 messages in one report.'; end if;
  perform public.report_person(p_path, p_category, p_note);       -- 04: every check of a report
  select r.id into rid from public.reports r where r.reporter_id = me and r.path_id = p_path order by r.created_at desc limit 1;
  for e in select x from jsonb_array_elements(p_messages) x loop
    if jsonb_typeof(e) <> 'object' then raise exception 'That message is not complete.'; end if;
    select * into m from public.messages z where z.id = (e->>'id')::bigint and z.path_id = p_path;
    if m.id is null then raise exception 'A message is not part of this conversation.'; end if;
    if m.deleted_at is not null then raise exception 'A message was deleted, and cannot be shared.'; end if;
    if m.sealed then
      txt := e->>'text'; fk := e->>'fk';
      if txt is null or char_length(txt) not between 1 and 2000 or fk is null or fk !~ '^[A-Za-z0-9_-]{43}$' then
        raise exception 'A message could not be proven. Please update Sukoon and try again.';
      end if;
      if m.frank is null or public._frank(fk, txt) <> m.frank then
        raise exception 'A message does not match what was sent, so it cannot be shared.';
      end if;
    else
      txt := m.body;                                             -- written before private chat: the server has it
    end if;
    insert into public.report_messages (report_id, message_id, author_id, body, topic, sent_at)
      values (rid, m.id, m.author_id, txt, m.topic, m.created_at) on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  update public.reports set shared_count = n where id = rid;
  return rid;
end $$;
revoke all on function public.report_with_messages(uuid, text, text, jsonb) from public, anon;
grant execute on function public.report_with_messages(uuid, text, text, jsonb) to authenticated;

-- ───────────── 4. admins read them ─────────────
create or replace function public.admin_report_messages(p_report uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); r public.reports;
begin
  select * into r from public.reports x where x.id = p_report;
  if r.id is null then raise exception 'No such report.'; end if;
  -- The log first: its trigger refuses a viewer.
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'read_messages', r.reported_id, r.shared_count || ' shared messages');
  return jsonb_build_object(
    'count', r.shared_count, 'erased_at', r.shared_erased_at,
    'erase_at', case when r.resolved_at is not null then r.resolved_at + interval '90 days' end,
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.message_id, 'text', m.body, 'topic', m.topic, 'at', m.sent_at,
        'author', public._sign_in_id(m.author_id),
        'side', case when m.author_id = r.reporter_id then 'reporter' when m.author_id = r.reported_id then 'reported' end)
        order by m.message_id)
      from public.report_messages m where m.report_id = r.id), '[]'::jsonb));
end $$;
revoke all on function public.admin_report_messages(uuid) from public, anon;
grant execute on function public.admin_report_messages(uuid) to authenticated;

-- 20's case list, with how many messages were shared and when they will be erased.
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
      'shared', r.shared_count, 'shared_erased_at', r.shared_erased_at,
      'shared_erase_at', case when r.resolved_at is not null and r.shared_count > 0 then r.resolved_at + interval '90 days' end,
      'warned', coalesce((select jsonb_agg(jsonb_build_object('who', public._sign_in_id(w.user_id), 'at', w.created_at,
                            'by', public._sign_in_id(w.admin_id), 'message', w.message) order by w.created_at)
                          from public.warnings w where w.report_id = r.id), '[]'::jsonb)) as x
    from public.reports r
    where not coalesce(p_open_only, true) or r.resolved_at is null
    order by r.created_at desc limit 200) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_reports(boolean) from public, anon;
grant execute on function public.admin_reports(boolean) to authenticated;

-- ───────────── 5. erased 90 days after the case is closed ─────────────
-- 20's purge_due, with one more first step: shared messages of cases closed 90 days ago are erased.
create or replace function public.purge_due() returns int
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n int := 0; r record;
begin
  if me is not null and not public._is_admin(me) then raise exception 'Only an admin can do this.'; end if;
  for r in select x.id from public.reports x
            where x.resolved_at is not null and x.resolved_at <= now() - interval '90 days' and x.shared_erased_at is null
              and exists (select 1 from public.report_messages m where m.report_id = x.id)
  loop
    delete from public.report_messages m where m.report_id = r.id;
    update public.reports set shared_erased_at = now() where id = r.id;
  end loop;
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

insert into public.schema_steps (step, script) values (23, '21_report_messages.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 23 is in place: a report can share chosen messages, proven by their fingerprints.' as result;
