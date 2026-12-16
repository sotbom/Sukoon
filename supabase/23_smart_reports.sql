-- Sukoon, step 25 (v0.11.0): smart reports: your side of a warning or suspension, reporting a picture,
-- and reporting an answer on the shared path (D-96).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 22.
--
-- What it adds:
--   * Your side (an appeal). A warned or suspended person may reply once to each warning, and once to a
--     suspension while it lasts: up to 2000 characters, and up to 30 messages tagged from any of their own
--     conversations. Each tagged message still on the server is proven against the fingerprint kept when it was
--     sent (step 23, D-91), so nobody can make up a message. A message the server no longer has (ended
--     conversations are erased after 30 days) can still be tagged, and is marked "could not be checked".
--     Admins answer: keep it, withdraw the warning, or lift the suspension, with a short note the person reads.
--   * Reporting a picture: only a face shown to me (both agreed, on an open introduction). The server keeps a copy
--     of the picture with the report, and hides both faces on that introduction at once. Admins can remove it;
--     its owner is told, and asked to add a photo of themselves.
--   * Reporting an answer of the seven lights: only one I can read (both of us sealed that light). The server keeps
--     a copy of the answer with the report. The reporter may end the introduction at the same time.
--   * "A message from Sukoon" now also carries notes that are not warnings (an answer to your side, a photo
--     removed). Only real warnings count in a person's record, and a withdrawn one no longer counts.
--   * Replies, tagged messages and copied pictures and answers are erased 90 days after the case is answered or closed.
-- Rules enforced here, not in the app:
--   * the person never learns who reported them; this is why messages may be tagged from any of their conversations.
--   * one reply per warning, one per suspension. A suspension keeps running while the reply waits.
--   * a viewer sees that a reply or a copy exists, never its messages, picture or answer. Every reading is logged.
--   * a dependent moderator proposes an answer or a removal; an owner or an independent moderator decides.

-- ───────────── 1. tables and columns ─────────────
alter table public.reports add column if not exists subject text not null default 'conversation';
alter table public.reports add column if not exists light text;
alter table public.reports add column if not exists evidence text;            -- the copied picture or answer
alter table public.reports add column if not exists evidence_erased_at timestamptz;
alter table public.reports drop constraint if exists reports_subject_check;
alter table public.reports add constraint reports_subject_check check (subject in ('conversation', 'photo', 'answer'));
alter table public.reports drop constraint if exists reports_category_check;
alter table public.reports add constraint reports_category_check
  check (category in ('disrespect', 'pressure', 'inappropriate', 'not_genuine', 'safety', 'other',
                      'not_them', 'indecent', 'off_question', 'beyond_question'));

alter table public.warnings add column if not exists kind text not null default 'warning';
alter table public.warnings add column if not exists withdrawn_at timestamptz;
alter table public.warnings drop constraint if exists warnings_kind_check;
alter table public.warnings add constraint warnings_kind_check check (kind in ('warning', 'note'));

create table if not exists public.appeals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  warning_id    uuid unique references public.warnings (id) on delete cascade,
  suspension_at timestamptz,                                        -- profiles.banned_at of the suspension replied to
  body          text check (char_length(body) between 3 and 2000),  -- null once erased
  created_at    timestamptz not null default now(),
  answered_at   timestamptz,
  answered_by   uuid references public.profiles (id) on delete set null,
  outcome       text check (outcome in ('kept', 'withdrawn', 'lifted')),
  answer        text check (char_length(answer) <= 500),
  erased_at     timestamptz,
  check ((warning_id is null) <> (suspension_at is null))
);
create unique index if not exists appeals_one_per_suspension on public.appeals (user_id, suspension_at) where suspension_at is not null;
create index if not exists appeals_open on public.appeals (created_at) where answered_at is null;

create table if not exists public.appeal_messages (
  appeal_id  uuid not null references public.appeals (id) on delete cascade,
  n          int not null,
  path_id    uuid references public.paths (id) on delete set null,
  message_id bigint,
  author_id  uuid references public.profiles (id) on delete set null,
  body       text not null check (char_length(body) between 1 and 2000),
  sent_at    timestamptz,
  proven     boolean not null,
  primary key (appeal_id, n)
);
alter table public.appeals         enable row level security;
alter table public.appeal_messages enable row level security;
revoke all on public.appeals, public.appeal_messages from anon, authenticated;

