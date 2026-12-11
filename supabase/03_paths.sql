-- Sukoon, step 5: real people meet. Explore, interest, the shared path, the seven lights, "take it further".
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run 01 and 02 first.
--
-- What it adds
--   profiles.visible      a person is in Explore only once they have switched this on themselves
--   interests             "I would like to be introduced". Nobody ever reads another person's row. A withdrawn one still counts toward the daily limit
--   paths                 created the moment two interests meet; this is the shared path
--   light_answers         the seven written answers. Sealed once; the other's is shown only after both are sealed
--   path_choices          the private "would you like to take this further?" answer
--   no_wali_declarations  the reason and pledges for going on without a wali. Readable by its author and the admin only
--   path_waivers          "I am going on without a wali" on one path. The other side sees THAT, never why
-- Rules enforced here, in the database, not in the app
--   * you see other people only if you are visible yourself, only seekers of the other gender, only their card
--   * interest is secret until it is mutual; five new introductions in 24 hours at most
--   * a light is written in order, once, and never changed or removed
--   * the other person's answer to a light is returned only after both of you have sealed that light
--   * "take it further" needs all seven lights sealed by both; one yes reveals nothing; a no closes the path for both
--   * nothing is stored that the app does not need: no reasons for a no, no read receipts

-- Step 4 must have run first (B-22): stop here with a clear message instead of an error halfway through.
do $$ begin
  if to_regclass('public.wali_requests') is null then
    raise exception 'Step 4 is missing. Run 02_wali_requests.sql first, then run this file again.';
  end if;
end $$;

-- ───────────── 0. visibility, and a size limit on the card ─────────────
alter table public.profiles add column if not exists visible boolean not null default false;
grant update (visible) on public.profiles to authenticated;
alter table public.profiles drop constraint if exists profiles_card_size;
alter table public.profiles add constraint profiles_card_size check (octet_length(card::text) <= 30000);
alter table public.profiles drop constraint if exists profiles_card_object;
alter table public.profiles add constraint profiles_card_object check (jsonb_typeof(card) = 'object');
-- A chosen name is shown to other people. Keep markup characters and control characters out of it, here as well as in the app.
alter table public.profiles drop constraint if exists profiles_handle_plain;
alter table public.profiles add constraint profiles_handle_plain check (handle is null or handle !~ '[<>&"`\\[:cntrl:]]');

