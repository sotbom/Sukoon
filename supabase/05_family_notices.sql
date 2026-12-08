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
                          where m.path_id = p_path and m.deleted_at is not null), '[]'::jsonb));
end $$;
revoke all on function public.chat_since(uuid, bigint) from public, anon;
grant execute on function public.chat_since(uuid, bigint) to authenticated;

notify pgrst, 'reload schema';
select 'Sukoon step 7 is in place: walis see no names; reply and delete for everyone.' as result;
