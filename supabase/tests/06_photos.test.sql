-- Checks for 06_photos.sql, run against the local stand-in database (see harness.sh).
--   psql -v ON_ERROR_STOP=1 -d sukoon_t -f this file
-- The helpers are the same as in 04_conversation.test.sql.
\ir 05_family_notices.test.sql
\set jpg 'data:image/jpeg;base64,/9j/eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4'
begin;
select set_config('t.jpg', :'jpg', true);
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); W uuid := gen_random_uuid();
  pid uuid; s jsonb; jpg text := current_setting('t.jpg'); r jsonb;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,W]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Quiet River','woman',true), (B,'seeker','Steady Cedar','man',true),
    (C,'seeker','Hidden Oak','man',true), (W,'wali','Abbu',null,false);

  perform t.as_user(A);
  perform t.err('select * from public.photos', 'permission denied', 'photos cannot be read directly');
  perform t.err('select * from public.photo_reveals', 'permission denied', 'reveals cannot be read directly');
  perform t.err($q$select public.set_my_photo('<svg onload=alert(1)>')$q$, 'could not be used', 'only a JPEG is accepted');
  perform t.err(format('select public.set_my_photo(%L)', 'data:image/jpeg;base64,' || repeat('A', 400001)), 'could not be used', 'a photo that is too big is refused');
  perform public.set_my_photo(jpg);
  perform t.ok(public.my_photo()->>'photo' = jpg, 'A can read her own photo');
  perform t.as_user(W);
  perform t.err(format('select public.set_my_photo(%L)', jpg), 'Only a person looking', 'a wali adds no photo');

  -- Explore never shows a photo
  perform t.as_user(B);
  perform t.ok(not exists (select 1 from public.discover() d where to_jsonb(d)::text like '%base64%'), 'Explore never carries a photo');

  pid := t.lit_pair(A, B);   -- mutual: a path exists
  perform t.as_user(C);
  perform t.err(format('select public.photo_state(%L)', pid), 'not yours', 'an outsider cannot ask');
  perform t.as_user(B);
  perform t.err(format('select public.reveal_photo(%L, true)', pid), 'Add your photo first', 'no agreement without a photo');
  perform public.set_my_photo(jpg);

  perform t.as_user(A);
  s := public.reveal_photo(pid, true);
  perform t.ok((s->>'mine_agreed')::boolean and not (s->>'revealed')::boolean and s->'their_photo' = 'null'::jsonb, 'my agreement alone reveals nothing');
  perform t.as_user(B);
  s := public.photo_state(pid);
  perform t.ok(not (s->>'mine_agreed')::boolean and not (s->>'revealed')::boolean and not (s ? 'their_agreed'), 'B is not told that A agreed');
  s := public.reveal_photo(pid, true);
  perform t.ok((s->>'revealed')::boolean and s->>'their_photo' = jpg, 'both agreed: B sees A''s face');
  perform t.as_user(A);
  perform t.ok((public.photo_state(pid)->>'their_photo') = jpg, 'and A sees B''s face');

  perform public.reveal_photo(pid, false);
  perform t.as_user(B);
  perform t.ok(not (public.photo_state(pid)->>'revealed')::boolean, 'one withdrawal hides both faces');
  perform t.as_user(A); perform public.reveal_photo(pid, true);
  perform t.as_user(B);
  perform t.ok((public.photo_state(pid)->>'revealed')::boolean, 'agreeing again shows them again');
  perform public.set_my_photo(jpg || 'AAAA');
  perform t.ok(not (public.photo_state(pid)->>'mine_agreed')::boolean and not (public.photo_state(pid)->>'revealed')::boolean, 'a changed photo needs a new agreement');
  perform public.reveal_photo(pid, true);
  perform t.ok((public.photo_state(pid)->>'revealed')::boolean, 'agreed again');

  execute 'reset role';
  update public.paths set status = 'closed', closed_at = now() where id = pid;
  perform t.as_user(A);
  perform t.ok(not (public.photo_state(pid)->>'revealed')::boolean, 'a closed introduction shows no face');
  perform t.err(format('select public.reveal_photo(%L, true)', pid), 'has closed', 'no new agreement after it closed');
  perform public.clear_my_photo();
  perform t.ok(public.my_photo()->>'photo' is null, 'A can remove her photo');
end $$;
rollback;