alter table public.admin_log drop constraint if exists admin_log_action_check;
alter table public.admin_log add constraint admin_log_action_check
  check (action in ('ban', 'unban', 'resolve_report', 'add_admin', 'purge_suspended',
                    'set_role', 'remove_admin', 'propose', 'approve', 'decline', 'warn', 'suspension_ended', 'read_messages',
                    'answer_appeal', 'remove_photo'));
alter table public.admin_proposals drop constraint if exists admin_proposals_action_check;
alter table public.admin_proposals add constraint admin_proposals_action_check
  check (action in ('ban', 'unban', 'resolve_report', 'invite', 'warn', 'suspend', 'answer_appeal', 'remove_photo'));

-- A note from Sukoon that is not a warning: fixed words on the lock screen, naming nobody.
alter table public.push_outbox drop constraint if exists push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('interest', 'mutual', 'further', 'wali_approved', 'families', 'message', 'wali_request', 'wali_news', 'warning', 'suspended', 'note'));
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
    when 'note'          then jsonb_build_object('title', 'Sukoon', 'body', 'You have a message from Sukoon')
  end
$$;
revoke all on function public.push_text(text) from public, anon, authenticated;

-- ───────────── 2. helpers (not callable from the app) ─────────────
-- A note the person reads as "A message from Sukoon" (not a warning; it never counts against them).
create or replace function public._note(p_user uuid, p_admin uuid, p_text text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare wid uuid;
begin
  insert into public.warnings (user_id, admin_id, message, kind) values (p_user, p_admin, left(p_text, 1000), 'note') returning id into wid;
  perform public._push(p_user, 'note');
  return wid;
end $$;
revoke all on function public._note(uuid, uuid, text) from public, anon, authenticated;

-- The same daily limit as a report in a conversation (04): five a day.
create or replace function public._report_limit(p_me uuid) returns void
language plpgsql security definer stable set search_path = '' as $$
begin
  if (select count(*) from public.reports r where r.reporter_id = p_me and r.created_at > now() - interval '24 hours') >= 5 then
    raise exception 'You have sent several reports today. They have reached the admin.';
  end if;
end $$;
revoke all on function public._report_limit(uuid) from public, anon, authenticated;

-- A person's record. Only real warnings count, and a withdrawn one no longer does.
create or replace function public._history(p_user uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select case when p_user is null then null else jsonb_build_object(
    'warnings',        (select count(*) from public.warnings w where w.user_id = p_user and w.kind = 'warning' and w.withdrawn_at is null),
    'suspensions',     (select count(*) from public.admin_log l where l.action = 'ban' and l.target_id = p_user),
    'reports_against', (select count(*) from public.reports r where r.reported_id = p_user),
    'reports_made',    (select count(*) from public.reports r where r.reporter_id = p_user),
    'appeals',         (select count(*) from public.appeals a where a.user_id = p_user),
    'last_warning',    (select max(w.created_at) from public.warnings w where w.user_id = p_user and w.kind = 'warning' and w.withdrawn_at is null)) end
$$;
revoke all on function public._history(uuid) from public, anon, authenticated;

-- ───────────── 3. reporting a picture ─────────────
-- Only a face that is shown to me now. Its copy stays with the report; both faces are hidden on this introduction.
create or replace function public.report_photo(p_path uuid, p_category text, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; peer uuid; pic text; note text := nullif(btrim(coalesce(p_note, '')), ''); rid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if p_category is null or p_category not in ('not_them', 'indecent', 'other') then raise exception 'Choose one of the reasons listed.'; end if;
  if char_length(note) > 1000 then raise exception 'Keep the note under 1000 characters.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  if not coalesce((public.photo_state(p_path)->>'revealed')::boolean, false) then raise exception 'Only a picture shown to you can be reported.'; end if;
  select f.data into pic from public.photos f where f.user_id = peer;
  if pic is null then raise exception 'Only a picture shown to you can be reported.'; end if;
  if exists (select 1 from public.reports r where r.reporter_id = me and r.path_id = p_path and r.subject = 'photo' and r.resolved_at is null) then
    raise exception 'You have already reported this picture. The admins will look at it.';
  end if;
  perform public._report_limit(me);
  insert into public.reports (reporter_id, reported_id, path_id, category, note, subject, evidence)
    values (me, peer, p_path, p_category, note, 'photo', pic) returning id into rid;
  delete from public.photo_reveals r where r.path_id = p_path and r.user_id = me;   -- hides both faces here, at once
  return rid;
end $$;
revoke all on function public.report_photo(uuid, text, text) from public, anon;
grant execute on function public.report_photo(uuid, text, text) to authenticated;

-- ───────────── 4. reporting an answer of the seven lights ─────────────
-- Only an answer I can read: both of us sealed that light. Its copy stays with the report.
create or replace function public.report_answer(p_path uuid, p_light text, p_category text, p_note text default null, p_end boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; peer uuid; ans text; note text := nullif(btrim(coalesce(p_note, '')), ''); rid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if p_category is null or p_category not in ('off_question', 'beyond_question', 'disrespect', 'other') then raise exception 'Choose one of the reasons listed.'; end if;
  if char_length(note) > 1000 then raise exception 'Keep the note under 1000 characters.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  if not exists (select 1 from public.light_answers a where a.path_id = p_path and a.author_id = me and a.light = p_light) then
    raise exception 'Only an answer you can read can be reported.';
  end if;
  select a.body into ans from public.light_answers a where a.path_id = p_path and a.author_id = peer and a.light = p_light;
  if ans is null then raise exception 'Only an answer you can read can be reported.'; end if;
  if exists (select 1 from public.reports r where r.reporter_id = me and r.path_id = p_path and r.subject = 'answer' and r.light = p_light and r.resolved_at is null) then
    raise exception 'You have already reported this answer. The admins will look at it.';
  end if;
  perform public._report_limit(me);
  insert into public.reports (reporter_id, reported_id, path_id, category, note, subject, light, evidence)
    values (me, peer, p_path, p_category, note, 'answer', p_light, ans) returning id into rid;
  if coalesce(p_end, false) then perform public.end_path(p_path); end if;
  return rid;
end $$;
revoke all on function public.report_answer(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.report_answer(uuid, text, text, text, boolean) to authenticated;

-- ───────────── 5. your side ─────────────
-- p_warning: the warning replied to, or null for the suspension that lasts now.
-- p_messages: [{ path, id, text, fk, at, mine }] as kept on this phone, at most 30.
create or replace function public.send_appeal(p_warning uuid, p_body text, p_messages jsonb default '[]'::jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); txt text := btrim(coalesce(p_body, '')); w public.warnings; p public.profiles;
        aid uuid; e jsonb; m public.messages; pth public.paths; body text; fk text; k int := 0; at timestamptz;
        list jsonb := coalesce(p_messages, '[]'::jsonb);
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if char_length(txt) < 3 or char_length(txt) > 2000 then raise exception 'Write your side (3 to 2000 characters).'; end if;
  if jsonb_typeof(list) <> 'array' then raise exception 'Choose the messages to tag.'; end if;
  if jsonb_array_length(list) > 30 then raise exception 'Tag at most 30 messages.'; end if;
  if p_warning is not null then
    select * into w from public.warnings x where x.id = p_warning and x.user_id = me;
    if w.id is null or w.kind <> 'warning' then raise exception 'That warning is not yours.'; end if;
    if w.withdrawn_at is not null then raise exception 'That warning has been withdrawn.'; end if;
    if exists (select 1 from public.appeals a where a.warning_id = w.id) then raise exception 'You have already given your side of this warning.'; end if;
    insert into public.appeals (user_id, warning_id, body) values (me, w.id, txt) returning id into aid;
  else
    select * into p from public.profiles x where x.id = me;
    if not public._banned(me) then raise exception 'You are not suspended.'; end if;
    if exists (select 1 from public.appeals a where a.user_id = me and a.suspension_at = p.banned_at) then
      raise exception 'You have already given your side of this suspension.';
    end if;
    insert into public.appeals (user_id, suspension_at, body) values (me, p.banned_at, txt) returning id into aid;
  end if;
  for e in select x from jsonb_array_elements(list) x loop
    if jsonb_typeof(e) <> 'object' then raise exception 'That message is not complete.'; end if;
    pth := public._my_path(nullif(e->>'path', '')::uuid);
    if pth.id is null then raise exception 'A message is not from one of your conversations.'; end if;
    k := k + 1;
    m := null;
    if (e->>'id') ~ '^[0-9]{1,18}$' then select * into m from public.messages z where z.id = (e->>'id')::bigint; end if;
    if m.id is not null then
      if m.path_id <> pth.id then raise exception 'A message is not part of that conversation.'; end if;
      if m.deleted_at is not null then raise exception 'A message was deleted, and cannot be tagged.'; end if;
      if m.sealed then
        body := e->>'text'; fk := e->>'fk';
        if body is null or char_length(body) not between 1 and 2000 or fk is null or fk !~ '^[A-Za-z0-9_-]{43}$' then
          raise exception 'A message could not be proven. Please update Sukoon and try again.';
        end if;
        if m.frank is null or public._frank(fk, body) <> m.frank then
          raise exception 'A message does not match what was sent, so it cannot be tagged.';
        end if;
      else
        body := m.body;
      end if;
      insert into public.appeal_messages (appeal_id, n, path_id, message_id, author_id, body, sent_at, proven)
        values (aid, k, pth.id, m.id, m.author_id, body, m.created_at, true);
    else
      -- The server no longer has it (an ended conversation is erased after 30 days): kept, marked unchecked.
      body := e->>'text';
      if body is null or char_length(body) not between 1 and 2000 then raise exception 'A message is empty or too long.'; end if;
      begin at := (e->>'at')::timestamptz; exception when others then at := null; end;
      insert into public.appeal_messages (appeal_id, n, path_id, message_id, author_id, body, sent_at, proven)
        values (aid, k, pth.id, null,
                case when (e->>'mine') = 'true' then me else case when pth.a_id = me then pth.b_id else pth.a_id end end,
                body, at, false);
    end if;
  end loop;
  return aid;
end $$;
revoke all on function public.send_appeal(uuid, text, jsonb) from public, anon;
grant execute on function public.send_appeal(uuid, text, jsonb) to authenticated;

-- 20's my_warnings, with notes, withdrawn warnings, and where my side stands.
create or replace function public.my_warnings() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'message', w.message, 'created_at', w.created_at, 'seen_at', w.seen_at,
                     'kind', w.kind, 'withdrawn_at', w.withdrawn_at,
                     'appeal', (select case when a.answered_at is not null then 'answered' else 'sent' end from public.appeals a where a.warning_id = w.id))
                     order by w.created_at desc)
                     from (select * from public.warnings x where x.user_id = me order by x.created_at desc limit 50) w), '[]'::jsonb);
end $$;
revoke all on function public.my_warnings() from public, anon;
grant execute on function public.my_warnings() to authenticated;

-- 22's my_standing, with where my side of this suspension stands.
create or replace function public.my_standing() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); p public.profiles;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into p from public.profiles x where x.id = me;
  if p.id is null or not public._banned(me) then return jsonb_build_object('suspended', false); end if;
  return jsonb_build_object('suspended', true, 'since', p.banned_at, 'until', p.banned_until,
    'deleted_after', case when p.banned_until is null then p.banned_at + interval '30 days' end,
    'appeal', (select case when a.answered_at is not null then 'answered' else 'sent' end
                 from public.appeals a where a.user_id = me and a.suspension_at = p.banned_at));
