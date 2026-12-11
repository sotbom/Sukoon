-- Checks for 15_explore_rotation.sql, run against the local stand-in database (see harness.sh).
-- It runs the 14 checks first (and those before), for the shared helpers, then runs script 15 again (safe twice).
\ir 14_pilot.test.sql
\ir ../15_explore_rotation.sql
begin;
do $$
declare
  men uuid[] := '{}'; women uuid[] := '{}'; u uuid; i int; newest uuid; first1 uuid[]; first2 uuid[]; seen_newest int := 0;
begin
  update public.profiles set visible = false;   -- only the people made here
  for i in 1..70 loop
    u := gen_random_uuid(); men := men || u;
    insert into auth.users (id, email) values (u, 'rot-m-' || i || '@id.test');
    insert into public.profiles (id, role, handle, gender, visible, created_at) values (u, 'seeker', 'Rotation Man ' || i, 'man', true, now() - make_interval(mins => 100 - i));
  end loop;
  newest := men[70];
  for i in 1..5 loop
    u := gen_random_uuid(); women := women || u;
    insert into auth.users (id, email) values (u, 'rot-w-' || i || '@id.test');
    insert into public.profiles (id, role, handle, gender, visible) values (u, 'seeker', 'Rotation Woman ' || i, 'woman', true);
  end loop;
  -- the newest man is interested in woman 1
  insert into public.interests (from_id, to_id) values (newest, women[1]);
  -- woman 1 is interested in man 5
  insert into public.interests (from_id, to_id) values (women[1], men[5]);

  perform t.as_user(women[1]);
  perform t.ok((select count(*) from public.explore_people()) = 60, 'still at most 60');
  perform t.ok((select e.id from public.explore_people() e limit 1) = newest, 'the one interested in me still comes first, even the newest (D-65)');
  perform t.ok(exists (select 1 from public.explore_people() e where e.id = men[5] and e.interested), 'someone I am interested in stays in my list');
  perform t.ok((select count(*) from public.explore_people() e where e.gender = 'woman') = 0, 'still only the other gender');
  select array_agg(e.id) into first1 from (select e.id from public.explore_people() e offset 2 limit 20) e;

  perform t.as_user(women[2]);
  select array_agg(e.id) into first2 from (select e.id from public.explore_people() e limit 20) e;
  perform t.ok(first1 is distinct from first2, 'two people do not see the same order');
  perform t.ok((select array_agg(e.id) from (select e.id from public.explore_people() e limit 20) e) = first2, 'the same person sees the same order all day');

  for i in 2..5 loop
    perform t.as_user(women[i]);
    if exists (select 1 from public.explore_people() e where e.id = men[69]) then seen_newest := seen_newest + 1; end if;
  end loop;
  perform t.ok(seen_newest > 0, 'a newer person is no longer always left out (seen by ' || seen_newest || ' of 4)');
  execute 'reset role';
  perform t.ok(pg_get_functiondef('public.explore_people()'::regprocedure) like '%Asia/Karachi%', 'the order changes with the date in Pakistan');
end $$;
rollback;
select 'all 15_explore_rotation checks passed' as result;
