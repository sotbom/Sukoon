-- Sukoon, step 1: accounts' own data and the link between a person and their wali.
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run.
-- It is safe to run more than once.
--
-- What it creates:
--   profiles    one row per account: role (seeker or wali), the chosen name, and the card as the person shares it
--   wali_links  a seeker's invitation to their wali, and the wali's acceptance of it
-- Rules enforced here, not in the app:
--   * a person reads and changes only their own profile, and can never change their role
--   * a seeker sees only their own invitation; a wali sees only invitations they have accepted
--   * an invitation is accepted by its code, by a wali, once; nobody can list other people's codes

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        text not null check (role in ('seeker', 'wali')),
  handle      text check (char_length(handle) between 3 and 40),
  gender      text check (gender in ('woman', 'man')),
  card        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.wali_links (
  id          uuid primary key default gen_random_uuid(),
  seeker_id   uuid not null references public.profiles (id) on delete cascade,
  code        text not null unique check (char_length(code) between 8 and 24),
  relation    text check (char_length(relation) <= 40),
  wali_id     uuid references public.profiles (id) on delete set null,
  status      text not null default 'invited' check (status in ('invited', 'accepted')),
  created_at  timestamptz not null default now(),
  accepted_at timestamptz
);
-- one wali at a time for each seeker
create unique index if not exists wali_links_one_per_seeker on public.wali_links (seeker_id);
create index if not exists wali_links_wali on public.wali_links (wali_id);

alter table public.profiles   enable row level security;
alter table public.wali_links enable row level security;

-- Signed-in people only. Visitors who are not signed in get nothing.
revoke all on public.profiles, public.wali_links from anon, authenticated;
grant select, insert on public.profiles to authenticated;
grant update (handle, gender, card, updated_at) on public.profiles to authenticated;   -- not role, not id
grant select, insert, delete on public.wali_links to authenticated;

drop policy if exists "profiles: read own"   on public.profiles;
drop policy if exists "profiles: create own" on public.profiles;
drop policy if exists "profiles: change own" on public.profiles;
create policy "profiles: read own"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: create own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles: change own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "wali_links: seeker reads own"   on public.wali_links;
drop policy if exists "wali_links: wali reads theirs"  on public.wali_links;
drop policy if exists "wali_links: seeker invites"     on public.wali_links;
drop policy if exists "wali_links: seeker removes own" on public.wali_links;
create policy "wali_links: seeker reads own"   on public.wali_links for select to authenticated using ((select auth.uid()) = seeker_id);
create policy "wali_links: wali reads theirs"  on public.wali_links for select to authenticated using ((select auth.uid()) = wali_id);
create policy "wali_links: seeker invites"     on public.wali_links for insert to authenticated
  with check ((select auth.uid()) = seeker_id and wali_id is null and status = 'invited' and accepted_at is null
              and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'seeker'));
create policy "wali_links: seeker removes own" on public.wali_links for delete to authenticated using ((select auth.uid()) = seeker_id);

-- A wali accepts an invitation by typing its code. Runs with the table owner's rights so that the wali
-- never needs permission to search invitations: they can only succeed with a code they were given.
create or replace function public.accept_wali_invite(p_code text)
returns public.wali_links
language plpgsql security definer set search_path = ''
as $$
declare
  me   uuid := (select auth.uid());
  link public.wali_links;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.profiles p where p.id = me and p.role = 'wali') then
    raise exception 'Only a wali account can accept an invitation.';
  end if;
  update public.wali_links l
     set wali_id = me, status = 'accepted', accepted_at = now()
   where l.code = upper(trim(p_code)) and l.status = 'invited' and l.wali_id is null and l.seeker_id <> me
  returning l.* into link;
  if link.id is null then raise exception 'That code is not valid, or has already been used.'; end if;
  return link;
end $$;
revoke all on function public.accept_wali_invite(text) from public, anon;
grant execute on function public.accept_wali_invite(text) to authenticated;

select 'Sukoon step 1 is in place: profiles and wali_links are ready.' as result;
