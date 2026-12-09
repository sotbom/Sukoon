-- Sukoon, step 9 (v0.8.3): notifications while the app is closed (D-62).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 06. Then deploy the Edge Function "push" and add the database webhook
-- (see docs/PUSH_SETUP.md).
--
-- What it adds:
--   push_tokens   the phones a person allowed to receive notifications (one Firebase token per phone)
--   push_outbox   one row per notification to send: WHO and WHAT KIND, never a name or a message.
--                 Triggers below fill it; the Edge Function "push" sends each row once and marks it sent.
-- Rules enforced here:
--   * the words on a phone's lock screen are fixed per kind and name nobody (see push_text()).
--     A new message shows only "Someone messaged you".
--   * someone's interest gives no hint of who; it is not sent when it makes the interest mutual
--     (then both get the "mutual" notice instead).
--   * at most one message notification per person every 2 minutes.

create table if not exists public.push_tokens (
  token      text primary key check (char_length(token) between 20 and 4096),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on public.push_tokens (user_id);

create table if not exists public.push_outbox (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('interest', 'mutual', 'further', 'wali_approved', 'families', 'message', 'wali_request', 'wali_news')),
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index if not exists push_outbox_pending on public.push_outbox (user_id, kind, created_at) where sent_at is null;
alter table public.push_tokens enable row level security;
alter table public.push_outbox enable row level security;
revoke all on public.push_tokens, public.push_outbox from anon, authenticated;

-- The fixed words for each kind. Nothing about a person is ever added to them.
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
  end
$$;
revoke all on function public.push_text(text) from public, anon, authenticated;

-- The app saves this phone's token after the person allows notifications, and removes it on sign-out.
create or replace function public.save_push_token(p_token text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_token is null or char_length(p_token) not between 20 and 4096 or p_token !~ '^[A-Za-z0-9_:\-]+$' then
    raise exception 'That is not a notification token.';
  end if;
  insert into public.push_tokens (token, user_id) values (p_token, me)
  on conflict (token) do update set user_id = me, updated_at = now();   -- a phone now used by another account
  return jsonb_build_object('saved', true);
end $$;
revoke all on function public.save_push_token(text) from public, anon;
grant execute on function public.save_push_token(text) to authenticated;

create or replace function public.forget_push_token(p_token text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  delete from public.push_tokens t where t.token = p_token and t.user_id = me;
  return jsonb_build_object('saved', false);
end $$;
revoke all on function public.forget_push_token(text) from public, anon;
grant execute on function public.forget_push_token(text) to authenticated;

-- Put one notification in the outbox (only for people with a phone registered).
create or replace function public._push(p_user uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or not exists (select 1 from public.push_tokens t where t.user_id = p_user) then return; end if;
  if p_kind = 'message' and exists (select 1 from public.push_outbox o where o.user_id = p_user and o.kind = 'message'
                                       and o.created_at > now() - interval '2 minutes') then return; end if;
  insert into public.push_outbox (user_id, kind) values (p_user, p_kind);
end $$;
revoke all on function public._push(uuid, text) from public, anon, authenticated;

-- ───────────── the triggers that fill the outbox ─────────────
create or replace function public._push_interest() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.withdrawn then return new; end if;
  if tg_op = 'UPDATE' and not old.withdrawn then return new; end if;   -- nothing new
  -- if they were already interested, this makes it mutual: the "mutual" notice covers it
  if exists (select 1 from public.interests i where i.from_id = new.to_id and i.to_id = new.from_id and not i.withdrawn) then return new; end if;
  perform public._push(new.to_id, 'interest');
  return new;
end $$;
drop trigger if exists interests_push on public.interests;
create trigger interests_push after insert or update of withdrawn on public.interests
  for each row execute function public._push_interest();

create or replace function public._push_path() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public._push(new.a_id, 'mutual');
  perform public._push(new.b_id, 'mutual');
  return new;
end $$;
drop trigger if exists paths_push on public.paths;
create trigger paths_push after insert on public.paths for each row execute function public._push_path();

create or replace function public._push_choice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pth public.paths;
begin
  if not new.further then return new; end if;
  select * into pth from public.paths p where p.id = new.path_id;
  if (select count(*) from public.path_choices c where c.path_id = new.path_id and c.further) = 2 then
    perform public._push(pth.a_id, 'further');
    perform public._push(pth.b_id, 'further');
  end if;
  return new;
end $$;
drop trigger if exists path_choices_push on public.path_choices;
create trigger path_choices_push after insert or update of further on public.path_choices
  for each row execute function public._push_choice();

create or replace function public._push_wali() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then perform public._push(new.wali_id, 'wali_request');
  elsif new.status = 'approved' and old.status is distinct from 'approved' then perform public._push(new.seeker_id, 'wali_approved');
  end if;
  return new;
end $$;
drop trigger if exists wali_requests_push on public.wali_requests;
create trigger wali_requests_push after insert or update of status on public.wali_requests
  for each row execute function public._push_wali();

create or replace function public._push_families() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pth public.paths; w uuid;
begin
  if new.families_at is null or old.families_at is not null then return new; end if;
  select * into pth from public.paths p where p.id = new.path_id;
  perform public._push(pth.a_id, 'families');
  perform public._push(pth.b_id, 'families');
  for w in select l.wali_id from public.wali_links l
            where l.seeker_id in (pth.a_id, pth.b_id) and l.status = 'accepted' and l.wali_id is not null loop
    perform public._push(w, 'wali_news');
  end loop;
  return new;
end $$;
drop trigger if exists conversations_push on public.conversations;
create trigger conversations_push after update of families_at on public.conversations
  for each row execute function public._push_families();

create or replace function public._push_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pth public.paths;
begin
  select * into pth from public.paths p where p.id = new.path_id;
  perform public._push(case when pth.a_id = new.author_id then pth.b_id else pth.a_id end, 'message');
  return new;
end $$;
drop trigger if exists messages_push on public.messages;
create trigger messages_push after insert on public.messages for each row execute function public._push_message();

-- ───────────── for the Edge Function "push" (service role only) ─────────────
-- Claims one unsent row: returns the words and the phones to send them to, and marks it sent.
-- Called with the row id from the webhook. A forged call can only send a row that is really waiting.
create or replace function public.push_claim(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare row public.push_outbox;
begin
  update public.push_outbox o set sent_at = now() where o.id = p_id and o.sent_at is null returning * into row;
  if row.id is null then return null; end if;
  delete from public.push_outbox o where o.created_at < now() - interval '7 days';   -- keep the outbox small
  return jsonb_build_object('text', public.push_text(row.kind), 'kind', row.kind,
    'tokens', coalesce((select jsonb_agg(t.token) from public.push_tokens t where t.user_id = row.user_id), '[]'::jsonb));
end $$;
revoke all on function public.push_claim(bigint) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.push_claim(bigint) to service_role';
  end if;
end $$;

-- A phone that Firebase says is gone.
create or replace function public.push_drop_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token
$$;
revoke all on function public.push_drop_token(text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.push_drop_token(text) to service_role';
  end if;
end $$;

notify pgrst, 'reload schema';
select 'Sukoon step 9 is in place: notifications while the app is closed are ready to send.' as result;
