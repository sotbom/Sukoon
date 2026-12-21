-- Sukoon, step 28 (v0.13.1): the shared photo becomes a profile photo inside the conversation (D-103).
-- A migration (D-105): Supabase runs it by itself when the pull request that adds it is merged into main.
-- It runs after the baseline (steps 1 to 27, scripts 01 to 25). Safe to run more than once.
--
-- What changes:
--   * reveal_photo: agreeing to show my face needs all seven lights sealed by both of us first. The app asks once,
--     at the end of the seven lights; after that a switch in the conversation turns it on or off. Withdrawing is
--     always allowed. Agreements given before this step are kept.
--   * photo_brief: a small answer for the conversation screen, which checks often. It says whether both faces are
--     shown and when their photo last changed, but never carries the picture itself (photo_state still does), so
--     the phone fetches the picture only when it is new.
-- Rules enforced here (unchanged from step 8, D-61):
--   * a face is shown only inside an open introduction, only when BOTH have a photo and BOTH agreed.
--   * whether the other person agreed is never shown on its own.
--   * withdrawing hides both faces at once; changing or removing my photo withdraws every agreement I gave.

-- ───────────── 1. agree only after the seven lights ─────────────
create or replace function public.reveal_photo(p_path uuid, p_yes boolean)
returns jsonb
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
    if not exists (select 1 from public.photos f where f.user_id = me) then raise exception 'Add your photo first.'; end if;
    insert into public.photo_reveals (path_id, user_id) values (p_path, me) on conflict do nothing;
  else
    delete from public.photo_reveals r where r.path_id = p_path and r.user_id = me;
  end if;
  return public.photo_state(p_path);
end $$;
revoke all on function public.reveal_photo(uuid, boolean) from public, anon;
grant execute on function public.reveal_photo(uuid, boolean) to authenticated;

-- ───────────── 2. a small answer for the conversation screen ─────────────
-- `their_at` (when their photo last changed) only while both faces are shown; it tells the phone to fetch it again.
create or replace function public.photo_brief(p_path uuid)
returns jsonb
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
    'has_mine', exists (select 1 from public.photos f where f.user_id = me),
    'mine_agreed', exists (select 1 from public.photo_reveals r where r.path_id = p_path and r.user_id = me),
    'revealed', shown,
    'their_at', case when shown then (select (extract(epoch from f.updated_at) * 1000)::bigint from public.photos f where f.user_id = other) end);
end $$;
revoke all on function public.photo_brief(uuid) from public, anon;
grant execute on function public.photo_brief(uuid) to authenticated;

insert into public.schema_steps (step, script) values (28, '20261221000100_step_28_photo_profile.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 28 is in place: the shared photo is a profile photo in the conversation.' as result;
