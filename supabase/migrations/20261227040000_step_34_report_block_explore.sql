-- Sukoon, step 34 (v0.18.0): report or block a person from Explore, before any introduction (D-115).
-- A migration (D-105): Supabase runs it by itself when the pull request that adds it is merged into main.
-- It runs after step 33 (20261221140000_step_33_rishta_outcome.sql). Safe to run more than once.
--
-- Until now a person could be reported or blocked only on a path (steps 6, 23 and 25). What it adds:
--   * report_card(person, category, note): report someone seen in Explore, or someone interested in me. The server
--     keeps a copy of their card as it was at that moment, because a card can be changed. Only admins read it, each
--     reading is logged, and it is erased 90 days after the case is closed, like a copied answer (step 25).
--   * block_profile(person): the two never see each other in Explore again, interest and stars between them are
--     taken back, and any open path closes. The other person is told nothing.
-- Rules enforced here:
--   * neither person can send interest, or be listed for the other, once one has blocked the other.
--   * a card can be reported only by someone who could see it. The daily limit of five reports still counts.

-- ───────────── 1. a report about a card ─────────────
alter table public.reports drop constraint if exists reports_subject_check;
alter table public.reports add constraint reports_subject_check check (subject in ('conversation', 'photo', 'answer', 'card'));

-- ───────────── 2. helpers (not callable from the app) ─────────────
create or replace function public._blocked_pair(p_x uuid, p_y uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks b where (b.blocker_id = p_x and b.blocked_id = p_y) or (b.blocker_id = p_y and b.blocked_id = p_x))
$$;
revoke all on function public._blocked_pair(uuid, uuid) from public, anon, authenticated;

-- Could this person see the other in Explore, or has either shown interest in the other?
create or replace function public._could_see(p_me uuid, p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles m join public.profiles o on o.id = p_other
     where m.id = p_me and m.id <> o.id and m.role = 'seeker' and o.role = 'seeker'
       and m.gender is not null and o.gender is not null and m.gender <> o.gender
       and ((o.visible and coalesce(public._lights_of(m.id), 0) >= 1)
            or exists (select 1 from public.interests i where (i.from_id = m.id and i.to_id = o.id) or (i.from_id = o.id and i.to_id = m.id))))
$$;
revoke all on function public._could_see(uuid, uuid) from public, anon, authenticated;

-- No interest between two people when one has blocked the other. The words do not say that there is a block.
create or replace function public._guard_blocked_interest() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public._blocked_pair(new.from_id, new.to_id) then raise exception 'That person is not available.'; end if;
  return new;
end $$;
revoke all on function public._guard_blocked_interest() from public, anon, authenticated;
drop trigger if exists interests_blocked on public.interests;
create trigger interests_blocked before insert or update on public.interests
  for each row when (not new.withdrawn) execute function public._guard_blocked_interest();

-- ───────────── 3. what the app may ask ─────────────
create or replace function public.report_card(p_person uuid, p_category text, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); them public.profiles; note text := nullif(btrim(coalesce(p_note, '')), ''); rid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not public._could_see(me, p_person) then raise exception 'That person is not available.'; end if;
  if p_category is null or p_category not in ('disrespect', 'pressure', 'inappropriate', 'not_genuine', 'safety', 'other') then
    raise exception 'Choose one of the reasons listed.';
  end if;
  if char_length(note) > 1000 then raise exception 'Keep the note under 1000 characters.'; end if;
  if exists (select 1 from public.reports r where r.reporter_id = me and r.reported_id = p_person and r.subject = 'card' and r.resolved_at is null) then
    raise exception 'You have already reported this person. The admins will look at it.';
  end if;
  perform public._report_limit(me);
  select * into them from public.profiles p where p.id = p_person;
  insert into public.reports (reporter_id, reported_id, category, note, subject, evidence)
    values (me, p_person, p_category, note, 'card', jsonb_build_object('handle', them.handle, 'card', them.card)::text) returning id into rid;
  return rid;
end $$;
revoke all on function public.report_card(uuid, text, text) from public, anon;
grant execute on function public.report_card(uuid, text, text) to authenticated;