-- ───────────── 1. tables (reached only through the functions below) ─────────────
create table if not exists public.interests (
  from_id    uuid not null references public.profiles (id) on delete cascade,
  to_id      uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  withdrawn  boolean not null default false,
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
alter table public.interests add column if not exists withdrawn boolean not null default false;
create index if not exists interests_to on public.interests (to_id);

create table if not exists public.paths (
  id         uuid primary key default gen_random_uuid(),
  a_id       uuid not null references public.profiles (id) on delete cascade,   -- the one who was interested first
  b_id       uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'open' check (status in ('open', 'closed')),
  closed_by  uuid references public.profiles (id) on delete set null,
  closed_at  timestamptz,
  created_at timestamptz not null default now(),
  check (a_id <> b_id)
);
create unique index if not exists paths_one_per_pair on public.paths (least(a_id, b_id), greatest(a_id, b_id));
create index if not exists paths_a on public.paths (a_id);
create index if not exists paths_b on public.paths (b_id);

create table if not exists public.light_answers (
  path_id    uuid not null references public.paths (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  light      text not null check (light in ('niyyah', 'aaina', 'guftagu', 'sulh', 'ghar', 'deen', 'ufuq')),
  body       text not null check (char_length(body) between 1 and 1200),
  created_at timestamptz not null default now(),
  primary key (path_id, author_id, light)
);

create table if not exists public.path_choices (
  path_id    uuid not null references public.paths (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  further    boolean not null,
  chosen_at  timestamptz not null default now(),
  primary key (path_id, user_id)
);

create table if not exists public.no_wali_declarations (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  category   text not null check (category in ('none', 'unsafe', 'blocking', 'other')),
  reason     text not null check (char_length(reason) between 10 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.path_waivers (
  path_id    uuid not null references public.paths (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (path_id, user_id)
);

alter table public.interests            enable row level security;
alter table public.paths                enable row level security;
alter table public.light_answers        enable row level security;
alter table public.path_choices         enable row level security;
alter table public.no_wali_declarations enable row level security;
alter table public.path_waivers         enable row level security;
revoke all on public.interests, public.paths, public.light_answers, public.path_choices, public.no_wali_declarations, public.path_waivers from anon, authenticated;

-- The one table a person may read directly: their own reason for going on without a wali.
grant select on public.no_wali_declarations to authenticated;
drop policy if exists "no_wali: read own" on public.no_wali_declarations;
create policy "no_wali: read own" on public.no_wali_declarations for select to authenticated using ((select auth.uid()) = user_id);
-- Every other table has row security on and no policy at all: only the functions below can touch it.

-- ───────────── 2. helpers (not callable from the app) ─────────────
create or replace function public._lights() returns text[]
language sql immutable set search_path = '' as $$ select array['niyyah','aaina','guftagu','sulh','ghar','deen','ufuq'] $$;
revoke all on function public._lights() from public, anon, authenticated;

-- The path, if the signed-in person is one of its two members. Otherwise nothing.
create or replace function public._my_path(p_path uuid) returns public.paths
language sql stable security definer set search_path = '' as $$
  select p.* from public.paths p where p.id = p_path and (select auth.uid()) in (p.a_id, p.b_id)
$$;
revoke all on function public._my_path(uuid) from public, anon, authenticated;

-- ───────────── 3. Explore ─────────────
-- Other seekers of the other gender who have switched "visible" on, and only if I have too.
-- Nobody with whom I already have a path (open or closed) appears again.
create or replace function public.discover()
returns table (id uuid, handle text, gender text, card jsonb, interested boolean)
language plpgsql security definer stable set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  mine public.profiles;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mine from public.profiles x where x.id = me;
  if mine.id is null or mine.role <> 'seeker' or mine.gender is null or not mine.visible then return; end if;
  return query
    select p.id, p.handle, p.gender, p.card,
           exists (select 1 from public.interests i where i.from_id = me and i.to_id = p.id and not i.withdrawn)
      from public.profiles p
     where p.role = 'seeker' and p.visible and p.gender is not null and p.gender <> mine.gender and p.id <> me
       and not exists (select 1 from public.paths x where least(x.a_id, x.b_id) = least(me, p.id) and greatest(x.a_id, x.b_id) = greatest(me, p.id))
     order by p.created_at, p.id
     limit 60;
end $$;
revoke all on function public.discover() from public, anon;
grant execute on function public.discover() to authenticated;

-- "I would like to be introduced." Secret until it is mutual. When the other person already did the same,
-- the shared path is created in the same moment and both are told.
create or replace function public.express_interest(p_to uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me     uuid := (select auth.uid());
  mine   public.profiles;
  theirs public.profiles;
  pid    uuid;
  recent int;
  prior  public.interests;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mine   from public.profiles x where x.id = me;
  select * into theirs from public.profiles x where x.id = p_to;
  if mine.id is null or mine.role <> 'seeker' or not mine.visible then
    raise exception 'Switch on “Visible in Explore” (Me) before you ask to be introduced.';
  end if;
  if theirs.id is null or theirs.id = me or theirs.role <> 'seeker' or not theirs.visible
     or theirs.gender is null or mine.gender is null or theirs.gender = mine.gender then
    raise exception 'That person is not available.';
  end if;
  -- two people pressing at the same moment must still find each other
  perform pg_advisory_xact_lock(hashtextextended(least(me, p_to)::text || greatest(me, p_to)::text, 0));
  select p.id into pid from public.paths p where least(p.a_id, p.b_id) = least(me, p_to) and greatest(p.a_id, p.b_id) = greatest(me, p_to);
  if pid is not null then raise exception 'You already have an introduction with this person.'; end if;
  select * into prior from public.interests i where i.from_id = me and i.to_id = p_to;
  if prior.from_id is not null and not prior.withdrawn then
    return jsonb_build_object('mutual', false);
  elsif prior.from_id is not null then
    -- taking it back and pressing again is the same single introduction: it does not count twice
    update public.interests i set withdrawn = false where i.from_id = me and i.to_id = p_to;
  else
    select count(*) into recent from public.interests i where i.from_id = me and i.created_at > now() - interval '24 hours';
    if recent >= 5 then raise exception 'That is enough introductions for today. Come back tomorrow.'; end if;
    insert into public.interests (from_id, to_id) values (me, p_to);
  end if;
  if exists (select 1 from public.interests i where i.from_id = p_to and i.to_id = me and not i.withdrawn) then
    insert into public.paths (a_id, b_id) values (p_to, me) returning id into pid;
    return jsonb_build_object('mutual', true, 'path_id', pid);
  end if;
  return jsonb_build_object('mutual', false);
end $$;
revoke all on function public.express_interest(uuid) from public, anon;
grant execute on function public.express_interest(uuid) to authenticated;

create or replace function public.withdraw_interest(p_to uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n int;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  update public.interests i set withdrawn = true
   where i.from_id = me and i.to_id = p_to and not i.withdrawn
     and not exists (select 1 from public.paths p where least(p.a_id, p.b_id) = least(me, p_to) and greatest(p.a_id, p.b_id) = greatest(me, p_to));
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.withdraw_interest(uuid) from public, anon;
grant execute on function public.withdraw_interest(uuid) to authenticated;

-- My shared paths, with the other person's chosen name and card.
create or replace function public.my_paths()
returns table (path_id uuid, peer_id uuid, peer_handle text, peer_gender text, peer_card jsonb, status text, closed_by_me boolean, created_at timestamptz)
language sql security definer stable set search_path = '' as $$
  select p.id, o.id, o.handle, o.gender, o.card, p.status, coalesce(p.closed_by = (select auth.uid()), false), p.created_at
    from public.paths p
    join public.profiles o on o.id = case when p.a_id = (select auth.uid()) then p.b_id else p.a_id end
   where (select auth.uid()) in (p.a_id, p.b_id)
   order by p.created_at
$$;
revoke all on function public.my_paths() from public, anon;
grant execute on function public.my_paths() to authenticated;

-- ───────────── 4. the seven lights ─────────────
-- Written in order, once. Never changed, never removed.
create or replace function public.seal_light(p_path uuid, p_light text, p_body text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  pth  public.paths;
  idx  int;
  done int;
  body text := btrim(coalesce(p_body, ''));
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if pth.status <> 'open' then raise exception 'This introduction has come to rest.'; end if;
  idx := array_position(public._lights(), p_light);
  if idx is null then raise exception 'That is not one of the seven lights.'; end if;
  if char_length(body) < 1 or char_length(body) > 1200 then raise exception 'Write between 1 and 1200 characters.'; end if;
  select count(*) into done from public.light_answers a where a.path_id = p_path and a.author_id = me and a.light = any ((public._lights())[1:idx - 1]);
  if done < idx - 1 then raise exception 'The lights are written in order.'; end if;
  begin
    insert into public.light_answers (path_id, author_id, light, body) values (p_path, me, p_light, body);
  exception when unique_violation then
    raise exception 'You have already sealed this light.';
  end;
  return true;
end $$;
revoke all on function public.seal_light(uuid, text, text) from public, anon;
grant execute on function public.seal_light(uuid, text, text) to authenticated;

-- One row per light. The other person's text is returned only when BOTH of us have sealed that light.
create or replace function public.path_lights(p_path uuid)
returns table (light text, mine text, mine_at timestamptz, theirs_sealed boolean, theirs text, theirs_at timestamptz)
language plpgsql security definer stable set search_path = '' as $$
declare
  me  uuid := (select auth.uid());
  pth public.paths;
  peer uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  return query
    select l.light, m.body, m.created_at, (t.light is not null),
           case when m.light is not null then t.body end,
           case when m.light is not null then t.created_at end
      from unnest(public._lights()) with ordinality as l(light, n)
      left join public.light_answers m on m.path_id = p_path and m.author_id = me   and m.light = l.light
      left join public.light_answers t on t.path_id = p_path and t.author_id = peer and t.light = l.light
     order by l.n;
end $$;
revoke all on function public.path_lights(uuid) from public, anon;
grant execute on function public.path_lights(uuid) to authenticated;

-- ───────────── 5. where the path stands ─────────────
-- Everything the app needs to decide what to show, and nothing it should not know.
--   peer_further   only once BOTH of us have answered; a one-sided yes is invisible
--   peer_wali      only once both have said yes: approved / declined / none (no wali) / null (not answered yet)
create or replace function public.path_state(p_path uuid)
returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare
  me    uuid := (select auth.uid());
  pth   public.paths;
  peer  uuid;
  mine  int; theirs int; shown int;
  mf    boolean; pf boolean;
  pw    text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  select count(*) into mine   from public.light_answers a where a.path_id = p_path and a.author_id = me;
  select count(*) into theirs from public.light_answers a where a.path_id = p_path and a.author_id = peer;
  select count(*) into shown  from public.light_answers a where a.path_id = p_path and a.author_id = me
     and exists (select 1 from public.light_answers b where b.path_id = a.path_id and b.author_id = peer and b.light = a.light);
  select c.further into mf from public.path_choices c where c.path_id = p_path and c.user_id = me;
  select c.further into pf from public.path_choices c where c.path_id = p_path and c.user_id = peer;
  if mf is true and pf is true then
    if exists (select 1 from public.path_waivers w where w.path_id = p_path and w.user_id = peer) then pw := 'none';
    else
      select r.status into pw from public.wali_requests r where r.seeker_id = peer and r.ref = p_path::text;
      if pw = 'pending' then pw := null; end if;
    end if;
  end if;
  return jsonb_build_object(
    'status', pth.status,
    'closed_by_me', coalesce(pth.closed_by = me, false),
    'sealed_mine', mine, 'sealed_theirs', theirs, 'revealed', shown,
    'my_further', mf,
    'peer_further', case when mf is not null and pf is not null then pf end,
    'my_waiver', exists (select 1 from public.path_waivers w where w.path_id = p_path and w.user_id = me),
    'peer_wali', pw);
end $$;
revoke all on function public.path_state(uuid) from public, anon;
grant execute on function public.path_state(uuid) to authenticated;

-- "Would you like to take this further?" Needs all seven lights sealed by both of us.
-- A yes is kept private. A no closes the path for both, with no reason.
create or replace function public.choose_further(p_path uuid, p_yes boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  pth  public.paths;
  peer uuid;
  a int; b int;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if pth.status <> 'open' then raise exception 'This introduction has come to rest.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  select count(*) into a from public.light_answers x where x.path_id = p_path and x.author_id = me;
  select count(*) into b from public.light_answers x where x.path_id = p_path and x.author_id = peer;
  if a < 7 or b < 7 then raise exception 'All seven lights must be lit by both of you first.'; end if;
  if p_yes is null then raise exception 'Answer yes or no.'; end if;
  if exists (select 1 from public.path_choices c where c.path_id = p_path and c.user_id = me) then
    raise exception 'You have already answered this.';
  end if;
  insert into public.path_choices (path_id, user_id, further) values (p_path, me, p_yes);
  if not p_yes then
    update public.paths set status = 'closed', closed_by = me, closed_at = now() where id = p_path;
  end if;
  return public.path_state(p_path);
end $$;
revoke all on function public.choose_further(uuid, boolean) from public, anon;
grant execute on function public.choose_further(uuid, boolean) to authenticated;

-- Step back. Kindly, and with no reason passed on.
create or replace function public.end_path(p_path uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if pth.status = 'closed' then return false; end if;
  update public.paths set status = 'closed', closed_by = me, closed_at = now() where id = p_path;
  return true;
end $$;
revoke all on function public.end_path(uuid) from public, anon;
grant execute on function public.end_path(uuid) to authenticated;

-- ───────────── 6. going on without a wali ─────────────
-- The reason is stored for the admin and its author. The other side only ever learns THAT, through path_state.
create or replace function public.declare_no_wali(p_category text, p_reason text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); why text := btrim(coalesce(p_reason, ''));
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_category not in ('none', 'unsafe', 'blocking', 'other') then raise exception 'Choose one of the situations listed.'; end if;
  if char_length(why) < 10 or char_length(why) > 500 then raise exception 'Write your reason in a sentence or two.'; end if;
  insert into public.no_wali_declarations (user_id, category, reason) values (me, p_category, why)
    on conflict (user_id) do update set category = excluded.category, reason = excluded.reason, created_at = now();
  return true;
end $$;
revoke all on function public.declare_no_wali(text, text) from public, anon;
grant execute on function public.declare_no_wali(text, text) to authenticated;

-- Taking the declaration back removes the "no wali" waiver from every path that rested on it; each of those
-- needs a wali's approval again before it can go on.
create or replace function public.withdraw_no_wali()
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  delete from public.path_waivers w where w.user_id = me;
  delete from public.no_wali_declarations d where d.user_id = me;
  return true;
end $$;
revoke all on function public.withdraw_no_wali() from public, anon;
grant execute on function public.withdraw_no_wali() to authenticated;

create or replace function public.proceed_without_wali(p_path uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; peer uuid; mf boolean; pf boolean;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if pth.status <> 'open' then raise exception 'This introduction has come to rest.'; end if;
  if not exists (select 1 from public.no_wali_declarations d where d.user_id = me) then
    raise exception 'Give your reason and your word first.';
  end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  select c.further into mf from public.path_choices c where c.path_id = p_path and c.user_id = me;
  select c.further into pf from public.path_choices c where c.path_id = p_path and c.user_id = peer;
  if mf is not true or pf is not true then raise exception 'Both of you must first agree to take this further.'; end if;
  insert into public.path_waivers (path_id, user_id) values (p_path, me) on conflict do nothing;
  return true;
end $$;
revoke all on function public.proceed_without_wali(uuid) from public, anon;
grant execute on function public.proceed_without_wali(uuid) to authenticated;

notify pgrst, 'reload schema';
select 'Sukoon step 5 is in place: Explore, interest, the seven lights and “take it further” are ready.' as result;