end $$;
revoke all on function public.my_standing() from public, anon;
grant execute on function public.my_standing() to authenticated;

-- ───────────── 6. admins read and answer ─────────────
create or replace function public.admin_appeals(p_open_only boolean default true) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
    select jsonb_build_object(
      'id', a.id, 'created_at', a.created_at, 'body', a.body, 'erased_at', a.erased_at,
      'about', case when a.warning_id is not null then 'warning' else 'suspension' end,
      'person', public._who(a.user_id), 'history', public._history(a.user_id),
      'warning', case when w.id is not null then jsonb_build_object('at', w.created_at, 'message', w.message,
                   'by', public._sign_in_id(w.admin_id), 'report', w.report_id, 'withdrawn_at', w.withdrawn_at) end,
      'suspension', case when a.suspension_at is not null then jsonb_build_object('since', a.suspension_at,
                   'until', case when p.banned_at = a.suspension_at then p.banned_until end,
                   'reason', case when p.banned_at = a.suspension_at then p.ban_reason end,
                   'lasts', p.banned_at = a.suspension_at and public._banned(a.user_id)) end,
      'tagged', (select count(*) from public.appeal_messages m where m.appeal_id = a.id),
      'answered_at', a.answered_at, 'answered_by', public._sign_in_id(a.answered_by), 'outcome', a.outcome, 'answer', a.answer) as x
    from public.appeals a
    left join public.warnings w on w.id = a.warning_id
    left join public.profiles p on p.id = a.user_id
    where not coalesce(p_open_only, true) or a.answered_at is null
    order by a.created_at desc limit 200) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_appeals(boolean) from public, anon;
