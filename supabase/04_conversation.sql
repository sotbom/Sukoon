-- Sukoon, step 6: the conversation between two real people, with block, report and exclusive mode.
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run 01, 02 and 03 first. If you ever run 03 again, run this file again after it.
--
-- What it adds
--   conversations   one per shared path. Opened by either person once the path allows it; ended by either, by a block,
--                   or when a wali condition no longer holds
--   messages        what the two people write. Nobody else can read them: not a wali, not the other people in Explore
--   topic_marks     "we have talked this through", per person, for the seven pinned topics
--   blocks          who blocked whom. Kept for the admin
--   reports         a reason and an optional note. Readable only by the admin (the Supabase dashboard)
-- Rules enforced here, in the database, not in the app
--   * a conversation opens only when both said yes to "take it further" AND each person's own wali approved
--     (or that person declared they go on without a wali)
--   * if a wali later declines, or a no-wali declaration is taken back, an open conversation ends and the path closes
--   * exclusive mode: while a conversation is open, both people are out of Explore, cannot send new interests,
--     and their other paths are paused (no light, no choice, no waiver can be added there)
--   * only the two people can read or write the messages; either can end the conversation at any time
--   * a block ends the conversation and closes the path at once; the two never meet again
--   * messages of a conversation that ended more than 30 days ago can be deleted with purge_ended_conversations()

-- ───────────── 1. tables (reached only through the functions below) ─────────────
create table if not exists public.conversations (
  path_id    uuid primary key references public.paths (id) on delete cascade,
  started_at timestamptz not null default now(),
  started_by uuid references public.profiles (id) on delete set null,
  ended_at   timestamptz,
  ended_by   uuid references public.profiles (id) on delete set null,
  end_reason text check (end_reason in ('closed', 'blocked', 'wali'))
);
create index if not exists conversations_open on public.conversations (path_id) where ended_at is null;

create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  path_id    uuid not null references public.conversations (path_id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  topic      text check (topic in ('niyyah', 'aaina', 'guftagu', 'sulh', 'ghar', 'deen', 'ufuq')),
  created_at timestamptz not null default now()
);
create index if not exists messages_path on public.messages (path_id, id);

