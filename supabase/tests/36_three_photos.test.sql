-- Checks for step 36 (20261231090000_step_36_three_photos.sql), on a database freshly built by harness.sh.
-- It runs the 05 checks first (they bring the helpers), then the migration twice (safe twice).
\ir 05_family_notices.test.sql
\ir ../migrations/20261231090000_step_36_three_photos.sql
\ir ../migrations/20261231090000_step_36_three_photos.sql

begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); ADM uuid := gen_random_uuid(); W uuid := gen_random_uuid(); N uuid := gen_random_uuid(); M uuid := gen_random_uuid();
  p text := 'data:image/jpeg;base64,' || repeat('QUJD', 40);   -- p || 'AAAA', p || 'BBBB', … are different pictures
  pid uuid; s jsonb; at1 bigint; rid uuid; l text;
begin
  perform t.ok((select count(*) from public.schema_steps where step = 36) = 1, 'step 36 is recorded once');
  update public.light_settings set photos_first = true;
  insert into auth.users (id, email) select u, u::text from unnest(array[A, B, ADM, W]) u;
  insert into public.profiles (id, role, handle, gender, visible) values
    (A, 'seeker', 'Photo Amber', 'woman', true), (B, 'seeker', 'Photo Basil', 'man', true), (ADM, 'seeker', 'Photo Admin', 'man', false);
  insert into public.profiles (id, role, handle) values (W, 'wali', 'Photo Wali');
  insert into public.admins (user_id) values (ADM);

  -- ── my own three ──
  perform t.as_user(W); perform t.err(format('select public.set_my_photo_at(1, %L)', p), 'Only a person looking', 'a wali adds no photo');
  perform t.as_user(A);
  perform t.err('select data from public.photo_angles', 'permission denied', 'nobody reads the table from the app');
  perform t.err(format('select public.set_my_photo_at(2, %L)', p), 'main photo first', 'the main photo comes first');
  perform t.ok(public.set_my_photo(p)->>'count' = '1', 'an older app still sets the main photo');
  perform t.err(format('select public.set_my_photo_at(2, %L)', p), 'already added', 'the same picture is refused as a second photo');
  perform t.err(format('select public.set_my_photo_at(4, %L)', p), 'three places', 'there is no fourth place');
  perform t.err('select public.set_my_photo_at(2, ''<svg onload=alert(1)>'')', 'could not be used', 'only a JPEG is accepted');
  perform public.set_my_photo_at(2, p || 'AAAA');
  perform t.err(format('select public.set_my_photo_at(3, %L)', p || 'AAAA'), 'already added', 'nor as a third');
  s := public.my_photo();
  perform t.ok(s->>'photo' = p and s->'photos'->>1 = p || 'AAAA' and s->'photos'->2 = 'null'::jsonb, 'I read my photos in their places');

  -- ── all three before a yes ──
  pid := t.ready_pair(A, B);
  -- ready_pair may skip the answers of the lights: a yes needs all seven from both
  perform t.as_admin();
  foreach l in array array['niyyah','aaina','guftagu','sulh','ghar','deen','ufuq'] loop
    insert into public.light_answers (path_id, author_id, light, body) values (pid, A, l, 'x'), (pid, B, l, 'x') on conflict do nothing;
  end loop;
  perform t.as_user(A);
  perform t.ok(not (public.photo_brief(pid)->>'has_mine')::boolean and public.photo_brief(pid)->>'my_count' = '2', 'two photos are not enough, and the app is told how many');
  perform t.err(format('select public.reveal_photo(%L, true)', pid), 'three photos first', 'no yes with two photos');
  perform public.set_my_photo_at(3, p || 'BBBB');
  perform t.ok((public.reveal_photo(pid, true)->>'mine_agreed')::boolean, 'a yes with all three');
  perform t.as_user(B);
  s := public.photo_state(pid);
  perform t.ok(not (s->>'revealed')::boolean and s->'their_photos' = 'null'::jsonb and s->'their_photo' = 'null'::jsonb and not (s ? 'their_agreed'), 'B sees nothing, and is not told that A agreed');
  perform public.set_my_photo_at(1, p || 'CCCC'); perform public.set_my_photo_at(2, p || 'DDDD'); perform public.set_my_photo_at(3, p || 'EEEE');
  s := public.reveal_photo(pid, true);
  perform t.ok((s->>'revealed')::boolean and s->>'their_photo' = p and s->'their_photos'->>2 = p || 'BBBB', 'both agreed: all three of theirs, the main one first');

  -- ── another order keeps the yes; a new picture withdraws it ──
  perform t.as_admin();
  update public.photos set updated_at = now() - interval '1 minute' where user_id = A;
  update public.photo_angles set updated_at = now() - interval '1 minute' where user_id = A;
  perform t.as_user(B); at1 := (public.photo_brief(pid)->>'their_at')::bigint;
  perform t.as_user(A); perform public.make_main_photo(3);
  perform t.as_user(B); s := public.photo_state(pid);
  perform t.ok((s->>'revealed')::boolean and s->>'their_photo' = p || 'BBBB' and s->'their_photos'->>2 = p, 'the third photo is now the main one, and both still see each other');
  perform t.ok((public.photo_brief(pid)->>'their_at')::bigint > at1, 'the phone is told to fetch them again');
  perform t.as_user(A); perform t.err('select public.make_main_photo(1)', 'no photo there', 'only photo 2 or 3 can become the main one');
  perform public.set_my_photo_at(2, p || 'FFFF');
  perform t.as_user(B); perform t.ok(not (public.photo_brief(pid)->>'revealed')::boolean, 'a changed second photo hides both faces');
  perform t.as_user(A); perform public.reveal_photo(pid, true);

  -- ── a yes from before this step, with one photo, is kept ──
  perform t.as_admin(); delete from public.photo_angles where user_id = A;
  perform t.as_user(B); s := public.photo_state(pid);
  perform t.ok((s->>'revealed')::boolean and s->'their_photos'->1 = 'null'::jsonb, 'an earlier agreement with one photo still stands');
  perform t.as_user(A); perform t.ok((public.reveal_photo(pid, true)->>'mine_agreed')::boolean, 'and saying yes again does not fail');

  -- ── a report about the second picture ──
  perform t.err(format('select public.report_photo(%L, ''not_them'', null, 0)', pid), 'shown to you', 'there is no picture 0');
  rid := public.report_photo(pid, 'not_them', null, 2);
  perform t.ok((public.photo_state(pid)->>'mine_agreed')::boolean = false, 'reporting hides both faces');
  perform t.as_admin(); perform t.ok((select evidence from public.reports where id = rid) = p || 'DDDD', 'the report keeps the picture it is about');
  perform t.as_user(ADM);
  perform t.ok((public.admin_report_evidence(rid)->>'still_theirs')::boolean, 'the admin sees that it is still theirs');
  perform public.admin_remove_photo(rid);
  perform t.ok(not (public.admin_report_evidence(rid)->>'still_theirs')::boolean, 'and then that it is gone');
  perform t.as_admin(); perform t.ok(public._photo_count(B) = 0, 'removing one reported picture removes the set');

  -- ── sending interest needs all three, after seven lights ──
  perform t.as_admin();
  update public.light_settings set gate = true, photos_first = true;
  insert into auth.users (id, email) values (N, N::text), (M, M::text);
  insert into public.profiles (id, role, handle, gender, visible) values (N, 'seeker', 'Photo Noor', 'woman', false), (M, 'seeker', 'Photo Mahir', 'man', false);
  update public.profiles set lights = 7 where id = N; update public.profiles set lights = 4 where id = M;
  update public.profiles set visible = true where id in (N, M);
  perform t.as_user(N);
  perform t.err(format('select public.express_interest(%L)', M), 'three photos first', 'no interest without the three photos');
  perform public.set_my_photo_at(1, p); perform public.set_my_photo_at(2, p || 'AAAA');
  perform t.err(format('select public.express_interest(%L)', M), 'three photos first', 'nor with two of them');
  perform public.set_my_photo_at(3, p || 'BBBB');
  perform t.ok(not (public.express_interest(M)->>'mutual')::boolean, 'with all three, interest is sent');
  perform public.clear_my_photo();
  perform t.ok(not (public.express_interest(M)->>'mutual')::boolean, 'interest already sent is not questioned again');
  perform t.as_user(M);
  perform t.ok((public.express_interest(N)->>'mutual')::boolean, 'someone who answers with four lights is not asked for photos yet');

  -- ── and all of mine go at once ──
  perform t.as_user(A); perform public.set_my_photo_at(2, p || 'GGGG'); perform public.clear_my_photo();
  perform t.ok(public.my_photo()->'photos' = '[null, null, null]'::jsonb, 'removing my photos removes every one');
  perform t.as_admin(); perform t.ok(not exists (select 1 from public.photo_angles where user_id = A), 'nothing is left on the server');
end $$;
rollback;
select 'all 36_three_photos checks passed' as result;