grant execute on function public.admin_appeals(boolean) to authenticated;

-- The tagged messages. Like shared messages (step 23): not for a viewer, and every reading is logged.
create or replace function public.admin_appeal_messages(p_appeal uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); a public.appeals; n int;
begin
  select * into a from public.appeals x where x.id = p_appeal;
  if a.id is null then raise exception 'No such reply.'; end if;
  select count(*) into n from public.appeal_messages m where m.appeal_id = a.id;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'read_messages', a.user_id, n || ' tagged messages, in their side');
  return jsonb_build_object('erased_at', a.erased_at,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('n', m.n, 'text', m.body, 'at', m.sent_at, 'proven', m.proven,
        'author', public._sign_in_id(m.author_id), 'side', case when m.author_id = a.user_id then 'self' else 'other' end,
        'with', public._sign_in_id(case when pt.a_id = a.user_id then pt.b_id else pt.a_id end)) order by m.path_id, m.sent_at nulls last, m.n)
      from public.appeal_messages m left join public.paths pt on pt.id = m.path_id where m.appeal_id = a.id), '[]'::jsonb));
end $$;
revoke all on function public.admin_appeal_messages(uuid) from public, anon;
grant execute on function public.admin_appeal_messages(uuid) to authenticated;

-- Answer a reply: kept, withdrawn (a warning) or lifted (a suspension that still lasts). The person reads the answer.
create or replace function public.admin_answer_appeal(p_appeal uuid, p_outcome text, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); a public.appeals; w public.warnings; n text := nullif(btrim(coalesce(p_note, '')), ''); msg text;
begin
  select * into a from public.appeals x where x.id = p_appeal for update;
  if a.id is null then raise exception 'No such reply.'; end if;
  if a.answered_at is not null then raise exception 'This reply has already been answered.'; end if;
  if a.user_id = me then raise exception 'You cannot answer your own reply.'; end if;
  if char_length(n) > 500 then raise exception 'Keep the note under 500 characters.'; end if;
  if p_outcome is null or p_outcome not in ('kept', 'withdrawn', 'lifted') then raise exception 'Choose: keep it, withdraw the warning, or lift the suspension.'; end if;
  if p_outcome = 'withdrawn' and a.warning_id is null then raise exception 'Only a warning can be withdrawn.'; end if;
  if p_outcome = 'lifted' and a.suspension_at is null then raise exception 'Only a suspension can be lifted.'; end if;
  if p_outcome = 'lifted' and not exists (select 1 from public.profiles p where p.id = a.user_id and p.banned_at = a.suspension_at and public._banned(p.id)) then
    raise exception 'This suspension is already over.';
  end if;
  -- The log first: its trigger refuses a viewer, and a dependent moderator without an approval.
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'answer_appeal', a.user_id, p_outcome || coalesce(': ' || left(n, 480), ''));
  if p_outcome = 'withdrawn' then update public.warnings set withdrawn_at = now() where id = a.warning_id; end if;
  if p_outcome = 'lifted' then perform public.admin_unban(a.user_id); end if;
  update public.appeals set answered_at = now(), answered_by = me, outcome = p_outcome, answer = n where id = a.id;
  if a.warning_id is not null then select * into w from public.warnings x where x.id = a.warning_id; end if;
  msg := 'We read your side ' || case when w.id is not null
           then 'of the warning of ' || to_char(w.created_at at time zone 'Asia/Karachi', 'FMDD Mon YYYY') || '. '
           else 'of your suspension. ' end
      || case p_outcome when 'withdrawn' then 'The warning is withdrawn, and no longer counts.'
                        when 'lifted' then 'The suspension is lifted: Explore and conversations are open to you again.'
                        else case when w.id is not null then 'The warning stays.' else 'The suspension stays as it was.' end end
      || coalesce(' ' || n, '');
  perform public._note(a.user_id, me, msg);
  return true;
