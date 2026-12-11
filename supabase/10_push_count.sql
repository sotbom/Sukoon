-- Sukoon, step 12 (v0.8.9): a notification for every new message, with a count (D-74).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 09.
--
-- What it changes:
--   * every new message sends a notification again (step 9 sent at most one every 2 minutes, so after the
--     first one was cleared, the next messages seemed to send nothing).
--   * the words get a count of the messages since the person last opened the app:
--     "Someone messaged you", then "Someone messaged you (2)", "(3)", ... The count still names nobody.
--   * push_seen()  the app calls it when it is opened; the count starts again from there.

create table if not exists public.push_seen (
  user_id  uuid primary key references public.profiles (id) on delete cascade,
  seen_at  timestamptz not null default now()
);
alter table public.push_seen enable row level security;
revoke all on public.push_seen from anon, authenticated;

create or replace function public.push_seen()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  insert into public.push_seen (user_id, seen_at) values (me, now())
  on conflict (user_id) do update set seen_at = now();
  return jsonb_build_object('seen', true);
end $$;
revoke all on function public.push_seen() from public, anon;
grant execute on function public.push_seen() to authenticated;

-- Put one notification in the outbox (only for people with a phone registered). No more 2-minute wait.
create or replace function public._push(p_user uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or not exists (select 1 from public.push_tokens t where t.user_id = p_user) then return; end if;
  insert into public.push_outbox (user_id, kind) values (p_user, p_kind);
end $$;
revoke all on function public._push(uuid, text) from public, anon, authenticated;

-- Claims one unsent row: the words (with the count for messages), the count, the phones. Marks it sent.
create or replace function public.push_claim(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare row public.push_outbox; txt jsonb; n int := 1;
begin
  update public.push_outbox o set sent_at = now() where o.id = p_id and o.sent_at is null returning * into row;
  if row.id is null then return null; end if;
  delete from public.push_outbox o where o.created_at < now() - interval '7 days';   -- keep the outbox small
  txt := public.push_text(row.kind);
  if row.kind = 'message' then
    select count(*) into n from public.push_outbox o
     where o.user_id = row.user_id and o.kind = 'message' and o.id <= row.id
       and o.created_at > coalesce((select s.seen_at from public.push_seen s where s.user_id = row.user_id), '-infinity'::timestamptz);
    n := greatest(n, 1);
    if n > 1 then txt := jsonb_set(txt, '{body}', to_jsonb((txt->>'body') || ' (' || n || ')')); end if;
  end if;
  return jsonb_build_object('text', txt, 'kind', row.kind, 'count', n,
    'tokens', coalesce((select jsonb_agg(t.token) from public.push_tokens t where t.user_id = row.user_id), '[]'::jsonb));
end $$;
revoke all on function public.push_claim(bigint) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.push_claim(bigint) to service_role';
  end if;
end $$;

notify pgrst, 'reload schema';
select 'Sukoon step 12 is in place: every message is announced again, with a count.' as result;
