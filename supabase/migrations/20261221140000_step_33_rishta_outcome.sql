-- Sukoon, step 33 (v0.16.0): how the rishta went, after the families met (D-111).
-- A migration (D-105): Supabase runs it by itself when the pull request that adds it is merged into main.
-- It runs after step 32 (20261221130000_step_32_app_releases_service_role.sql). Safe to run more than once.
--
-- What it adds (owner, 21 Dec):
--   * Once both people said "take this forward to our families" (conversations.families_at, D-58), each of them can
--     tell Sukoon how it went, at any time: "we are married", "still talking (ask me later)" or "it did not work out".
--     The app also asks by itself a few days after the walis were told (rishta_settings.ask_after_days, 7 at first),
--     and again some days after a "still talking" (ask_again_days, 7).
--   * "It did not work out": one person is enough. The reason is optional, one of a short list, and only the admins'
--     totals ever use it; the other person never reads it. The conversation ends and the path closes (the two never meet
--     again in Explore), and each may switch Explore back on.
--   * "We are married": both must say it. When the second one does, both become learners on the married path
--     (role 'learner', learn_path 'married'), they leave Explore, every other introduction of theirs comes to rest,
--     and the conversation ends without anyone being named as the one who ended it.
--   * rishta_outcome(path): where it stands, for the app.  tell_rishta(path, answer, reason): the person's answer.
--   * admin_rishta(): totals only, for the admin overview. Never a name or an ID.
-- Rules enforced here:
--   * only the two people of the path can answer, and only after families_at.
--   * a married outcome needs both; an ended one needs one; an outcome, once reached, does not change.

-- ───────────── 1. where each conversation ended up ─────────────
alter table public.conversations add column if not exists outcome text;
alter table public.conversations add column if not exists outcome_at timestamptz;
alter table public.conversations drop constraint if exists conversations_outcome_check;
alter table public.conversations add constraint conversations_outcome_check check (outcome is null or outcome in ('married', 'ended'));
-- two new ways for a conversation to end: the rishta did not go ahead, or the two are married
alter table public.conversations drop constraint if exists conversations_end_reason_check;
alter table public.conversations add constraint conversations_end_reason_check
  check (end_reason in ('closed', 'blocked', 'wali', 'rishta', 'married'));