end $$;
revoke all on function public.admin_answer_appeal(uuid, text, text) from public, anon;
grant execute on function public.admin_answer_appeal(uuid, text, text) to authenticated;

-- The copied picture or answer of a report. Not for a viewer; every reading is logged.
create or replace function public.admin_report_evidence(p_report uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); r public.reports;
begin
  select * into r from public.reports x where x.id = p_report;
  if r.id is null then raise exception 'No such report.'; end if;
  if r.subject = 'conversation' then raise exception 'This report has no copied picture or answer.'; end if;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'read_messages', r.reported_id, 'the reported ' || case r.subject when 'photo' then 'picture' else 'answer' end);
  return jsonb_build_object('subject', r.subject, 'light', r.light, 'evidence', r.evidence, 'erased_at', r.evidence_erased_at,
    'still_theirs', case when r.subject = 'photo' then exists (select 1 from public.photos f where f.user_id = r.reported_id and f.data = r.evidence) end);
end $$;
revoke all on function public.admin_report_evidence(uuid) from public, anon;
grant execute on function public.admin_report_evidence(uuid) to authenticated;

-- Remove a reported picture from its owner's account. They are told, and asked to add a photo of themselves.
create or replace function public.admin_remove_photo(p_report uuid, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); r public.reports; n text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into r from public.reports x where x.id = p_report;
  if r.id is null or r.subject <> 'photo' then raise exception 'That report is not about a picture.'; end if;
  if r.reported_id is null then raise exception 'That account has been deleted.'; end if;
  if char_length(n) > 500 then raise exception 'Keep the note under 500 characters.'; end if;
  if not exists (select 1 from public.photos f where f.user_id = r.reported_id) then raise exception 'They have no picture now.'; end if;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'remove_photo', r.reported_id, n);
  delete from public.photos where user_id = r.reported_id;
  delete from public.photo_reveals x where x.user_id = r.reported_id;
  perform public._note(r.reported_id, me,
    'Your photo was removed, because a photo on Sukoon must be a clear, recent and modest picture of yourself. Please add one of yourself in Me › My photo.'
    || coalesce(' ' || n, ''));
  return true;
