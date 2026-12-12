-- Sukoon, step 19 (v0.9.7): private chat. Nobody who runs the server can read a conversation (D-87).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 16.
--
-- What it adds:
--   chat_keys            each account's PUBLIC key. The private key never leaves the phone unlocked: it lives in
--                        the account's locked box, and travels to a new phone inside the locked copy (D-69).
--   set_chat_key(pub, replace)   the app sends its public key. A different key replaces the old one only when the
--                        app asks for it (the phone lost its key: a forgotten password). The change is counted,
--                        and the other person's app shows "Their security key changed".
--   my_chat_key()        this account's public key on the server, or null
--   chat_peer_key(path)  the other person's public key, for one of my own introductions
--   my_wali_key()        the public key of my wali (the one who accepted my invitation), for the shared copy
--   send_sealed(...)     a message locked on the phone. Every rule of send_chat still applies (open, the two
--                        people, the seven topics, the rate, a reply to a message of the same conversation,
--                        suspension). The server stores the locked bytes and a fingerprint (`frank`) that lets a
--                        report prove later what was sent, without revealing anything now.
--   sealed_copies        the copy for my wali (D-59), now locked on my phone for my wali's key:
--                        share_sealed_copy(path, box, upto), unshare_receipt(path), my_sealed_copies() (for a wali)
--   chat_since(...)      also says which messages are locked (`sealed`)
--   chat_settings        sealed_only: from now on the server refuses a message that is not locked.
-- On its FIRST run only, the messages written before this step (readable on the server) are erased, with the copies
-- shared with walis that were built from them (owner's choice, 12 Dec). The phones keep their own copy.
-- Rules enforced here:
--   * a public key is replaced only by its own account; the server never makes or holds a private key.
--   * only the two people can fetch each other's key, and only for an introduction they share.
--   * a sealed copy goes only to the wali who accepted the person's invitation.

-- ───────────── 1. tables and columns ─────────────
create table if not exists public.chat_keys (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  pub     text not null check (pub ~ '^[A-Za-z0-9_-]{80,100}$'),   -- an uncompressed P-256 point, base64url
  set_at  timestamptz not null default now(),
  changes int not null default 0
);
create table if not exists public.sealed_copies (
  path_id   uuid not null references public.conversations (path_id) on delete cascade,
  seeker_id uuid not null references public.profiles (id) on delete cascade,
  link_id   uuid not null references public.wali_links (id) on delete cascade,
  box       text not null check (char_length(box) between 40 and 3000000),
  upto_id   bigint not null,
  shared_at timestamptz not null default now(),
  primary key (path_id, seeker_id)
);
create table if not exists public.chat_settings (
  id          boolean primary key default true check (id),
  sealed_only boolean not null default true,
  erased_at   timestamptz
);
alter table public.chat_keys     enable row level security;
alter table public.sealed_copies enable row level security;
alter table public.chat_settings enable row level security;
revoke all on public.chat_keys, public.sealed_copies, public.chat_settings from anon, authenticated;

alter table public.messages add column if not exists sealed boolean not null default false;
alter table public.messages add column if not exists frank  text;
alter table public.messages drop constraint if exists messages_frank_hex;
alter table public.messages add constraint messages_frank_hex check (frank is null or frank ~ '^[0-9a-f]{64}$');
alter table public.messages drop constraint if exists messages_body_or_deleted;
alter table public.messages add constraint messages_body_or_deleted check (
  (deleted_at is null and not sealed and char_length(body) between 1 and 2000)
  or (deleted_at is null and sealed and char_length(body) between 30 and 12000)
  or (deleted_at is not null and body = '' and topic is null));

-- ───────────── 2. the first run: erase what the server could read ─────────────
do $$
begin
  if not exists (select 1 from public.chat_settings) then
    insert into public.chat_settings (id, sealed_only, erased_at) values (true, true, now());
    delete from public.chat_receipts;
    delete from public.messages where not sealed;
  end if;
end $$;

-- From now on a message must arrive locked. send_sealed opens the door for itself only, for one statement.
create or replace function public._guard_sealed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is null and not new.sealed
     and coalesce(current_setting('sukoon.sealing', true), '') <> 'on'
     and coalesce((select s.sealed_only from public.chat_settings s), true) then
    raise exception 'Please update Sukoon: chats are now private, and this version cannot lock messages.';
  end if;
  return new;
end $$;
revoke all on function public._guard_sealed() from public, anon, authenticated;
drop trigger if exists messages_sealed on public.messages;
create trigger messages_sealed before insert on public.messages for each row execute function public._guard_sealed();

-- ───────────── 3. keys ─────────────
create or replace function public.set_chat_key(p_pub text, p_replace boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); k public.chat_keys;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.profiles p where p.id = me) then raise exception 'Save your profile first.'; end if;
  if p_pub is null or p_pub !~ '^[A-Za-z0-9_-]{80,100}$' then raise exception 'That is not a security key.'; end if;
  select * into k from public.chat_keys c where c.user_id = me;
  if k.user_id is null then
    insert into public.chat_keys (user_id, pub) values (me, p_pub) returning * into k;
  elsif k.pub <> p_pub then
    if not coalesce(p_replace, false) then raise exception 'This account already has a different security key.'; end if;
    update public.chat_keys set pub = p_pub, set_at = now(), changes = changes + 1 where user_id = me returning * into k;
  end if;
  return jsonb_build_object('pub', k.pub, 'set_at', k.set_at, 'changes', k.changes);