create table if not exists public.rishta_answers (
  path_id     uuid not null references public.conversations (path_id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  answer      text not null check (answer in ('waiting', 'married', 'ended')),
  reason      text check (reason is null or reason in ('families', 'differences', 'changed_mind', 'other')),
  answered_at timestamptz not null default now(),
  primary key (path_id, user_id)
);
alter table public.rishta_answers enable row level security;
revoke all on public.rishta_answers from anon, authenticated;

-- When the app asks. The owner can change the days in the SQL Editor:
--   update public.rishta_settings set ask_after_days = 10;
create table if not exists public.rishta_settings (
  id             boolean primary key default true check (id),
  ask_after_days int not null default 7 check (ask_after_days between 0 and 90),
  ask_again_days int not null default 7 check (ask_again_days between 1 and 90)
);
insert into public.rishta_settings (id) values (true) on conflict (id) do nothing;
alter table public.rishta_settings enable row level security;
revoke all on public.rishta_settings from anon, authenticated;

-- ───────────── 2. where it stands, as one of the two sees it ─────────────
create or replace function public._rishta(p_path uuid, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  conv public.conversations; pth public.paths; peer uuid; cfg public.rishta_settings;
  mine public.rishta_answers; theirs public.rishta_answers; st text; due boolean := false;
begin
  select * into conv from public.conversations c where c.path_id = p_path;
  if conv.path_id is null or conv.families_at is null then return jsonb_build_object('state', 'none'); end if;
  select * into pth from public.paths p where p.id = p_path;
  peer := case when pth.a_id = p_me then pth.b_id else pth.a_id end;
  select * into cfg from public.rishta_settings s where s.id;
  select * into mine   from public.rishta_answers a where a.path_id = p_path and a.user_id = p_me;
  select * into theirs from public.rishta_answers a where a.path_id = p_path and a.user_id = peer;
  st := coalesce(conv.outcome, case when conv.ended_at is not null then 'ended' else 'open' end);
  if st = 'open' then
    due := coalesce(theirs.answer = 'married' and mine.answer is distinct from 'married', false)   -- asked to confirm, right away
        or (now() >= conv.families_at + make_interval(days => coalesce(cfg.ask_after_days, 7))
            and (mine.path_id is null
                 or coalesce(mine.answer = 'waiting' and now() >= mine.answered_at + make_interval(days => coalesce(cfg.ask_again_days, 7)), false)));
  end if;
  return jsonb_build_object(
    'state', st,                       -- open | married | ended
    'families_at', conv.families_at,
    'ask_from', conv.families_at + make_interval(days => coalesce(cfg.ask_after_days, 7)),
    'due', due,
    'mine', mine.answer,               -- my last answer, or null
    'peer_married', coalesce(st = 'open' and theirs.answer = 'married', false),
    'at', conv.outcome_at);
end $$;
revoke all on function public._rishta(uuid, uuid) from public, anon, authenticated;

create or replace function public.rishta_outcome(p_path uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  return public._rishta(p_path, me);
end $$;
revoke all on function public.rishta_outcome(uuid) from public, anon;
grant execute on function public.rishta_outcome(uuid) to authenticated;

-- ───────────── 3. the answer ─────────────
create or replace function public.tell_rishta(p_path uuid, p_answer text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; conv public.conversations; peer uuid; why text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  if p_answer is null or p_answer not in ('waiting', 'married', 'ended') then raise exception 'Choose one of the answers listed.'; end if;
  why := case when p_answer = 'ended' then nullif(btrim(coalesce(p_reason, '')), '') end;
  if why is not null and why not in ('families', 'differences', 'changed_mind', 'other') then raise exception 'Choose one of the reasons listed.'; end if;
  peer := case when pth.a_id = me then pth.b_id else pth.a_id end;
  -- both answering at the same moment: one after the other
  select * into conv from public.conversations c where c.path_id = p_path for update;
  if conv.path_id is null or conv.families_at is null then
    raise exception 'This comes after you both choose to take it to your families.';
  end if;
  if conv.ended_at is not null then
    if conv.outcome = p_answer then return public._rishta(p_path, me); end if;   -- a second tap, or a retry
    raise exception 'This conversation has already ended.';
  end if;

  insert into public.rishta_answers (path_id, user_id, answer, reason) values (p_path, me, p_answer, why)
  on conflict (path_id, user_id) do update set answer = excluded.answer, reason = excluded.reason, answered_at = now();

  if p_answer = 'ended' then
    update public.conversations set ended_at = now(), ended_by = me, end_reason = 'rishta', outcome = 'ended', outcome_at = now()
     where path_id = p_path and ended_at is null;
    update public.paths set status = 'closed', closed_by = me, closed_at = now() where id = p_path and status = 'open';
  elsif p_answer = 'married'
        and exists (select 1 from public.rishta_answers a where a.path_id = p_path and a.user_id = peer and a.answer = 'married') then
    update public.conversations set ended_at = now(), ended_by = null, end_reason = 'married', outcome = 'married', outcome_at = now()
     where path_id = p_path and ended_at is null;
    update public.paths set status = 'closed', closed_at = now() where id = p_path and status = 'open';
    -- both leave the matrimonial service: every other introduction of theirs comes to rest, quietly
    update public.paths set status = 'closed', closed_at = now()
     where status = 'open' and (a_id in (me, peer) or b_id in (me, peer));
    update public.interests set withdrawn = true where not withdrawn and (from_id in (me, peer) or to_id in (me, peer));
    -- and both continue on the married path of the lessons (D-104, D-108)
    update public.profiles set role = 'learner', learn_path = 'married', visible = false, updated_at = now() where id in (me, peer);
  end if;
  return public._rishta(p_path, me);
end $$;
revoke all on function public.tell_rishta(uuid, text, text) from public, anon;
grant execute on function public.tell_rishta(uuid, text, text) to authenticated;

-- ───────────── 4. the numbers, for admins only ─────────────
create or replace function public.admin_rishta() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return (select jsonb_build_object(
    'families',     (select count(*) from public.conversations c where c.families_at is not null),
    'married',      (select count(*) from public.conversations c where c.outcome = 'married'),
    'ended',        (select count(*) from public.conversations c where c.outcome = 'ended'),
    'in_talks',     (select count(*) from public.conversations c where c.families_at is not null and c.ended_at is null),
    'reasons', jsonb_build_object(
      'families',     (select count(*) from public.rishta_answers a where a.answer = 'ended' and a.reason = 'families'),
      'differences',  (select count(*) from public.rishta_answers a where a.answer = 'ended' and a.reason = 'differences'),
      'changed_mind', (select count(*) from public.rishta_answers a where a.answer = 'ended' and a.reason = 'changed_mind'),
      'other',        (select count(*) from public.rishta_answers a where a.answer = 'ended' and a.reason = 'other'),
      'not_said',     (select count(*) from public.rishta_answers a where a.answer = 'ended' and a.reason is null))));
end $$;
revoke all on function public.admin_rishta() from public, anon;
grant execute on function public.admin_rishta() to authenticated;

insert into public.schema_steps (step, script) values (33, '20261221140000_step_33_rishta_outcome.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 33 is in place: after the families meet, each person can tell Sukoon how the rishta went.' as result;
