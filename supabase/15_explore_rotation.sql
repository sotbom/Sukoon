-- Sukoon, step 17 (v0.9.5): Explore shows a different, fair slice each day (B-20).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 14.
-- Step 18 (16_admins_deletion_stars.sql) changes the order again (stars, D-81). If you run this file again after
-- step 18, run step 18 again too.
--
-- What it changes:
--   explore_people()   still at most 60 people, and the people interested in me still first (D-65). The rest
--                      were always the 60 who signed up first, in the same order for everyone, so newer people
--                      never appeared. Now each viewer gets their own order, which changes every day (Pakistan
--                      time), so over the days everyone is seen and nobody is always first or always last.
-- Rules enforced here:
--   * nothing else changes: the same people qualify (visible, the other gender, never a pair that has met before).
--   * the order is not a score: it is a shuffle, seeded by the viewer, the person and the date.

create or replace function public.explore_people()
returns table (id uuid, handle text, gender text, card jsonb, interested boolean, admires boolean)
language plpgsql security definer stable set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  mine public.profiles;
  day  text := to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM-DD');
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mine from public.profiles x where x.id = me;
  if mine.id is null or mine.role <> 'seeker' or mine.gender is null or not mine.visible then return; end if;
  return query
    select q.id, q.handle, q.gender, q.card, q.interested, q.admires from (
      select p.id, p.handle, p.gender, p.card,
             exists (select 1 from public.interests i where i.from_id = me and i.to_id = p.id and not i.withdrawn) as interested,
             exists (select 1 from public.interests i where i.from_id = p.id and i.to_id = me and not i.withdrawn) as admires
        from public.profiles p
       where p.role = 'seeker' and p.visible and p.gender is not null and p.gender <> mine.gender and p.id <> me
         and not exists (select 1 from public.paths x where least(x.a_id, x.b_id) = least(me, p.id) and greatest(x.a_id, x.b_id) = greatest(me, p.id))
    ) q
     order by q.admires desc, q.interested desc, md5(me::text || q.id::text || day), q.id
     limit 60;
end $$;
revoke all on function public.explore_people() from public, anon;
grant execute on function public.explore_people() to authenticated;

insert into public.schema_steps (step, script) values (17, '15_explore_rotation.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 17 is in place: Explore shows a fair, different slice each day.' as result;
