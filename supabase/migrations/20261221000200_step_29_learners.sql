-- Sukoon, step 29 (v0.14.0): people who come only to learn (D-104).
-- A migration (D-105): Supabase runs it by itself when the pull request that adds it is merged into main.
-- It runs after step 28 (20261221000100_step_28_photo_profile.sql). Safe to run more than once.
--
-- What changes:
--   * profiles.role may now be 'learner' as well as 'seeker' and 'wali'. A learner made an account only to keep
--     their lessons safe (the locked copy of their progress). Every rule between two people already asks for
--     role = 'seeker', so a learner never appears in Explore, cannot be shown interest, cannot invite a wali,
--     add a photo or open a conversation. Whether a learner is married is never sent: it stays on the phone.
--   * become_seeker(gender): a learner joins the matrimonial service, for themselves only. It does not go back
--     the other way (a seeker who wants to stop can switch Explore off).
-- Rules enforced here:
--   * nobody can change their own role directly (01_foundation.sql grants no update on role); only this function,
--     and only from learner to seeker.

-- ───────────── 1. a third role ─────────────
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('seeker', 'wali', 'learner'));

-- ───────────── 2. from learning to the matrimonial service ─────────────
create or replace function public.become_seeker(p_gender text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); was text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_gender is null or p_gender not in ('woman', 'man') then raise exception 'Choose woman or man.'; end if;
  select p.role into was from public.profiles p where p.id = me;
  if was = 'seeker' then return true; end if;   -- already done (a second tap, or a retry)
  if was is distinct from 'learner' then raise exception 'Only someone who came to learn can join the matrimonial service here.'; end if;
  update public.profiles p set role = 'seeker', gender = p_gender, visible = false, updated_at = now() where p.id = me;
  return true;
end $$;
revoke all on function public.become_seeker(text) from public, anon;
grant execute on function public.become_seeker(text) to authenticated;

insert into public.schema_steps (step, script) values (29, '20261221000200_step_29_learners.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 29 is in place: people can come only to learn.' as result;
