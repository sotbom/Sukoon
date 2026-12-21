-- Checks for step 28 (migrations/20261221000100_step_28_photo_profile.sql, once 26_photo_profile.sql), run against
-- the local stand-in database (see harness.sh). It runs the 25 checks first (and those before), then step 28 twice (safe twice).
\ir 25_light_steps.test.sql
\ir ../migrations/20261221000100_step_28_photo_profile.sql
\ir ../migrations/20261221000100_step_28_photo_profile.sql

begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  jpg text := 'data:image/jpeg;base64,' || repeat('QUJD', 40);
  pid uuid; early uuid; s jsonb; at1 bigint;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,D]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Face Amna','woman',true), (B,'seeker','Face Bilal','man',true),
    (C,'seeker','Face Saad','man',true), (D,'seeker','Face Dua','woman',true);
  perform t.ok((select count(*) from public.schema_steps where step = 28) = 1, 'step 28 is recorded once');
  foreach pid in array array[A,B,C,D] loop perform t.as_user(pid); perform public.set_my_photo(jpg); end loop;

  -- before the seven lights are lit, nobody can agree
  perform t.as_user(C); perform public.express_interest(D);
  perform t.as_user(D); early := (public.express_interest(C)->>'path_id')::uuid;
  perform t.as_user(C); perform public.seal_light(early, 'niyyah', 'only one light');
  perform t.err(format('select public.reveal_photo(%L, true)', early), 'all seven lights', 'no agreement before the seven lights');
  perform t.ok(not (public.reveal_photo(early, false)->>'mine_agreed')::boolean, 'withdrawing is always allowed');
  perform t.as_user(A);
  perform t.err(format('select public.photo_brief(%L)', early), 'not yours', 'an outsider cannot ask for the brief');

  -- after the seven lights
  pid := t.lit_pair(A, B);
  perform t.as_user(A);
  s := public.reveal_photo(pid, true);
  perform t.ok((s->>'mine_agreed')::boolean and not (s->>'revealed')::boolean, 'one yes after the lights reveals nothing');
  perform t.as_user(B);
  s := public.photo_brief(pid);
  perform t.ok(not (s->>'mine_agreed')::boolean and not (s->>'revealed')::boolean and s->'their_at' = 'null'::jsonb and not (s ? 'their_agreed'),
    'the brief does not tell B that A agreed');
  perform public.reveal_photo(pid, true);
  s := public.photo_brief(pid);
  perform t.ok((s->>'revealed')::boolean and (s->>'their_at')::bigint > 0, 'both agreed: the brief says so, with when their photo changed');
  perform t.ok(s::text not like '%base64%', 'the brief never carries the picture');
  at1 := (s->>'their_at')::bigint;
  perform t.ok((public.photo_state(pid)->>'their_photo') = jpg, 'photo_state still gives the picture');

  -- a changed photo withdraws its owner's agreement; agreeing again gives a new time
  perform t.as_admin();   -- make the stored photo look a minute old (now() does not move inside one transaction)
  update public.photos set updated_at = now() - interval '1 minute' where user_id = A;
  perform t.as_user(B);
  at1 := (public.photo_brief(pid)->>'their_at')::bigint;
  perform t.as_user(A);
  perform public.set_my_photo(jpg || 'QUJD');
  perform t.as_user(B);
  perform t.ok(not (public.photo_brief(pid)->>'revealed')::boolean, 'a changed photo hides both faces');
  perform t.as_user(A); perform public.reveal_photo(pid, true);
  perform t.as_user(B);
  perform t.ok((public.photo_brief(pid)->>'their_at')::bigint > at1, 'the new photo has a new time, so the phone fetches it again');

  -- one switch off hides both
  perform public.reveal_photo(pid, false);
  perform t.as_user(A);
  perform t.ok(not (public.photo_brief(pid)->>'revealed')::boolean and public.photo_brief(pid)->'their_at' = 'null'::jsonb, 'one switch off hides both');

  -- a closed introduction shows nothing and takes no new yes
  perform t.as_user(B); perform public.reveal_photo(pid, true);
  perform t.as_admin(); update public.paths set status = 'closed' where id = pid; perform t.as_user(B);
  perform t.ok(not (public.photo_brief(pid)->>'revealed')::boolean, 'a closed introduction shows no face');
  perform t.as_user(A);
  perform t.err(format('select public.reveal_photo(%L, true)', pid), 'has closed', 'no new yes on a closed introduction');
end $$;
rollback;
select 'all 26_photo_profile checks passed' as result;