end $$;
revoke all on function public.admin_remove_photo(uuid, text) from public, anon;
grant execute on function public.admin_remove_photo(uuid, text) to authenticated;

-- 21's case list, with what the report is about, and the replies in it.
create or replace function public.admin_reports(p_open_only boolean default true) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
    select jsonb_build_object(
      'id', r.id, 'created_at', r.created_at, 'category', r.category, 'note', r.note,
      'resolved_at', r.resolved_at, 'resolution', r.resolution,
      'subject', r.subject, 'light', r.light,
      'evidence', r.evidence is not null, 'evidence_erased_at', r.evidence_erased_at,
      'evidence_erase_at', case when r.resolved_at is not null and r.subject <> 'conversation' then r.resolved_at + interval '90 days' end,
      'reporter', public._who(r.reporter_id), 'reported', public._who(r.reported_id),
      'reporter_history', public._history(r.reporter_id), 'reported_history', public._history(r.reported_id),
      'against', (select count(*) from public.reports z where z.reported_id = r.reported_id),
      'shared', r.shared_count, 'shared_erased_at', r.shared_erased_at,
      'shared_erase_at', case when r.resolved_at is not null and r.shared_count > 0 then r.resolved_at + interval '90 days' end,
      'warned', coalesce((select jsonb_agg(jsonb_build_object('who', public._sign_in_id(w.user_id), 'at', w.created_at,
                            'by', public._sign_in_id(w.admin_id), 'message', w.message, 'withdrawn_at', w.withdrawn_at,
                            'appeal', (select a.id from public.appeals a where a.warning_id = w.id)) order by w.created_at)
                          from public.warnings w where w.report_id = r.id and w.kind = 'warning'), '[]'::jsonb)) as x
    from public.reports r
    where not coalesce(p_open_only, true) or r.resolved_at is null
    order by r.created_at desc limit 200) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_reports(boolean) from public, anon;
grant execute on function public.admin_reports(boolean) to authenticated;

-- 20's overview, with the replies waiting.
create or replace function public.admin_overview() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return jsonb_build_object(
    'open_reports', (select count(*) from public.reports r where r.resolved_at is null),
    'open_appeals', (select count(*) from public.appeals a where a.answered_at is null),
    'no_wali',      (select count(*) from public.no_wali_declarations),
    'banned',       (select count(*) from public.profiles p where public._banned(p.id)),
    'seekers',      (select count(*) from public.profiles p where p.role = 'seeker'),
    'walis',        (select count(*) from public.profiles p where p.role = 'wali'),
    'visible',      (select count(*) from public.profiles p where p.visible),
    'conversations',(select count(*) from public.conversations c where c.ended_at is null));