end $$;
revoke all on function public.set_chat_key(text, boolean) from public, anon;
grant execute on function public.set_chat_key(text, boolean) to authenticated;

create or replace function public.my_chat_key() returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object('pub', c.pub, 'set_at', c.set_at, 'changes', c.changes)
    from public.chat_keys c where c.user_id = (select auth.uid())
$$;
revoke all on function public.my_chat_key() from public, anon;
grant execute on function public.my_chat_key() to authenticated;

create or replace function public.chat_peer_key(p_path uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; other uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  other := case when pth.a_id = me then pth.b_id else pth.a_id end;
  return (select jsonb_build_object('pub', c.pub, 'set_at', c.set_at, 'changes', c.changes)
            from public.chat_keys c where c.user_id = other);
end $$;
revoke all on function public.chat_peer_key(uuid) from public, anon;
grant execute on function public.chat_peer_key(uuid) to authenticated;

create or replace function public.my_wali_key() returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object('link_id', l.id, 'pub', c.pub, 'set_at', c.set_at)
    from public.wali_links l join public.chat_keys c on c.user_id = l.wali_id
   where l.seeker_id = (select auth.uid()) and l.status = 'accepted' and l.wali_id is not null
   limit 1
$$;
revoke all on function public.my_wali_key() from public, anon;
grant execute on function public.my_wali_key() to authenticated;

-- ───────────── 4. a locked message ─────────────
-- send_chat holds every rule (the two people, open, topics, rate, reply, suspension); its placeholder text is
-- replaced at once by the locked bytes, inside the same transaction, so nobody ever sees it.
create or replace function public.send_sealed(p_path uuid, p_body text, p_frank text, p_topic text default null, p_reply_to bigint default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare res jsonb; mid bigint;
begin
  if p_body is null or p_body !~ '^s1\.[0-9a-f]{8}\.[A-Za-z0-9_-]+$' or char_length(p_body) not between 30 and 12000 then
    raise exception 'That message is not locked properly. Please update Sukoon.';
  end if;
  if p_frank is null or p_frank !~ '^[0-9a-f]{64}$' then raise exception 'That message is not locked properly. Please update Sukoon.'; end if;
  perform set_config('sukoon.sealing', 'on', true);
  res := public.send_chat(p_path, '.', p_topic, p_reply_to);
  perform set_config('sukoon.sealing', '', true);
  mid := (res->>'id')::bigint;
  update public.messages set body = p_body, sealed = true, frank = p_frank where id = mid;
  return res;
end $$;
revoke all on function public.send_sealed(uuid, text, text, text, bigint) from public, anon;
grant execute on function public.send_sealed(uuid, text, text, text, bigint) to authenticated;

-- 05's chat_since, plus `sealed`, and the copy for the wali is now the sealed one.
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
        'id', m.id, 'mine', m.author_id = me, 'body', m.body, 'topic', m.topic, 'sealed', m.sealed,
        'reply_to', m.reply_to, 'deleted', m.deleted_at is not null, 'created_at', m.created_at) order by m.id)
      from (select * from public.messages m where m.path_id = p_path and m.id > coalesce(p_after, 0) order by m.id limit 500) m), '[]'::jsonb),
    'deleted', coalesce((select jsonb_agg(m.id order by m.id) from public.messages m
                          where m.path_id = p_path and m.deleted_at is not null), '[]'::jsonb),
    'family', public._family(p_path, me),
    'receipt', (select jsonb_build_object('shared_at', r.shared_at) from public.sealed_copies r where r.path_id = p_path and r.seeker_id = me));
