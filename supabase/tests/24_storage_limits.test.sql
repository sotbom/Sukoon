-- Checks for 24_storage_limits.sql, run against the local stand-in database (see harness.sh).
-- It runs the 22 checks first (and those before), then runs script 24 twice (safe twice).
\ir 22_standing.test.sql
\ir ../24_storage_limits.sql
\ir ../24_storage_limits.sql

begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); W uuid := gen_random_uuid(); M uuid := gen_random_uuid();
  salt text := 'c2FsdHNhbHRzYWx0c2FsdA=='; iv text := 'aXZpdml2aXZpdml2';
  small text := repeat('QUJD', 50);
  big text := repeat('QUJD', 250001);            -- 1,000,004 characters: just over the small limit
  pic text := 'data:image/jpeg;base64,' || repeat('QUJD', 40);
  save text;
begin
  insert into auth.users (id, email) values (A, 'sk-lima-0001@id.test'), (B, 'sk-limb-0002@id.test'),
    (W, 'sk-limw-0003@id.test'), (M, 'sk-limm-0004@id.test');
  insert into public.profiles (id, role, handle, gender) values
    (A, 'seeker', 'Limit Asma', 'woman'), (B, 'seeker', 'Limit Bilal', 'man'), (W, 'wali', null, null), (M, 'seeker', 'Limit Maryam', 'woman');
  insert into public.pilot_members (user_id) values (B);
  perform public.make_admin('SK-LIMM-0004');
  update public.pilot_settings set invite_only = true;
  perform t.ok((select count(*) from public.schema_steps where step = 26) = 1, 'step 26 is recorded once');

  -- ── the locked copy, while the pilot is invite only ──
  save := 'select public.save_backup(%L, 310000, %L, %L)';
  perform t.as_user(A);
  perform public.save_backup(salt, 310000, iv, small);
  perform t.ok(public.my_backup()->>'ct' = small, 'someone not yet admitted still keeps a small copy (lessons, journal)');
  perform t.err(format(save, salt, iv, big), 'invitation code', 'someone not yet admitted cannot store a copy over 1 MB');
  perform t.ok(public.my_backup()->>'ct' = small, 'the refused copy left the old one as it was');
  perform t.as_user(W);
  perform t.err(format(save, salt, iv, big), 'invitation code', 'a wali account cannot store a copy over 1 MB');
  perform t.as_user(B);
  perform public.save_backup(salt, 310000, iv, big);
  perform t.ok(char_length(public.my_backup()->>'ct') = 1000004, 'a pilot member keeps a large copy');
  perform t.err(format(save, salt, iv, repeat('A', 3000004)), 'not a locked copy', 'the 3 MB limit still holds for everyone');
  perform t.as_user(M);
  perform public.save_backup(salt, 310000, iv, big);
  perform t.ok(char_length(public.my_backup()->>'ct') = 1000004, 'an admin keeps a large copy');

  -- ── the photo, while the pilot is invite only ──
  perform t.as_user(A);
  perform t.err(format('select public.set_my_photo(%L)', pic), 'closed pilot', 'someone not yet admitted cannot add a photo');
  perform t.ok(public.my_photo()->>'photo' is null, 'no photo was kept');
  perform t.as_user(B);
  perform public.set_my_photo(pic);
  perform t.ok(public.my_photo()->>'photo' = pic, 'a pilot member adds a photo');
  perform public.set_my_photo(pic || 'QUJD');
  perform t.ok(public.my_photo()->>'photo' = pic || 'QUJD', 'a pilot member changes their photo');
  perform t.as_user(M);
  perform public.set_my_photo(pic);
  perform t.ok(public.my_photo()->>'photo' = pic, 'an admin adds a photo');

  -- ── the owner in the SQL Editor is never stopped, and nothing stored is changed ──
  execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true);
  insert into public.backups (user_id, salt, iter, iv, ct) values (W, salt, 310000, iv, big);
  insert into public.photos (user_id, data) values (A, pic);
  perform t.ok((select char_length(ct) from public.backups where user_id = W) = 1000004, 'the owner can store a large copy for anyone');
  perform t.ok(exists (select 1 from public.photos where user_id = A), 'the owner can store a photo for anyone');

  -- ── once the pilot is open to everyone ──
  update public.pilot_settings set invite_only = false;
  perform t.as_user(A);
  perform public.save_backup(salt, 310000, iv, big);
  perform t.ok(char_length(public.my_backup()->>'ct') = 1000004, 'with the pilot open, any seeker keeps a large copy');
  perform public.set_my_photo(pic || 'QUJD');
  perform t.ok(public.my_photo()->>'photo' = pic || 'QUJD', 'with the pilot open, any seeker adds a photo');
  perform t.as_user(W);
  perform t.err(format(save, salt, iv, big), 'invitation code', 'a wali still keeps only a small copy');
  perform public.save_backup(salt, 310000, iv, small);
  perform t.ok(public.my_backup()->>'ct' = small, 'a wali replaces their copy with a small one');
end $$;
rollback;
select 'all 24_storage_limits checks passed' as result;