end $$;
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- 20's admin_person, with the kind of each message from Sukoon and whether a warning was withdrawn.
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
    'has_photo',       exists (select 1 from public.photos f where f.user_id = p.id),
    'warning_list',    coalesce((select jsonb_agg(jsonb_build_object('at', w.created_at, 'message', w.message, 'seen_at', w.seen_at,
                                  'by', public._sign_in_id(w.admin_id), 'kind', w.kind, 'withdrawn_at', w.withdrawn_at) order by w.created_at desc)
                                 from (select * from public.warnings z where z.user_id = p.id order by z.created_at desc limit 20) w), '[]'::jsonb));
end $$;
revoke all on function public.admin_person(text) from public, anon;
grant execute on function public.admin_person(text) to authenticated;

-- ───────────── 7. a dependent moderator proposes an answer or a removal ─────────────
-- 20's admin_propose, with answer_appeal and remove_photo.
create or replace function public.admin_propose(p_action text, p_target uuid, p_args jsonb, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); why text := btrim(coalesce(p_reason, '')); a jsonb := coalesce(p_args, '{}'::jsonb); pid uuid; d int; ap public.appeals; rp public.reports;
begin
  if public._admin_role(me) <> 'dependent' then raise exception 'Only a dependent moderator proposes. Your role acts directly.'; end if;
  if p_action is null or p_action not in ('ban', 'unban', 'resolve_report', 'invite', 'warn', 'suspend', 'answer_appeal', 'remove_photo') then raise exception 'That action cannot be proposed.'; end if;
  if jsonb_typeof(a) <> 'object' then raise exception 'That proposal is not complete.'; end if;
  if char_length(why) < 3 or char_length(why) > 500 then raise exception 'Write a short reason (3 to 500 characters).'; end if;
  if p_action = 'answer_appeal' then
    select * into ap from public.appeals x where x.id = nullif(a->>'appeal', '')::uuid;
    if ap.id is null or ap.answered_at is not null then raise exception 'That reply is not waiting for an answer.'; end if;
    if coalesce(a->>'outcome', '') not in ('kept', 'withdrawn', 'lifted') then raise exception 'Choose: keep it, withdraw the warning, or lift the suspension.'; end if;
    if char_length(coalesce(a->>'note', '')) > 500 then raise exception 'Keep the note under 500 characters.'; end if;
    p_target := ap.user_id;
  end if;
  if p_action = 'remove_photo' then
    select * into rp from public.reports x where x.id = nullif(a->>'report', '')::uuid;
    if rp.id is null or rp.subject <> 'photo' then raise exception 'That report is not about a picture.'; end if;
    p_target := rp.reported_id;
  end if;
  if p_action in ('ban', 'unban', 'warn', 'suspend', 'answer_appeal', 'remove_photo') and (p_target is null or not exists (select 1 from public.profiles p where p.id = p_target)) then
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

-- 20's admin_decide, with answer_appeal and remove_photo.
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
    elsif x.action = 'answer_appeal' then
      perform public.admin_answer_appeal((x.args->>'appeal')::uuid, x.args->>'outcome', x.args->>'note');
      res := case x.args->>'outcome' when 'withdrawn' then 'warning withdrawn' when 'lifted' then 'suspension lifted' else 'kept' end;
    elsif x.action = 'remove_photo' then perform public.admin_remove_photo((x.args->>'report')::uuid, x.args->>'note'); res := 'picture removed';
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

-- ───────────── 8. erased 90 days after ─────────────
-- 21's purge_due, with two more first steps: copied pictures and answers of cases closed 90 days ago, and
-- replies (with their tagged messages) answered 90 days ago, are erased.
create or replace function public.purge_due() returns int
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n int := 0; r record;
begin
  if me is not null and not public._is_admin(me) then raise exception 'Only an admin can do this.'; end if;
  update public.reports set evidence = null, evidence_erased_at = now()
   where evidence is not null and resolved_at is not null and resolved_at <= now() - interval '90 days';
  delete from public.appeal_messages m using public.appeals a
   where m.appeal_id = a.id and a.answered_at is not null and a.answered_at <= now() - interval '90 days';
  update public.appeals set body = null, erased_at = now()
   where erased_at is null and answered_at is not null and answered_at <= now() - interval '90 days';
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

insert into public.schema_steps (step, script) values (25, '23_smart_reports.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 25 is in place: people can give their side of a warning or suspension, and report a picture or an answer.' as result;