end $$;
revoke all on function public.chat_since(uuid, bigint) from public, anon;
grant execute on function public.chat_since(uuid, bigint) to authenticated;

-- ───────────── 5. the copy for my wali, locked for my wali (D-59) ─────────────
create or replace function public.share_sealed_copy(p_path uuid, p_box text, p_upto bigint)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; lnk public.wali_links;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if not exists (select 1 from public.conversations c where c.path_id = p_path) then raise exception 'There is no conversation to share yet.'; end if;
  select * into lnk from public.wali_links l where l.seeker_id = me and l.status = 'accepted' and l.wali_id is not null;
  if lnk.id is null then raise exception 'You have no wali who has accepted your invitation.'; end if;
  if not exists (select 1 from public.chat_keys c where c.user_id = lnk.wali_id) then
    raise exception 'Your wali needs to open the updated Sukoon once before you can share.';
  end if;
  if p_box is null or p_box !~ '^w1\.' or char_length(p_box) not between 40 and 3000000 then raise exception 'That copy is not locked properly.'; end if;
  if p_upto is null or not exists (select 1 from public.messages m where m.id = p_upto and m.path_id = p_path) then
    raise exception 'There are no messages to share yet.';
  end if;
  insert into public.sealed_copies (path_id, seeker_id, link_id, box, upto_id) values (p_path, me, lnk.id, p_box, p_upto)
  on conflict (path_id, seeker_id) do update set link_id = excluded.link_id, box = excluded.box, upto_id = excluded.upto_id, shared_at = now();
  return jsonb_build_object('shared', true, 'shared_at', now());
end $$;
revoke all on function public.share_sealed_copy(uuid, text, bigint) from public, anon;
grant execute on function public.share_sealed_copy(uuid, text, bigint) to authenticated;

create or replace function public.unshare_receipt(p_path uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  delete from public.chat_receipts r where r.path_id = p_path and r.seeker_id = me;
  delete from public.sealed_copies r where r.path_id = p_path and r.seeker_id = me;
  return jsonb_build_object('shared', false);
end $$;
revoke all on function public.unshare_receipt(uuid) from public, anon;
grant execute on function public.unshare_receipt(uuid) to authenticated;

-- The old copy read the messages on the server; it can no longer. Older apps are told to update.
create or replace function public._guard_old_copy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select s.sealed_only from public.chat_settings s), true) then
    raise exception 'Please update Sukoon: chats are now private, and the copy for your wali is locked on your phone.';
  end if;
  return new;
end $$;
revoke all on function public._guard_old_copy() from public, anon, authenticated;
drop trigger if exists chat_receipts_sealed on public.chat_receipts;
create trigger chat_receipts_sealed before insert or update on public.chat_receipts for each row execute function public._guard_old_copy();

-- For a wali: each locked copy shared with them, and which of its messages were deleted for everyone since.
create or replace function public.my_sealed_copies() returns jsonb
language sql security definer stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('link_id', r.link_id, 'shared_at', r.shared_at, 'box', r.box,
           'deleted', coalesce((select jsonb_agg(m.id) from public.messages m
                                 where m.path_id = r.path_id and m.id <= r.upto_id and m.deleted_at is not null), '[]'::jsonb))
           order by r.shared_at desc), '[]'::jsonb)
    from public.sealed_copies r
    join public.wali_links l on l.id = r.link_id and l.seeker_id = r.seeker_id and l.status = 'accepted'
   where l.wali_id = (select auth.uid())
$$;
revoke all on function public.my_sealed_copies() from public, anon;
grant execute on function public.my_sealed_copies() to authenticated;

insert into public.schema_steps (step, script) values (19, '17_private_chat.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 19 is in place: chats are private. Messages are locked on the phones, and the server cannot read them.' as result;
