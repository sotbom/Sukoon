-- Sukoon, step 8 (v0.8.2): real photos, shown only when both people agree (D-61).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 05.
--
-- What it adds:
--   photos          one photo per person: a small JPEG (made on the phone, at most about 300 KB), stored as text.
--                   Nobody can read the table directly; only the functions below.
--   photo_reveals   "I agree to show my face to this person", one row per person per introduction (path).
-- Rules enforced here:
--   * a face is shown only inside an open introduction, only when BOTH have a photo and BOTH agreed.
--   * whether the other person agreed is never shown on its own: you learn it only when both faces appear.
--   * withdrawing hides both faces at once; changing or removing my photo withdraws every agreement I gave.
--   * a photo never appears in Explore, and a closed or blocked introduction shows nothing.

create table if not exists public.photos (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  data       text not null,
  updated_at timestamptz not null default now()
);
alter table public.photos drop constraint if exists photos_jpeg;
alter table public.photos add constraint photos_jpeg check (
  char_length(data) between 100 and 400000 and data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$');

create table if not exists public.photo_reveals (
  path_id   uuid not null references public.paths (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  agreed_at timestamptz not null default now(),
  primary key (path_id, user_id)
);
alter table public.photos        enable row level security;
alter table public.photo_reveals enable row level security;
revoke all on public.photos, public.photo_reveals from anon, authenticated;

-- My own photo: set (or change), remove, read.
create or replace function public.set_my_photo(p_data text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.profiles p where p.id = me and p.role = 'seeker') then raise exception 'Only a person looking for a match adds a photo.'; end if;
  if p_data is null or char_length(p_data) > 400000 or p_data !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'That photo could not be used. Choose a smaller picture.';
  end if;
  insert into public.photos (user_id, data) values (me, p_data)
  on conflict (user_id) do update set data = excluded.data, updated_at = now();
  delete from public.photo_reveals r where r.user_id = me;   -- a new face needs a new agreement
  return jsonb_build_object('has_photo', true);
end $$;
revoke all on function public.set_my_photo(text) from public, anon;
grant execute on function public.set_my_photo(text) to authenticated;

create or replace function public.clear_my_photo()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  delete from public.photos where user_id = me;
  delete from public.photo_reveals r where r.user_id = me;
  return jsonb_build_object('has_photo', false);
end $$;
revoke all on function public.clear_my_photo() from public, anon;
grant execute on function public.clear_my_photo() to authenticated;

drop function if exists public.my_photo();
create function public.my_photo()
returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object('photo', (select data from public.photos where user_id = (select auth.uid())))
$$;
revoke all on function public.my_photo() from public, anon;
grant execute on function public.my_photo() to authenticated;

-- Where a reveal stands for me on one introduction. `their_photo` only when both agreed (and both have one).
create or replace function public.photo_state(p_path uuid)
returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; other uuid; agreed int; open boolean;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  other := case when pth.a_id = me then pth.b_id else pth.a_id end;
  select count(*) into agreed from public.photo_reveals r
   where r.path_id = p_path and r.user_id in (me, other)
     and exists (select 1 from public.photos f where f.user_id = r.user_id);
  open := pth.status = 'open' and agreed = 2;
  return jsonb_build_object(
    'has_mine', exists (select 1 from public.photos f where f.user_id = me),
    'mine_agreed', exists (select 1 from public.photo_reveals r where r.path_id = p_path and r.user_id = me),
    'revealed', open,
    'their_photo', case when open then (select data from public.photos f where f.user_id = other) end);
end $$;
revoke all on function public.photo_state(uuid) from public, anon;
grant execute on function public.photo_state(uuid) to authenticated;

-- Agree to show my face on this introduction, or withdraw (which hides both faces at once).
create or replace function public.reveal_photo(p_path uuid, p_yes boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if p_yes then
    if pth.status <> 'open' then raise exception 'This introduction has closed.'; end if;
    if not exists (select 1 from public.photos f where f.user_id = me) then raise exception 'Add your photo first.'; end if;
    insert into public.photo_reveals (path_id, user_id) values (p_path, me) on conflict do nothing;
  else
    delete from public.photo_reveals r where r.path_id = p_path and r.user_id = me;
  end if;
  return public.photo_state(p_path);
end $$;
revoke all on function public.reveal_photo(uuid, boolean) from public, anon;
grant execute on function public.reveal_photo(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
select 'Sukoon step 8 is in place: real photos, shown only when both agree.' as result;