create table if not exists public.topic_marks (
  path_id    uuid not null references public.conversations (path_id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  topic      text not null check (topic in ('niyyah', 'aaina', 'guftagu', 'sulh', 'ghar', 'deen', 'ufuq')),
  marked_at  timestamptz not null default now(),
  primary key (path_id, user_id, topic)
);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  path_id    uuid references public.paths (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_id uuid references public.profiles (id) on delete set null,
  path_id     uuid references public.paths (id) on delete set null,
  category    text not null check (category in ('disrespect', 'pressure', 'inappropriate', 'not_genuine', 'safety', 'other')),
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now()
);
create index if not exists reports_reported on public.reports (reported_id);

alter table public.conversations enable row level security;
alter table public.messages      enable row level security;
alter table public.topic_marks   enable row level security;
alter table public.blocks        enable row level security;
alter table public.reports       enable row level security;
revoke all on public.conversations, public.messages, public.topic_marks, public.blocks, public.reports from anon, authenticated;
-- No policy on any of them: only the functions below can touch these tables.

-- ───────────── 2. helpers (not callable from the app) ─────────────
-- Has this person's own wali condition been met on this path? Their wali approved it, or they go on without one.
create or replace function public._wali_ok(p_path uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.path_waivers w where w.path_id = p_path and w.user_id = p_user)
      or exists (select 1 from public.wali_requests r where r.seeker_id = p_user and r.ref = p_path::text and r.status = 'approved')
$$;
revoke all on function public._wali_ok(uuid, uuid) from public, anon, authenticated;

-- May these two talk? Path open, both said yes, both wali conditions met.
create or replace function public._chat_allowed(p_path uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare pth public.paths;
begin
  select * into pth from public.paths p where p.id = p_path;
  if pth.id is null or pth.status <> 'open' then return false; end if;
  return (select count(*) from public.path_choices c where c.path_id = p_path and c.further) = 2
     and public._wali_ok(p_path, pth.a_id) and public._wali_ok(p_path, pth.b_id);
end $$;
revoke all on function public._chat_allowed(uuid) from public, anon, authenticated;

-- The path of this person's open conversation, if they are in one.
create or replace function public._busy_path(p_user uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select c.path_id from public.conversations c join public.paths p on p.id = c.path_id
   where c.ended_at is null and p_user in (p.a_id, p.b_id)
   limit 1
$$;
revoke all on function public._busy_path(uuid) from public, anon, authenticated;

-- An open conversation whose wali condition no longer holds ends, and its path closes. Nobody is named as the closer.
create or replace function public._recheck(p_path uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.conversations c where c.path_id = p_path and c.ended_at is null)
     and not public._chat_allowed(p_path) then
    update public.conversations set ended_at = now(), ended_by = null, end_reason = 'wali'
     where path_id = p_path and ended_at is null;
    update public.paths set status = 'closed', closed_at = now() where id = p_path and status = 'open';
  end if;
end $$;
revoke all on function public._recheck(uuid) from public, anon, authenticated;

-- ───────────── 3. guards: closing a path ends its conversation; exclusive mode ─────────────
create or replace function public._on_path_closed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set ended_at = now(), ended_by = new.closed_by, end_reason = 'closed'
   where path_id = new.id and ended_at is null;
  return null;
end $$;
revoke all on function public._on_path_closed() from public, anon, authenticated;
drop trigger if exists paths_end_conversation on public.paths;
create trigger paths_end_conversation after update of status on public.paths
  for each row when (new.status = 'closed' and old.status is distinct from 'closed')
  execute function public._on_path_closed();

-- Nothing new on another path while either of its two people is in a conversation.
create or replace function public._guard_other_paths() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pth public.paths; busy uuid;
begin
  select * into pth from public.paths p where p.id = new.path_id;
  busy := coalesce(public._busy_path(pth.a_id), public._busy_path(pth.b_id));
  if busy is not null and busy <> new.path_id then
    raise exception 'This introduction is paused while one of you is in a conversation.';
  end if;
  return new;
end $$;
revoke all on function public._guard_other_paths() from public, anon, authenticated;
drop trigger if exists light_answers_paused on public.light_answers;
create trigger light_answers_paused before insert on public.light_answers for each row execute function public._guard_other_paths();
drop trigger if exists path_choices_paused on public.path_choices;
create trigger path_choices_paused before insert or update on public.path_choices for each row execute function public._guard_other_paths();
drop trigger if exists path_waivers_paused on public.path_waivers;
create trigger path_waivers_paused before insert on public.path_waivers for each row execute function public._guard_other_paths();

create or replace function public._guard_interest() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public._busy_path(new.from_id) is not null or public._busy_path(new.to_id) is not null then
    raise exception 'Explore is paused while you are in a conversation.';
  end if;
  return new;
end $$;
revoke all on function public._guard_interest() from public, anon, authenticated;
drop trigger if exists interests_paused on public.interests;
create trigger interests_paused before insert or update on public.interests
  for each row when (not new.withdrawn) execute function public._guard_interest();

create or replace function public._guard_visible() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public._busy_path(new.id) is not null then
    raise exception 'You are in a conversation. Explore stays paused until it ends.';
  end if;
  return new;
end $$;
revoke all on function public._guard_visible() from public, anon, authenticated;
drop trigger if exists profiles_visible_paused on public.profiles;
create trigger profiles_visible_paused before update of visible on public.profiles
  for each row when (new.visible and not old.visible) execute function public._guard_visible();

-- ───────────── 4. the conversation ─────────────
-- Where this path stands for the conversation:
--   waiting  not everyone has said yes, or a wali has not approved yet
--   ready    it may be opened
--   paused   one of the two is in a conversation on another path
--   open     the conversation is open
--   ended    the conversation has ended (it does not reopen)
--   closed   the path came to rest before any conversation
create or replace function public.conversation_state(p_path uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  pth  public.paths;
  peer uuid;
  conv public.conversations;
  st   text;
  busy uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  perform public._recheck(p_path);
  select * into pth  from public.paths p where p.id = p_path;
  select * into conv from public.conversations c where c.path_id = p_path;
  busy := coalesce(public._busy_path(me), public._busy_path(peer));
  if conv.path_id is not null and conv.ended_at is null then st := 'open';
  elsif conv.path_id is not null then st := 'ended';
  elsif pth.status <> 'open' then st := 'closed';
  elsif busy is not null and busy <> p_path then st := 'paused';
  elsif public._chat_allowed(p_path) then st := 'ready';
  else st := 'waiting';
  end if;
  return jsonb_build_object(
    'state', st,
    'started_at', conv.started_at,
    'ended_at', conv.ended_at,
    'ended_by_me', coalesce(conv.ended_by = me, false),
    -- the reason is told only to the person who ended it, so a block is never announced
    'end_reason', case when conv.ended_by = me then conv.end_reason end,
    'last_id', (select max(m.id) from public.messages m where m.path_id = p_path),
    'my_topics',   coalesce((select jsonb_agg(t.topic order by t.topic) from public.topic_marks t where t.path_id = p_path and t.user_id = me), '[]'::jsonb),
    'peer_topics', coalesce((select jsonb_agg(t.topic order by t.topic) from public.topic_marks t where t.path_id = p_path and t.user_id = peer), '[]'::jsonb));
end $$;
revoke all on function public.conversation_state(uuid) from public, anon;
grant execute on function public.conversation_state(uuid) to authenticated;

-- Open the conversation. Either person may do it once it is ready; it opens for both, and exclusive mode begins:
-- both leave Explore (visibility off) and their other paths pause.
create or replace function public.start_conversation(p_path uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; peer uuid; busy uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  -- both people pressing at the same moment open one conversation
  perform pg_advisory_xact_lock(hashtextextended('conversation:' || least(me, peer)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('conversation:' || greatest(me, peer)::text, 0));
  if exists (select 1 from public.conversations c where c.path_id = p_path) then
    if exists (select 1 from public.conversations c where c.path_id = p_path and c.ended_at is not null) then
      raise exception 'This conversation has ended.';
    end if;
    return public.conversation_state(p_path);
  end if;
  if pth.status <> 'open' then raise exception 'This introduction has come to rest.'; end if;
  if not public._chat_allowed(p_path) then
    raise exception 'Not yet: you both need to say yes, and each wali needs to approve (or a no-wali declaration).';
  end if;
  busy := coalesce(public._busy_path(me), public._busy_path(peer));
  if busy is not null then raise exception 'One of you is already in a conversation.'; end if;
  insert into public.conversations (path_id, started_by) values (p_path, me);
  update public.profiles set visible = false where id in (me, peer) and visible;
  return public.conversation_state(p_path);
end $$;
revoke all on function public.start_conversation(uuid) from public, anon;
grant execute on function public.start_conversation(uuid) to authenticated;

create or replace function public.send_message(p_path uuid, p_body text, p_topic text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  pth  public.paths;
  body text := btrim(coalesce(p_body, ''));
  recent int;
  row  public.messages;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  perform public._recheck(p_path);
  if not exists (select 1 from public.conversations c where c.path_id = p_path and c.ended_at is null) then
    raise exception 'This conversation is not open.';
  end if;
  if char_length(body) < 1 or char_length(body) > 2000 then raise exception 'Write between 1 and 2000 characters.'; end if;
  if p_topic is not null and array_position(public._lights(), p_topic) is null then raise exception 'That is not one of the seven topics.'; end if;
  select count(*) into recent from public.messages m where m.author_id = me and m.created_at > now() - interval '1 minute';
  if recent >= 30 then raise exception 'Slow down a little, then send again.'; end if;
  insert into public.messages (path_id, author_id, body, topic) values (p_path, me, body, p_topic) returning * into row;
  return jsonb_build_object('id', row.id, 'created_at', row.created_at);
end $$;
revoke all on function public.send_message(uuid, text, text) from public, anon;
grant execute on function public.send_message(uuid, text, text) to authenticated;

-- The messages after a given id (0 = from the start), oldest first. Only the two people can read them.
create or replace function public.messages_since(p_path uuid, p_after bigint default 0)
returns table (id bigint, mine boolean, body text, topic text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  perform public._recheck(p_path);
  return query
    select m.id, m.author_id = me, m.body, m.topic, m.created_at
      from public.messages m
     where m.path_id = p_path and m.id > coalesce(p_after, 0)
     order by m.id
     limit 500;
end $$;
revoke all on function public.messages_since(uuid, bigint) from public, anon;
grant execute on function public.messages_since(uuid, bigint) to authenticated;

-- "We have talked this through" for one of the seven topics (or take the mark back).
create or replace function public.mark_topic(p_path uuid, p_topic text, p_done boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if array_position(public._lights(), p_topic) is null then raise exception 'That is not one of the seven topics.'; end if;
  if not exists (select 1 from public.conversations c where c.path_id = p_path and c.ended_at is null) then
    raise exception 'This conversation is not open.';
  end if;
  if p_done then
    insert into public.topic_marks (path_id, user_id, topic) values (p_path, me, p_topic) on conflict do nothing;
  else
    delete from public.topic_marks t where t.path_id = p_path and t.user_id = me and t.topic = p_topic;
  end if;
  return public.conversation_state(p_path);
end $$;
revoke all on function public.mark_topic(uuid, text, boolean) from public, anon;
grant execute on function public.mark_topic(uuid, text, boolean) to authenticated;

-- End the conversation. The path closes with it, kindly and with no reason passed on.
create or replace function public.end_conversation(p_path uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  update public.conversations set ended_at = now(), ended_by = me, end_reason = 'closed'
   where path_id = p_path and ended_at is null;
  update public.paths set status = 'closed', closed_by = me, closed_at = now() where id = p_path and status = 'open';
  return true;
end $$;
revoke all on function public.end_conversation(uuid) from public, anon;
grant execute on function public.end_conversation(uuid) to authenticated;

-- ───────────── 5. block and report ─────────────
-- Block the other person on this path: the conversation ends, the path closes, and the two never meet again.
-- The other person is told only that the conversation has ended.
create or replace function public.block_person(p_path uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; peer uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  insert into public.blocks (blocker_id, blocked_id, path_id) values (me, peer, p_path) on conflict do nothing;
  update public.conversations set ended_at = now(), ended_by = me, end_reason = 'blocked'
   where path_id = p_path and ended_at is null;
  update public.paths set status = 'closed', closed_by = me, closed_at = now() where id = p_path and status = 'open';
  return true;
end $$;
revoke all on function public.block_person(uuid) from public, anon;
grant execute on function public.block_person(uuid) to authenticated;

-- Report the other person on this path. Only the admin reads reports. Reporting does not block by itself.
create or replace function public.report_person(p_path uuid, p_category text, p_note text default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; peer uuid; note text := nullif(btrim(coalesce(p_note, '')), ''); recent int;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if p_category not in ('disrespect', 'pressure', 'inappropriate', 'not_genuine', 'safety', 'other') then
    raise exception 'Choose one of the reasons listed.';
  end if;
  if char_length(note) > 1000 then raise exception 'Keep the note under 1000 characters.'; end if;
  select count(*) into recent from public.reports r where r.reporter_id = me and r.created_at > now() - interval '24 hours';
  if recent >= 5 then raise exception 'You have sent several reports today. They have reached the admin.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  insert into public.reports (reporter_id, reported_id, path_id, category, note) values (me, peer, p_path, p_category, note);
  return true;
end $$;
revoke all on function public.report_person(uuid, text, text) from public, anon;
grant execute on function public.report_person(uuid, text, text) to authenticated;

-- ───────────── 6. retention (admin only) ─────────────
-- Deletes the messages and topic marks of conversations that ended more than p_days ago. Returns how many messages went.
-- Run it by hand in the SQL Editor:   select public.purge_ended_conversations();
-- Or every night, with the pg_cron extension switched on (Database > Extensions > pg_cron):
--   select cron.schedule('sukoon-purge', '30 2 * * *', 'select public.purge_ended_conversations()');
create or replace function public.purge_ended_conversations(p_days int default 30)
returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.topic_marks t using public.conversations c
   where t.path_id = c.path_id and c.ended_at < now() - make_interval(days => p_days);
  delete from public.messages m using public.conversations c
   where m.path_id = c.path_id and c.ended_at < now() - make_interval(days => p_days);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_ended_conversations(int) from public, anon, authenticated;

notify pgrst, 'reload schema';
select 'Sukoon step 6 is in place: the conversation, block, report and exclusive mode are ready.' as result;
