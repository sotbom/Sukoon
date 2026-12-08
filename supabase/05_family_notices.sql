-- Sukoon, step 7 (v0.8.1): what a wali is shown, without names; reply and delete in the conversation.
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01, 02, 03 and 04.
--
-- What it changes (decision D-53):
--   my_wards()      a wali is no longer sent the chosen name of the person they stand beside.
--                   They get the relation and the person's gender, so the app can say "Your son".
--   wali_requests   a request never carries the other person's name: "about" is always
--                   'a potential spouse', also for requests sent by an older app, and old rows are cleaned.
--   messages        a reply points to one earlier message of the same conversation (reply_to);
--                   a person can delete their own message for everyone (deleted_at). The text is erased
--                   on the server, and both people see "This message was deleted." There is no
--                   "delete for me only" (owner request, D-57).
--   send_chat()     like send_message(), with an optional message to reply to
--   delete_message()  delete my own message for everyone, while the conversation is open
--   chat_since()    new messages after an id (with reply_to and deleted), and the ids of every deleted message,
--                   so a deletion also reaches the other phone
--   family_choices  "Take this forward to our families?" Each person answers once they have marked all seven
--                   topics talked through. The answer is private; when both say yes, conversations.families_at
--                   is set and both walis are told (D-58). A "yes" can be taken back until both said yes.
--   choose_family() the person's answer
--   ward_news()     for a wali: that their person and a potential spouse both wish to take it to the families
--   chat_receipts   a person shares a copy of their conversation with their own wali (D-59). It is not a frozen
--                   file: the wali reads the messages up to the moment of sharing, minus any deleted for everyone,
--                   and nothing once the messages are purged. No names: "Your son" and "a potential spouse".
--   share_receipt() / unshare_receipt() / my_receipts() (the wali's side)
--   my_notices()    what the app's Notices list shows (D-60), worked out from what is already stored:
--                   someone is interested (never who, D-54), mutual interest, both said "take it further",
--                   my wali approved, both wish to take it to the families, and the latest message from the
--                   other person. Nothing new is stored. The daily review notice is made on the phone.
-- Functions from 04 are not changed, so 04 can still be run again. Run 05 after 04.

-- 1. my_wards() without the name. The result columns change, so the old function is dropped first.
drop function if exists public.my_wards();
create function public.my_wards()
returns table (link_id uuid, relation text, gender text, accepted_at timestamptz)
language sql security definer stable set search_path = ''
as $$
  select l.id, l.relation, p.gender, l.accepted_at
    from public.wali_links l join public.profiles p on p.id = l.seeker_id
   where l.wali_id = (select auth.uid()) and l.status = 'accepted'
   order by l.accepted_at
$$;
revoke all on function public.my_wards() from public, anon;
grant execute on function public.my_wards() to authenticated;

-- 2. A request to a wali never names the other person.
create or replace function public._wali_request_no_name()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.about := 'a potential spouse';
  return new;
end $$;
revoke all on function public._wali_request_no_name() from public, anon, authenticated;

drop trigger if exists wali_requests_no_name on public.wali_requests;
create trigger wali_requests_no_name before insert or update of about on public.wali_requests
  for each row execute function public._wali_request_no_name();

update public.wali_requests set about = 'a potential spouse' where about <> 'a potential spouse';

-- 3. Reply to one message, and delete for everyone.
alter table public.messages add column if not exists reply_to bigint references public.messages (id) on delete set null;
alter table public.messages add column if not exists deleted_at timestamptz;
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages drop constraint if exists messages_body_or_deleted;
alter table public.messages add constraint messages_body_or_deleted check (
  (deleted_at is null and char_length(body) between 1 and 2000) or (deleted_at is not null and body = '' and topic is null));

create or replace function public.send_chat(p_path uuid, p_body text, p_topic text default null, p_reply_to bigint default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare res jsonb;
begin
  if p_reply_to is not null and not exists (
       select 1 from public.messages m where m.id = p_reply_to and m.path_id = p_path and m.deleted_at is null) then
    raise exception 'That message cannot be replied to.';
  end if;
  res := public.send_message(p_path, p_body, p_topic);   -- every rule of 04: the two people, open, length, rate
  if p_reply_to is not null then
    update public.messages set reply_to = p_reply_to where id = (res->>'id')::bigint;
  end if;
  return res || jsonb_build_object('reply_to', p_reply_to);
end $$;
revoke all on function public.send_chat(uuid, text, text, bigint) from public, anon;
grant execute on function public.send_chat(uuid, text, text, bigint) to authenticated;

create or replace function public.delete_message(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); msg public.messages;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into msg from public.messages m where m.id = p_id;
  if msg.id is null or msg.author_id <> me then raise exception 'You can only delete your own messages.'; end if;
  perform public._recheck(msg.path_id);
  if not exists (select 1 from public.conversations c where c.path_id = msg.path_id and c.ended_at is null) then
    raise exception 'This conversation is not open.';
  end if;
  if msg.deleted_at is null then
    update public.messages set body = '', topic = null, deleted_at = now() where id = p_id;
  end if;
  return jsonb_build_object('id', p_id, 'deleted', true);
end $$;
revoke all on function public.delete_message(bigint) from public, anon;
grant execute on function public.delete_message(bigint) to authenticated;

-- 4. "Take this forward to our families?" (D-58)
alter table public.conversations add column if not exists families_at timestamptz;
create table if not exists public.family_choices (
  path_id  uuid not null references public.conversations (path_id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  chose_at timestamptz not null default now(),
  primary key (path_id, user_id)
);
alter table public.family_choices enable row level security;
revoke all on public.family_choices from anon, authenticated;

-- What one person may know: their own answer, and whether both said yes. Never the other's answer alone.
create or replace function public._family(p_path uuid, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mine', exists (select 1 from public.family_choices f where f.path_id = p_path and f.user_id = p_me),
    'both', c.families_at is not null,
    'at', c.families_at,
    'ready', (select count(distinct t.topic) from public.topic_marks t where t.path_id = p_path and t.user_id = p_me) = 7)
  from public.conversations c where c.path_id = p_path
$$;
revoke all on function public._family(uuid, uuid) from public, anon, authenticated;

create or replace function public.choose_family(p_path uuid, p_yes boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; c public.conversations; n int;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  perform public._recheck(p_path);
  select * into c from public.conversations x where x.path_id = p_path for update;
  if c.path_id is null or c.ended_at is not null then raise exception 'This conversation is not open.'; end if;
  if c.families_at is not null then return public._family(p_path, me); end if;   -- both already said yes: final
  if (select count(distinct t.topic) from public.topic_marks t where t.path_id = p_path and t.user_id = me) < 7 then
    raise exception 'Mark all seven lights as talked through first.';
  end if;
  if p_yes then
    insert into public.family_choices (path_id, user_id) values (p_path, me) on conflict do nothing;
    select count(*) into n from public.family_choices f where f.path_id = p_path and f.user_id in (pth.a_id, pth.b_id);
    if n = 2 then update public.conversations set families_at = now() where path_id = p_path; end if;
  else
    delete from public.family_choices f where f.path_id = p_path and f.user_id = me;
  end if;
  return public._family(p_path, me);
end $$;
revoke all on function public.choose_family(uuid, boolean) from public, anon;
grant execute on function public.choose_family(uuid, boolean) to authenticated;

-- For a wali: the people they stand beside whose conversation reached "both wish to take it to the families".
-- No names, no messages: only the link (so the app says "Your son"), and when.
create or replace function public.ward_news()
returns table (link_id uuid, kind text, at timestamptz)
language sql security definer stable set search_path = '' as $$
  select l.id, 'families'::text, c.families_at
    from public.wali_links l
    join public.paths p on l.seeker_id in (p.a_id, p.b_id)
    join public.conversations c on c.path_id = p.id
   where l.wali_id = (select auth.uid()) and l.status = 'accepted' and c.families_at is not null
   order by c.families_at desc
$$;
revoke all on function public.ward_news() from public, anon;
grant execute on function public.ward_news() to authenticated;

-- 5. A copy of the conversation for my own wali (D-59)
create table if not exists public.chat_receipts (
  path_id   uuid not null references public.conversations (path_id) on delete cascade,
  seeker_id uuid not null references public.profiles (id) on delete cascade,
  link_id   uuid not null references public.wali_links (id) on delete cascade,
  upto_id   bigint not null,
  shared_at timestamptz not null default now(),
  primary key (path_id, seeker_id)
);
alter table public.chat_receipts enable row level security;
revoke all on public.chat_receipts from anon, authenticated;

-- Share (or bring up to date) a copy with the wali who accepted my invitation.
create or replace function public.share_receipt(p_path uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; lnk public.wali_links; upto bigint;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if not exists (select 1 from public.conversations c where c.path_id = p_path) then raise exception 'There is no conversation to share yet.'; end if;
  select * into lnk from public.wali_links l where l.seeker_id = me and l.status = 'accepted' and l.wali_id is not null;
  if lnk.id is null then raise exception 'You have no wali who has accepted your invitation.'; end if;
  select max(m.id) into upto from public.messages m where m.path_id = p_path;
  if upto is null then raise exception 'There are no messages to share yet.'; end if;
  insert into public.chat_receipts (path_id, seeker_id, link_id, upto_id) values (p_path, me, lnk.id, upto)
  on conflict (path_id, seeker_id) do update set link_id = excluded.link_id, upto_id = excluded.upto_id, shared_at = now();
  return jsonb_build_object('shared', true, 'shared_at', now());
end $$;
revoke all on function public.share_receipt(uuid) from public, anon;
grant execute on function public.share_receipt(uuid) to authenticated;

create or replace function public.unshare_receipt(p_path uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  delete from public.chat_receipts r where r.path_id = p_path and r.seeker_id = me;
  return jsonb_build_object('shared', false);
end $$;
revoke all on function public.unshare_receipt(uuid) from public, anon;
grant execute on function public.unshare_receipt(uuid) to authenticated;

-- For a wali: each copy shared with them. `mine` = written by the person they stand beside. No names.
create or replace function public.my_receipts()
returns table (link_id uuid, shared_at timestamptz, lines jsonb)
language sql security definer stable set search_path = '' as $$
  select r.link_id, r.shared_at,
         coalesce((select jsonb_agg(jsonb_build_object('mine', m.author_id = r.seeker_id, 'body', m.body, 'at', m.created_at) order by m.id)
                     from public.messages m
                    where m.path_id = r.path_id and m.id <= r.upto_id and m.deleted_at is null), '[]'::jsonb)
    from public.chat_receipts r
    join public.wali_links l on l.id = r.link_id and l.seeker_id = r.seeker_id and l.status = 'accepted'
   where l.wali_id = (select auth.uid())
   order by r.shared_at desc
$$;
revoke all on function public.my_receipts() from public, anon;
grant execute on function public.my_receipts() to authenticated;

-- 6. Notices inside the app (D-60). `peer` and `handle` are given only where the two already know each other.
create or replace function public.my_notices()
returns table (kind text, peer uuid, handle text, at timestamptz)
language sql security definer stable set search_path = '' as $$
  with me as (select (select auth.uid()) as id),
  mine as (
    select p.*, case when p.a_id = me.id then p.b_id else p.a_id end as other
      from public.paths p, me where me.id in (p.a_id, p.b_id)
  ),
  ev as (
    -- someone is interested in me, it is not mutual, and not withdrawn: never who
    select 'interest'::text as kind, null::uuid as peer, i.created_at as at
      from public.interests i, me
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
  )
  select ev.kind, ev.peer, pr.handle, ev.at
    from ev left join public.profiles pr on pr.id = ev.peer
   where ev.at is not null and ev.at > now() - interval '30 days'
   order by ev.at desc
   limit 50
$$;
revoke all on function public.my_notices() from public, anon;
grant execute on function public.my_notices() to authenticated;

create or replace function public.chat_since(p_path uuid, p_after bigint default 0)
returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  return jsonb_build_object(
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'mine', m.author_id = me, 'body', m.body, 'topic', m.topic,
        'reply_to', m.reply_to, 'deleted', m.deleted_at is not null, 'created_at', m.created_at) order by m.id)
      from (select * from public.messages m where m.path_id = p_path and m.id > coalesce(p_after, 0) order by m.id limit 500) m), '[]'::jsonb),
    'deleted', coalesce((select jsonb_agg(m.id order by m.id) from public.messages m
                          where m.path_id = p_path and m.deleted_at is not null), '[]'::jsonb),
    'family', public._family(p_path, me),
    'receipt', (select jsonb_build_object('shared_at', r.shared_at) from public.chat_receipts r where r.path_id = p_path and r.seeker_id = me));
end $$;
revoke all on function public.chat_since(uuid, bigint) from public, anon;
grant execute on function public.chat_since(uuid, bigint) to authenticated;

notify pgrst, 'reload schema';
select 'Sukoon step 7 is in place: walis see no names; reply, delete for everyone, the families question, a copy for your wali, and notices.' as result;
