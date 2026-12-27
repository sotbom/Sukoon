-- Sukoon, step 35 (v0.19.0): one family number from each person, once both chose their families (D-116).
-- A migration (D-105): Supabase runs it by itself when the pull request that adds it is merged into main.
-- It runs after step 34 (20261227040000_step_34_report_block_explore.sql). Safe to run more than once.
--
-- Owner, 27 Dec: "Each person shares one family number". Each writes one number and whose it is; both numbers open
-- together, only after both have done it, and the couple pass them to their families. A wali is shown nothing new (D-53).
--   * family_numbers            one locked box per person and conversation. It is locked on the phone with the key of the
--                               conversation (as a message is, D-87), so nobody who runs the server can read a number.
--   * family_number(path)       where it stands: my box; whether theirs is there; their box only once both are there.
--   * give_family_number(path, box)   write or correct mine; without a box: take it back, until both are open.
-- Rules enforced here:
--   * only the two people of the path, only after families_at, only while the conversation is open.
--   * neither can read the other's box before giving their own.
--   * both boxes are deleted the moment the conversation ends, for whatever reason (ended, blocked, married, a wali's no).

create table if not exists public.family_numbers (
  path_id  uuid not null references public.conversations (path_id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  box      text not null check (char_length(box) <= 1500 and box ~ '^s1\.[0-9a-f]{8}\.[A-Za-z0-9_-]{40,}$'),
  given_at timestamptz not null default now(),
  primary key (path_id, user_id)
);
alter table public.family_numbers enable row level security;
revoke all on public.family_numbers from anon, authenticated;

create or replace function public._family_number(p_path uuid, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when c.path_id is null or c.families_at is null or c.ended_at is not null then jsonb_build_object('state', 'none')
    else jsonb_build_object('state', 'open',
      'mine', (select n.box from public.family_numbers n where n.path_id = p_path and n.user_id = p_me),
      'peer_given', exists (select 1 from public.family_numbers n where n.path_id = p_path and n.user_id <> p_me),
      -- theirs, only beside mine
      'theirs', (select n.box from public.family_numbers n where n.path_id = p_path and n.user_id <> p_me
                  and exists (select 1 from public.family_numbers m where m.path_id = p_path and m.user_id = p_me)))
    end
  from (select p_path as asked) q left join public.conversations c on c.path_id = q.asked
$$;
revoke all on function public._family_number(uuid, uuid) from public, anon, authenticated;

create or replace function public.family_number(p_path uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  return public._family_number(p_path, me);
end $$;
revoke all on function public.family_number(uuid) from public, anon;
grant execute on function public.family_number(uuid) to authenticated;

create or replace function public.give_family_number(p_path uuid, p_box text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; conv public.conversations;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  -- both at the same moment, or one while the conversation is ending: one after the other
  select * into conv from public.conversations c where c.path_id = p_path for update;
  if conv.path_id is null or conv.families_at is null then
    raise exception 'This comes after you both choose to take it to your families.';
  end if;
  if conv.ended_at is not null then raise exception 'This conversation has already ended.'; end if;
  if p_box is null then
    if (select count(*) from public.family_numbers n where n.path_id = p_path) = 2 then
      raise exception 'Both numbers are already open, so yours cannot be taken back. You can correct it.';
    end if;
    delete from public.family_numbers n where n.path_id = p_path and n.user_id = me;
  else
    if char_length(p_box) > 1500 or p_box !~ '^s1\.[0-9a-f]{8}\.[A-Za-z0-9_-]{40,}$' then
      raise exception 'The number must be locked on your phone first. Please update Sukoon.';
    end if;
    insert into public.family_numbers (path_id, user_id, box) values (p_path, me, p_box)
    on conflict (path_id, user_id) do update set box = excluded.box, given_at = now();
  end if;
  return public._family_number(p_path, me);
end $$;
revoke all on function public.give_family_number(uuid, text) from public, anon;
grant execute on function public.give_family_number(uuid, text) to authenticated;

-- Nothing is kept once the conversation is over.
create or replace function public._erase_family_numbers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.family_numbers n where n.path_id = new.path_id;
  return null;
end $$;
revoke all on function public._erase_family_numbers() from public, anon, authenticated;
drop trigger if exists conversations_erase_numbers on public.conversations;
create trigger conversations_erase_numbers after update on public.conversations
  for each row when (new.ended_at is not null) execute function public._erase_family_numbers();

insert into public.schema_steps (step, script) values (35, '20261227060000_step_35_family_numbers.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 35 is in place: after both choose their families, each can share one family number.' as result;