create or replace function public.block_profile(p_person uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if public._blocked_pair(me, p_person) and exists (select 1 from public.blocks b where b.blocker_id = me and b.blocked_id = p_person) then return true; end if;
  select p.id into pid from public.paths p
   where least(p.a_id, p.b_id) = least(me, p_person) and greatest(p.a_id, p.b_id) = greatest(me, p_person);
  if pid is null and not public._could_see(me, p_person) then raise exception 'That person is not available.'; end if;
  -- the same lock as express_interest: a path cannot open while the block is being written
  perform pg_advisory_xact_lock(hashtextextended(least(me, p_person)::text || greatest(me, p_person)::text, 0));
  select p.id into pid from public.paths p
   where least(p.a_id, p.b_id) = least(me, p_person) and greatest(p.a_id, p.b_id) = greatest(me, p_person);
  if pid is not null then perform public.block_person(pid);                                   -- step 6
  else insert into public.blocks (blocker_id, blocked_id) values (me, p_person) on conflict do nothing; end if;
  update public.interests i set withdrawn = true
   where not i.withdrawn and ((i.from_id = me and i.to_id = p_person) or (i.from_id = p_person and i.to_id = me));
  delete from public.stars s where (s.user_id = me and s.target_id = p_person) or (s.user_id = p_person and s.target_id = me);
  return true;
end $$;
revoke all on function public.block_profile(uuid) from public, anon;
grant execute on function public.block_profile(uuid) to authenticated;

-- ───────────── 4. Explore leaves blocked people out ─────────────
-- 25's explore_list, with one more line. explore_people() (older apps) reads it too.
create or replace function public.explore_list()
returns table (id uuid, handle text, gender text, card jsonb, interested boolean, admires boolean, lights int)
language plpgsql security definer stable set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  mine public.profiles;
  day  text := to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM-DD');
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mine from public.profiles x where x.id = me;
  if mine.id is null or mine.role <> 'seeker' or mine.gender is null then return; end if;
  if coalesce(public._lights_of(me), 0) < 1 then return; end if;
  return query
    select q.id, q.handle, q.gender, q.card, q.interested, q.admires, q.lights from (
      select p.id, p.handle, p.gender, p.card, public._lights_of(p.id) as lights,
             exists (select 1 from public.interests i where i.from_id = me and i.to_id = p.id and not i.withdrawn) as interested,
             exists (select 1 from public.interests i where i.from_id = p.id and i.to_id = me and not i.withdrawn) as admires
        from public.profiles p
       where p.role = 'seeker' and p.visible and p.gender is not null and p.gender <> mine.gender and p.id <> me
         and not exists (select 1 from public.paths x where least(x.a_id, x.b_id) = least(me, p.id) and greatest(x.a_id, x.b_id) = greatest(me, p.id))
         and not public._blocked_pair(me, p.id)
    ) q
     where q.lights >= 3
     order by q.interested desc, exists (select 1 from public.stars s where s.user_id = me and s.target_id = q.id) desc, q.admires desc, md5(me::text || q.id::text || day), q.id
     limit 60;
end $$;
revoke all on function public.explore_list() from public, anon;
grant execute on function public.explore_list() to authenticated;

-- 03's discover(), for the oldest apps: the same line.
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
       and not public._blocked_pair(me, p.id)
     order by p.created_at, p.id
     limit 60;
end $$;
revoke all on function public.discover() from public, anon;
grant execute on function public.discover() to authenticated;

-- ───────────── 5. admins ─────────────
-- 23's reading of a copied picture or answer, with the right word for a card in the log.
create or replace function public.admin_report_evidence(p_report uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._admin(); r public.reports;
begin
  select * into r from public.reports x where x.id = p_report;
  if r.id is null then raise exception 'No such report.'; end if;
  if r.subject = 'conversation' then raise exception 'This report has no copied picture or answer.'; end if;
  insert into public.admin_log (admin_id, action, target_id, note) values (me, 'read_messages', r.reported_id, 'the reported ' || case r.subject when 'photo' then 'picture' when 'card' then 'card' else 'answer' end);
  return jsonb_build_object('subject', r.subject, 'light', r.light, 'evidence', r.evidence, 'erased_at', r.evidence_erased_at,
    'still_theirs', case when r.subject = 'photo' then exists (select 1 from public.photos f where f.user_id = r.reported_id and f.data = r.evidence) end);
end $$;
revoke all on function public.admin_report_evidence(uuid) from public, anon;
grant execute on function public.admin_report_evidence(uuid) to authenticated;

insert into public.schema_steps (step, script) values (34, '20261227040000_step_34_report_block_explore.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 34 is in place: a person can be reported or blocked from Explore.' as result;
