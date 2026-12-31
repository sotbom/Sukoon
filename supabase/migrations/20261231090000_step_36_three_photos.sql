-- Sukoon, step 36 (v0.22.0): three photos of the same person, one main and two from other angles (D-120).
-- A migration (D-105): Supabase runs it by itself when the pull request that adds it is merged into main.
-- It runs after step 35 (20261227060000_step_35_family_numbers.sql). Safe to run more than once.
--
-- Owner, 31 Dec: "our app should ask for 3 pics, one would be main, and other two would be secondary but mandatory,
-- coz sometimes people upload their photoshoped pic". One picture is easy to flatter; three from different angles are not.
--   * photo_angles              the second and third photo. The main one stays in public.photos (step 8).
--   * set_my_photo_at(slot, d)  set or change photo 1 (main), 2 or 3. set_my_photo(d) stays, for older apps: it is slot 1.
--   * make_main_photo(slot)     photo 2 or 3 changes places with the main one.
--   * my_photo, photo_state, photo_brief, report_photo_at and the admins' two functions now know all three.
-- Rules enforced here:
--   * a new "yes, show my photos" needs all three. Agreements given before this step are kept.
--   * sending interest needs all three, once all seven lights are lit (section 5).
--   * the main photo comes first, and the same picture cannot be used twice.
--   * all else as before (D-61, D-103): shown only inside an open introduction when BOTH agreed; a new or changed
--     photo withdraws every agreement its owner gave; whether the other agreed is never shown on its own.

