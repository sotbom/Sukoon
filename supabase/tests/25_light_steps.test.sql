-- Checks for 25_light_steps.sql, run against the local stand-in database (see harness.sh).
-- It runs the 24 checks first (and those before), then runs script 25 twice (safe twice).
\ir 24_storage_limits.test.sql
\ir ../25_light_steps.sql
\ir ../25_light_steps.sql
update public.pilot_settings set invite_only = false;
update public.chat_settings set sealed_only = false;

begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); T uuid := gen_random_uuid();
  ADM uuid := gen_random_uuid(); NW uuid := gen_random_uuid(); W uuid := gen_random_uuid();
  r jsonb; pth public.paths; n int;
begin
  update public.profiles set visible = false;      -- only the people made here
  update public.light_settings set gate = true;
  perform t.ok((select count(*) from public.schema_steps where step = 27) = 1, 'step 27 is recorded once');
  insert into auth.users (id, email) values (A, 'sk-lgta-0001@id.test'), (B, 'sk-lgtb-0002@id.test'), (C, 'sk-lgtc-0003@id.test'),
    (T, 'sk-lgtt-0004@id.test'), (ADM, 'sk-lgtm-0005@id.test'), (NW, 'sk-lgtn-0006@id.test'), (W, 'sk-lgtw-0007@id.test');
  insert into public.profiles (id, role, handle, gender) values
    (A, 'seeker', 'Light Amna', 'woman'), (B, 'seeker', 'Light Bilal', 'man'), (C, 'seeker', 'Light Kamran', 'man'),
    (T, 'seeker', 'Light Tester', 'man'), (ADM, 'seeker', 'Light Admin', 'woman'), (W, 'wali', null, null);
  perform public.make_admin('SK-LGTM-0005');
  insert into public.consents (user_id, version) select x, public._terms_version() from unnest(array[A, B, C, T, ADM]) x;   -- the promises (14)
  insert into public.push_tokens (token, user_id) values ('light-phone-a-000000000000', A), ('light-phone-c-000000000000', C);

  -- ── a new row starts with nothing lit, and cannot give itself lights ──
  perform t.as_user(NW);
  insert into public.profiles (id, role, handle, gender, lights, unlock_all, visible) values (NW, 'seeker', 'Light New', 'woman', 7, true, true);
  execute 'reset role';
  perform t.ok((select lights = 0 and not unlock_all and not visible from public.profiles where id = NW), 'a person''s own new row starts with no lights, nothing unlocked, not visible');
  perform t.as_user(NW);
  perform t.err('update public.profiles set lights = 7 where id = auth.uid()', 'permission denied', 'nobody changes their lights directly');
  perform t.err('update public.profiles set unlock_all = true where id = auth.uid()', 'permission denied', 'nobody unlocks directly');
  perform t.err('select * from public.testers', 'permission denied', 'nobody reads the testers table');
  perform t.err('select * from public.light_settings', 'permission denied', 'nobody reads the settings table');

  -- ── before the first light ──
  perform t.as_user(A);
  r := public.my_access();
  perform t.ok((r->>'counted')::int = 0 and not (r->>'browse')::boolean and not (r->>'express')::boolean, 'no lights: nothing open');
  perform t.ok(not exists (select 1 from public.explore_list()), 'no lights: Explore shows nobody');
  perform t.err(format('select public.star_person(%L, true)', B), 'first light', 'no lights: no stars');
  perform t.err('update public.profiles set visible = true where id = auth.uid()', 'third light', 'no lights: cannot appear in Explore');
  perform t.err('select public.set_my_lights(8)', 'between 0 and 7', 'more than seven lights is refused');
  perform t.err('select public.set_my_lights(-1)', 'between 0 and 7', 'fewer than none is refused');

  -- ── light 1: look and star, while not visible ──
  r := public.set_my_lights(1);
  perform t.ok((r->>'lights')::int = 1 and (r->>'browse')::boolean and not (r->>'appear')::boolean, 'light 1: Explore opens for looking');
  perform t.as_user(B);
  perform public.set_my_lights(2);
  perform t.err('update public.profiles set visible = true where id = auth.uid()', 'third light', 'light 2: still cannot appear');
  perform public.set_my_lights(3);
  update public.profiles set visible = true where id = B;
  perform t.ok((select visible from public.profiles where id = B), 'light 3: B appears in Explore');
  perform t.as_user(C);
  perform public.set_my_lights(7);
  update public.profiles set visible = true where id = C;
  perform t.as_user(T);
  perform public.set_my_lights(1);
  execute 'reset role';
  update public.light_settings set gate = false;                   -- T was visible from before this step, with one light
  update public.profiles set visible = true where id = T;
  update public.light_settings set gate = true;
  perform t.as_user(A);
  perform t.ok((select array_agg(e.id order by e.id) from public.explore_list() e) = (select array_agg(x order by x) from unnest(array[B, C]) x),
    'A looks without being visible: she sees B and C, not T (one light, though visible from before)');
  perform t.ok((select e.lights from public.explore_list() e where e.id = B) = 3 and (select e.lights from public.explore_list() e where e.id = C) = 7,
    'each person comes with their number of lights');
  perform t.ok((select count(*) from public.explore_people()) = 2, 'explore_people (older apps) gives the same list');
  perform t.ok(public.star_person(B, true), 'light 1: A stars B');
  perform t.err(format('select public.express_interest(%L)', C), 'third light', 'light 1: no interest');
  r := public.set_my_lights(0);
  perform t.ok((r->>'lights')::int = 1, 'the number of lights never goes down');

  -- ── light 3: appear, receive, answer, but not send first ──
  perform public.set_my_lights(3);
  update public.profiles set visible = true where id = A;
  perform t.err(format('select public.express_interest(%L)', B), 'after all seven', 'light 3: cannot send interest first');
  perform t.as_user(B);
  perform t.err(format('select public.express_interest(%L)', A), 'after all seven', 'B (light 3) cannot send A interest first either');
  perform t.as_user(C);
  perform t.err(format('select public.express_interest(%L)', T), 'not available', 'nobody sends interest to someone under three lights');
  r := public.express_interest(A);
  perform t.ok(r->>'mutual' = 'false', 'C (all seven) sends A interest');
  execute 'reset role';
  perform t.ok(exists (select 1 from public.push_outbox o where o.user_id = A and o.kind = 'interest'), 'A is told on her phone: someone is interested');
  update public.interests set created_at = now() - interval '1 hour' where from_id = C and to_id = A;   -- one test is one moment: C came first
  perform t.as_user(A);
  perform t.ok(exists (select 1 from public.my_notices() m where m.kind = 'interest'), 'A has the notice "someone is interested"');
  perform t.ok((select e.admires from public.explore_list() e where e.id = C), 'C glows for A in Explore');
  r := public.express_interest(C);
  perform t.ok(r->>'mutual' = 'true' and r->>'waiting' = 'true' and r->>'path_id' is null, 'A answers: mutual, but waiting for her lessons');
  execute 'reset role';
  perform t.ok(not exists (select 1 from public.paths p where least(p.a_id, p.b_id) = least(A, C) and greatest(p.a_id, p.b_id) = greatest(A, C)), 'no shared path yet');
  perform t.as_user(A);
  r := public.express_interest(C);
  perform t.ok(r->>'waiting' = 'true', 'answering twice says the same');
  perform t.ok(exists (select 1 from public.my_notices() m where m.kind = 'waiting' and m.peer = C), 'A: the notice "waiting", with C''s name');
  perform t.ok(not exists (select 1 from public.my_notices() m where m.kind = 'interest'), 'A: the interest she answered is no longer "someone is interested"');
  perform t.as_user(C);
  perform t.ok(exists (select 1 from public.my_notices() m where m.kind = 'waiting' and m.peer = A), 'C: the notice "waiting", with A''s name');
  perform t.ok((select e.interested and e.admires from public.explore_list() e where e.id = A), 'C still sees A in Explore, both interested');
  execute 'reset role';
  perform t.ok(exists (select 1 from public.push_outbox o where o.user_id = C and o.kind = 'waiting'), 'C is told on his phone (no name)');
  perform t.ok(public.push_text('waiting')->>'body' = 'You have a new mutual interest', 'the lock-screen words name nobody');

  -- either may withdraw while it waits
  perform t.as_user(A);
  perform t.ok(public.withdraw_interest(C), 'A withdraws her answer while it waits');
  perform t.ok(exists (select 1 from public.my_notices() m where m.kind = 'interest') and not exists (select 1 from public.my_notices() m where m.kind = 'waiting'),
    'A: back to "someone is interested"');
  execute 'reset role';
  select count(*) into n from public.interests i where i.from_id = A;
  perform t.as_user(A);
  r := public.express_interest(C);
  execute 'reset role';
  perform t.ok(r->>'waiting' = 'true' and n = (select count(*) from public.interests i where i.from_id = A), 'answering again is the same answer, not a new one');
  perform t.as_user(A);

  -- ── light 7: the shared path opens by itself ──
  r := public.set_my_lights(7);
  perform t.ok((r->>'express')::boolean, 'light 7: A may send interest first');
  execute 'reset role';
  select * into pth from public.paths p where least(p.a_id, p.b_id) = least(A, C) and greatest(p.a_id, p.b_id) = greatest(A, C);
  perform t.ok(pth.id is not null and pth.a_id = C and pth.status = 'open', 'when A lights all seven, the shared path opens (C was interested first)');
  perform t.ok(exists (select 1 from public.my_notices() m where m.kind = 'mutual' and m.peer = C) and not exists (select 1 from public.my_notices() m where m.kind = 'waiting'),
    'A: "mutual" now, not "waiting"');  -- my_notices reads auth.uid(), still A
  perform t.as_user(A);
  perform public.set_my_lights(7);
  execute 'reset role';
  perform t.ok((select count(*) from public.paths p where least(p.a_id, p.b_id) = least(A, C) and greatest(p.a_id, p.b_id) = greatest(A, C)) = 1, 'only one path, however often the app tells');
  perform t.as_user(A);
  perform t.ok(not exists (select 1 from public.explore_list() e where e.id = C), 'C leaves A''s Explore: they have a path');

  -- ── testers and "Unlock everything" ──
  perform t.as_user(T);
  perform t.err('select public.set_unlock_all(true)', 'admins and testers', 'a normal person cannot unlock everything');
  perform t.ok(not (public.set_unlock_all(false)->>'unlock_all')::boolean, 'switching it off is always allowed');
  perform t.as_user(B);
  perform t.err(format('select public.admin_set_tester(%L, true)', T), 'Only an admin', 'only an admin makes testers');
  perform t.as_user(ADM);
  perform t.err(format('select public.admin_set_tester(%L, true)', W), 'Only a seeker', 'a wali cannot be a tester');
  perform t.ok(public.admin_set_tester(T, true), 'the admin makes T a tester');
  perform t.ok(public.admin_set_tester(T, true), 'twice is harmless');
  perform t.ok(jsonb_array_length(public.admin_testers()) = 1 and public.admin_testers()->0->>'sign_in' = 'SK-LGTT-0004', 'the testers list shows T by sign-in ID');
  perform t.ok(exists (select 1 from jsonb_array_elements(public.admin_actions()) x where x->>'action' = 'set_tester'), 'it is written to the log');
  perform t.as_user(T);
  r := public.my_access();
  perform t.ok((r->>'may_unlock')::boolean and (r->>'tester')::boolean and (r->>'counted')::int = 1, 'T may unlock; until he does, one light counts');
  r := public.set_unlock_all(true);
  perform t.ok((r->>'counted')::int = 7 and (r->>'express')::boolean and (r->>'lights')::int = 1, 'with Unlock everything on, all seven count (his own number stays 1)');
  perform t.ok(public.express_interest(A)->>'mutual' = 'false', 'the unlocked tester sends interest first');
  perform t.as_user(ADM);
  perform t.ok((public.admin_lights(T)->>'counted')::int = 7 and (public.admin_lights(T)->>'tester')::boolean, 'the admin sees T''s lights and that he is a tester');
  perform t.ok((public.set_unlock_all(true)->>'counted')::int = 7, 'an admin may unlock everything too');
  perform t.ok(public.admin_set_tester(T, false) = false, 'the admin takes the tester role away');
  perform t.ok((public.admin_lights(T)->>'counted')::int = 1 and not (public.admin_lights(T)->>'unlock_all')::boolean, 'T is back to his own one light, unlocked no more');
  perform t.as_user(T);
  perform t.err('select public.set_unlock_all(true)', 'admins and testers', 'no longer a tester: cannot unlock again');

  -- ── with the gate off, everyone counts as all seven (the older walks) ──
  execute 'reset role';
  update public.light_settings set gate = false;
  perform t.as_user(NW);
  perform t.ok((public.my_access()->>'counted')::int = 7, 'gate off: everyone counts as all seven');
end $$;
rollback;
select 'all 25_light_steps checks passed' as result;
