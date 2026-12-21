-- Sukoon, step 30 (v0.14.1): a learner's gender and path, counted for the admins (D-108).
-- A migration (D-105): Supabase runs it by itself when the pull request that adds it is merged into main.
-- It runs after step 29 (20261221000200_step_29_learners.sql). Safe to run more than once.
--
-- What changes (owner, 21 Dec: "required for our analytics"):
--   * A learner now gives woman or man when they begin, like a seeker (the gender column already exists).
--   * profiles.learn_path: a learner's path, 'single' or 'married'. Only a learner has one. It replaces the earlier
--     choice (D-104) to keep it on the phone only.
--   * profiles.was_learner: true for a seeker who began as a learner, so admins can see how many joined that way.
--   * become_seeker(gender): the gender may now be left out (null) when the learner already gave it. The path is
--     cleared: a seeker has none.
--   * admin_learners(): totals only, for the admin overview: wives, husbands, unmarried women and men, no gender
--     given, new in the last 7 days, and seekers who began as learners. Never a name or an ID.

-- ───────────── 1. the learner's path, and where a seeker began ─────────────
alter table public.profiles add column if not exists learn_path text;
alter table public.profiles add column if not exists was_learner boolean not null default false;
alter table public.profiles drop constraint if exists profiles_learn_path_check;
alter table public.profiles add constraint profiles_learn_path_check
  check (learn_path is null or (role = 'learner' and learn_path in ('single', 'married')));
grant update (learn_path) on public.profiles to authenticated;   -- a learner changes their own path in Me

-- was_learner is set only here, never by the person (it is not in the update grant). A new row cannot claim it.
create or replace function public._guard_was_learner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then new.was_learner := false; end if;
  return new;
end $$;
revoke all on function public._guard_was_learner() from public, anon, authenticated;
drop trigger if exists profiles_was_learner_insert on public.profiles;
create trigger profiles_was_learner_insert before insert on public.profiles for each row execute function public._guard_was_learner();

-- ───────────── 2. from learning to the matrimonial service, keeping the gender given ─────────────
create or replace function public.become_seeker(p_gender text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); was text; had text; g text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_gender is not null and p_gender not in ('woman', 'man') then raise exception 'Choose woman or man.'; end if;
  select p.role, p.gender into was, had from public.profiles p where p.id = me;
  if was = 'seeker' then return true; end if;   -- already done (a second tap, or a retry)
  if was is distinct from 'learner' then raise exception 'Only someone who came to learn can join the matrimonial service here.'; end if;
  g := coalesce(had, p_gender);                  -- the gender given at the start stays
  if g is null then raise exception 'Choose woman or man.'; end if;
  update public.profiles p set role = 'seeker', gender = g, learn_path = null, was_learner = true, visible = false, updated_at = now()
   where p.id = me;
  return true;
end $$;
revoke all on function public.become_seeker(text) from public, anon;
grant execute on function public.become_seeker(text) to authenticated;

-- ───────────── 3. the numbers, for admins only ─────────────
create or replace function public.admin_learners() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return (select jsonb_build_object(
    'learners',        count(*) filter (where p.role = 'learner'),
    'wives',           count(*) filter (where p.role = 'learner' and p.learn_path = 'married' and p.gender = 'woman'),
    'husbands',        count(*) filter (where p.role = 'learner' and p.learn_path = 'married' and p.gender = 'man'),
    'single_women',    count(*) filter (where p.role = 'learner' and p.learn_path = 'single' and p.gender = 'woman'),
    'single_men',      count(*) filter (where p.role = 'learner' and p.learn_path = 'single' and p.gender = 'man'),
    'not_given',       count(*) filter (where p.role = 'learner' and (p.gender is null or p.learn_path is null)),
    'new_week',        count(*) filter (where p.role = 'learner' and p.created_at > now() - interval '7 days'),
    'joined_matching', count(*) filter (where p.role = 'seeker' and p.was_learner))
    from public.profiles p);
end $$;
revoke all on function public.admin_learners() from public, anon;
grant execute on function public.admin_learners() to authenticated;

insert into public.schema_steps (step, script) values (30, '20261221090000_step_30_learner_gender_and_counts.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 30 is in place: learners give woman or man and their path, and admins see the totals.' as result;