create table if not exists public.photo_angles (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  slot       int  not null check (slot in (2, 3)),
  data       text not null check (char_length(data) between 100 and 400000 and data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'),
  updated_at timestamptz not null default now(),
  primary key (user_id, slot)
);
alter table public.photo_angles enable row level security;
revoke all on public.photo_angles from anon, authenticated;
drop trigger if exists photo_angles_pilot on public.photo_angles;
create trigger photo_angles_pilot before insert or update on public.photo_angles
  for each row execute function public._guard_photo_pilot();   -- only pilot members store photos (step 26)

-- [main, second, third], null where there is none; and how many there are.
create or replace function public._photos(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_array(
    (select f.data from public.photos f where f.user_id = p_user),
    (select g.data from public.photo_angles g where g.user_id = p_user and g.slot = 2),
    (select g.data from public.photo_angles g where g.user_id = p_user and g.slot = 3))
$$;
revoke all on function public._photos(uuid) from public, anon, authenticated;
create or replace function public._photo_count(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.photos f where f.user_id = p_user)::int
       + (select count(*) from public.photo_angles g where g.user_id = p_user)::int
$$;
revoke all on function public._photo_count(uuid) from public, anon, authenticated;
-- All three are needed. photos_first is a switch for the older local tests, as `gate` is (step 27): off, one photo is
-- enough and interest needs none. Nobody can read or change it from the app.
alter table public.light_settings add column if not exists photos_first boolean not null default true;
create or replace function public._three_needed() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.photos_first from public.light_settings s where s.id), true)
$$;
revoke all on function public._three_needed() from public, anon, authenticated;
create or replace function public._photos_ready(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public._photo_count(p_user) >= case when public._three_needed() then 3 else 1 end
$$;
revoke all on function public._photos_ready(uuid) from public, anon, authenticated;

-- ───────────── 1. my own photos ─────────────
create or replace function public.set_my_photo_at(p_slot int, p_data text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.profiles p where p.id = me and p.role = 'seeker') then raise exception 'Only a person looking for a match adds a photo.'; end if;
  if p_slot is null or p_slot not in (1, 2, 3) then raise exception 'There are three places for a photo.'; end if;
  if p_data is null or char_length(p_data) not between 100 and 400000 or p_data !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'That photo could not be used. Choose a smaller picture.';
  end if;
  if p_slot > 1 and not exists (select 1 from public.photos f where f.user_id = me) then raise exception 'Add your main photo first.'; end if;
  if (p_slot <> 1 and exists (select 1 from public.photos f where f.user_id = me and f.data = p_data))
     or exists (select 1 from public.photo_angles g where g.user_id = me and g.slot <> p_slot and g.data = p_data) then
    raise exception 'You have already added this picture. Choose a different one.';
  end if;
  if p_slot = 1 then
    insert into public.photos (user_id, data) values (me, p_data)
    on conflict (user_id) do update set data = excluded.data, updated_at = now();
  else
    insert into public.photo_angles (user_id, slot, data) values (me, p_slot, p_data)
    on conflict (user_id, slot) do update set data = excluded.data, updated_at = now();
  end if;
  delete from public.photo_reveals r where r.user_id = me;   -- a new picture needs a new agreement
  return jsonb_build_object('has_photo', true, 'count', public._photo_count(me));
end $$;
revoke all on function public.set_my_photo_at(int, text) from public, anon;
grant execute on function public.set_my_photo_at(int, text) to authenticated;

create or replace function public.set_my_photo(p_data text) returns jsonb
language sql security definer set search_path = '' as $$ select public.set_my_photo_at(1, p_data) $$;
revoke all on function public.set_my_photo(text) from public, anon;
grant execute on function public.set_my_photo(text) to authenticated;

-- The same three pictures in another order, so agreements stay. The new times make the other phone fetch them again.
create or replace function public.make_main_photo(p_slot int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); was text; other text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select f.data into was from public.photos f where f.user_id = me for update;
  select g.data into other from public.photo_angles g where g.user_id = me and g.slot = p_slot for update;
  if was is null or other is null then raise exception 'There is no photo there yet.'; end if;
  update public.photos set data = other, updated_at = now() where user_id = me;
  update public.photo_angles set data = was, updated_at = now() where user_id = me and slot = p_slot;
  return jsonb_build_object('has_photo', true, 'count', public._photo_count(me));
end $$;
revoke all on function public.make_main_photo(int) from public, anon;
grant execute on function public.make_main_photo(int) to authenticated;

create or replace function public.clear_my_photo() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  delete from public.photos where user_id = me;
  delete from public.photo_angles where user_id = me;
  delete from public.photo_reveals r where r.user_id = me;
  return jsonb_build_object('has_photo', false, 'count', 0);
end $$;
revoke all on function public.clear_my_photo() from public, anon;
grant execute on function public.clear_my_photo() to authenticated;

create or replace function public.my_photo() returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object('photo', p.list->0, 'photos', p.list) from (select public._photos((select auth.uid())) as list) p
$$;
revoke all on function public.my_photo() from public, anon;
grant execute on function public.my_photo() to authenticated;

-- ───────────── 2. between two people ─────────────
-- has_mine now means: all three of mine are there, so I may agree. their_photo (the main one) stays for older apps.
create or replace function public.photo_state(p_path uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; other uuid; agreed int; open boolean; theirs jsonb;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  other := case when pth.a_id = me then pth.b_id else pth.a_id end;
  select count(*) into agreed from public.photo_reveals r
   where r.path_id = p_path and r.user_id in (me, other)
     and exists (select 1 from public.photos f where f.user_id = r.user_id);
  open := pth.status = 'open' and agreed = 2;
  if open then theirs := public._photos(other); end if;
  return jsonb_build_object(
    'has_mine', public._photos_ready(me),
    'my_count', public._photo_count(me),
    'mine_agreed', exists (select 1 from public.photo_reveals r where r.path_id = p_path and r.user_id = me),
    'revealed', open,
    'their_photo', theirs->0,
    'their_photos', theirs);
end $$;
revoke all on function public.photo_state(uuid) from public, anon;
grant execute on function public.photo_state(uuid) to authenticated;

create or replace function public.photo_brief(p_path uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; other uuid; agreed int; shown boolean;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  other := case when pth.a_id = me then pth.b_id else pth.a_id end;
  select count(*) into agreed from public.photo_reveals r
   where r.path_id = p_path and r.user_id in (me, other)
     and exists (select 1 from public.photos f where f.user_id = r.user_id);
  shown := pth.status = 'open' and agreed = 2;
  return jsonb_build_object(
    'has_mine', public._photos_ready(me),
    'my_count', public._photo_count(me),
    'mine_agreed', exists (select 1 from public.photo_reveals r where r.path_id = p_path and r.user_id = me),
    'revealed', shown,
    'their_at', case when shown then (select (extract(epoch from max(x.at)) * 1000)::bigint from (
        select f.updated_at as at from public.photos f where f.user_id = other
        union all select g.updated_at from public.photo_angles g where g.user_id = other) x) end);
end $$;
revoke all on function public.photo_brief(uuid) from public, anon;
grant execute on function public.photo_brief(uuid) to authenticated;

create or replace function public.reveal_photo(p_path uuid, p_yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; peer uuid; a int; b int;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if p_yes then
    if pth.status <> 'open' then raise exception 'This introduction has closed.'; end if;
    peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
    select count(*) into a from public.light_answers x where x.path_id = p_path and x.author_id = me;
    select count(*) into b from public.light_answers x where x.path_id = p_path and x.author_id = peer;
    if a < 7 or b < 7 then raise exception 'Photos can be shared once you have both lit all seven lights.'; end if;
    if not public._photos_ready(me) and not exists (select 1 from public.photo_reveals r where r.path_id = p_path and r.user_id = me) then
      if not public._three_needed() then raise exception 'Add your photo first.'; end if;
      raise exception 'Add your three photos first. If you see only one place for a photo, update Sukoon.';
    end if;
    insert into public.photo_reveals (path_id, user_id) values (p_path, me) on conflict do nothing;
  else
    delete from public.photo_reveals r where r.path_id = p_path and r.user_id = me;
  end if;
  return public.photo_state(p_path);
end $$;
revoke all on function public.reveal_photo(uuid, boolean) from public, anon;
grant execute on function public.reveal_photo(uuid, boolean) to authenticated;

-- ───────────── 3. reporting one of the pictures ─────────────
-- Step 25's report_photo, with which of the three it is about. report_photo stays, for older apps: the main one.
create or replace function public.report_photo_at(p_path uuid, p_slot int, p_category text, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; peer uuid; pic text; note text := nullif(btrim(coalesce(p_note, '')), ''); rid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if p_category is null or p_category not in ('not_them', 'indecent', 'other') then raise exception 'Choose one of the reasons listed.'; end if;
  if char_length(note) > 1000 then raise exception 'Keep the note under 1000 characters.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  if not coalesce((public.photo_state(p_path)->>'revealed')::boolean, false) then raise exception 'Only a picture shown to you can be reported.'; end if;
  pic := public._photos(peer)->>(coalesce(p_slot, 1) - 1);
  if pic is null or p_slot < 1 then raise exception 'Only a picture shown to you can be reported.'; end if;
  if exists (select 1 from public.reports r where r.reporter_id = me and r.path_id = p_path and r.subject = 'photo' and r.resolved_at is null) then
    raise exception 'You have already reported this picture. The admins will look at it.';
  end if;
  perform public._report_limit(me);
  insert into public.reports (reporter_id, reported_id, path_id, category, note, subject, evidence)
    values (me, peer, p_path, p_category, note, 'photo', pic) returning id into rid;
  delete from public.photo_reveals r where r.path_id = p_path and r.user_id = me;   -- hides both faces here, at once
  return rid;
end $$;
revoke all on function public.report_photo_at(uuid, int, text, text) from public, anon;
grant execute on function public.report_photo_at(uuid, int, text, text) to authenticated;
create or replace function public.report_photo(p_path uuid, p_category text, p_note text default null) returns uuid
language sql security definer set search_path = '' as $$ select public.report_photo_at(p_path, 1, p_category, p_note) $$;
revoke all on function public.report_photo(uuid, text, text) from public, anon;
grant execute on function public.report_photo(uuid, text, text) to authenticated;

-- ───────────── 4. admins ─────────────
create or replace function public.admin_report_evidence(p_report uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); r public.reports;
begin
  select * into r from public.reports x where x.id = p_report;
  if r.id is null then raise exception 'No such report.'; end if;
  if r.subject = 'conversation' then raise exception 'This report has no copied picture or answer.'; end if;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'read_messages', r.reported_id, 'the reported ' || case r.subject when 'photo' then 'picture' when 'card' then 'card' else 'answer' end);
  return jsonb_build_object('subject', r.subject, 'light', r.light, 'evidence', r.evidence, 'erased_at', r.evidence_erased_at,
    'still_theirs', case when r.subject = 'photo' then coalesce(public._photos(r.reported_id) @> to_jsonb(r.evidence), false) end);
end $$;
revoke all on function public.admin_report_evidence(uuid) from public, anon;
grant execute on function public.admin_report_evidence(uuid) to authenticated;

-- Removing a reported picture removes the whole set: the three are one statement, "this is me".
create or replace function public.admin_remove_photo(p_report uuid, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); r public.reports; n text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into r from public.reports x where x.id = p_report;
  if r.id is null or r.subject <> 'photo' then raise exception 'That report is not about a picture.'; end if;
  if r.reported_id is null then raise exception 'That account has been deleted.'; end if;
  if char_length(n) > 500 then raise exception 'Keep the note under 500 characters.'; end if;
  if not exists (select 1 from public.photos f where f.user_id = r.reported_id) then raise exception 'They have no picture now.'; end if;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'remove_photo', r.reported_id, n);
  delete from public.photos where user_id = r.reported_id;
  delete from public.photo_angles where user_id = r.reported_id;
  delete from public.photo_reveals x where x.user_id = r.reported_id;
  perform public._note(r.reported_id, me,
    'Your photos were removed, because every photo on Sukoon must be a clear, recent and modest picture of yourself. Please add three of yourself: in Me, tap the camera on your picture.'
    || coalesce(' ' || n, ''));
  return true;
end $$;
revoke all on function public.admin_remove_photo(uuid, text) from public, anon;
grant execute on function public.admin_remove_photo(uuid, text) to authenticated;

-- ───────────── 5. when they are asked for ─────────────
-- Owner, 31 Dec: photos are asked for only once a person can send interest, after all seven lights; before that they may
-- add them in Me whenever they like. So express_interest (step 27, otherwise unchanged) needs all three from someone with
-- seven lights. Someone who answers after light 3 is not asked yet; reveal_photo asks them later.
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
  mylit  int;
  answer boolean;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mine   from public.profiles x where x.id = me;
  select * into theirs from public.profiles x where x.id = p_to;
  if mine.id is null or mine.role <> 'seeker' then raise exception 'Only a seeker can do this.'; end if;
  mylit := coalesce(public._lights_of(me), 0);
  answer := exists (select 1 from public.interests i where i.from_id = p_to and i.to_id = me and not i.withdrawn);
  if mylit < 3 then
    raise exception 'Interest opens after your third light.';
  elsif mylit < 7 and not answer then
    raise exception 'You can send interest first after all seven lights. Until then you can answer someone who is interested in you.';
  end if;
  if not mine.visible then
    raise exception 'Switch on “Visible in Explore” (Me) before you ask to be introduced.';
  end if;
  if mylit >= 7 and public._three_needed() and not public._photos_ready(me)
     and not exists (select 1 from public.interests i where i.from_id = me and i.to_id = p_to and not i.withdrawn) then
    raise exception 'Add your three photos first: in Me, tap the camera on your picture.';
  end if;
  if theirs.id is null or theirs.id = me or theirs.role <> 'seeker' or not theirs.visible
     or theirs.gender is null or mine.gender is null or theirs.gender = mine.gender
     or coalesce(public._lights_of(p_to), 0) < 3 then
    raise exception 'That person is not available.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(least(me, p_to)::text || greatest(me, p_to)::text, 0));
  select p.id into pid from public.paths p where least(p.a_id, p.b_id) = least(me, p_to) and greatest(p.a_id, p.b_id) = greatest(me, p_to);
  if pid is not null then raise exception 'You already have an introduction with this person.'; end if;
  select * into prior from public.interests i where i.from_id = me and i.to_id = p_to;
  if prior.from_id is not null and not prior.withdrawn then
    return jsonb_build_object('mutual', answer, 'waiting', answer);
  elsif prior.from_id is not null then
    update public.interests i set withdrawn = false where i.from_id = me and i.to_id = p_to;
  else
    select count(*) into recent from public.interests i where i.from_id = me and i.created_at > now() - interval '24 hours';
    if recent >= 5 then raise exception 'That is enough introductions for today. Come back tomorrow.'; end if;
    insert into public.interests (from_id, to_id) values (me, p_to);
  end if;
  if answer then
    if mylit >= 7 and coalesce(public._lights_of(p_to), 0) >= 7 then
      insert into public.paths (a_id, b_id) values (p_to, me) returning id into pid;
      return jsonb_build_object('mutual', true, 'path_id', pid);
    end if;
    perform public._push(p_to, 'waiting');
    return jsonb_build_object('mutual', true, 'waiting', true);
  end if;
  return jsonb_build_object('mutual', false);
end $$;
revoke all on function public.express_interest(uuid) from public, anon;
grant execute on function public.express_interest(uuid) to authenticated;

insert into public.schema_steps (step, script) values (36, '20261231090000_step_36_three_photos.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 36 is in place: three photos, one main and two from other angles.' as result;
