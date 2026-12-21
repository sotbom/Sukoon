-- Checks for step 31 (migrations/20261221120000_step_31_app_updates.sql), run against the local stand-in database
-- (see harness.sh). It runs the step 30 checks first (and those before), then step 31 twice (safe twice).
\ir 28_learner_gender.test.sql
\ir ../migrations/20261221120000_step_31_app_updates.sql
\ir ../migrations/20261221120000_step_31_app_updates.sql
create or replace function t.as_anon() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); execute 'set local role anon'; end $$;

begin;
do $$
declare
  U uuid := gen_random_uuid(); r jsonb;
  H text := repeat('a', 64); H2 text := repeat('b', 64);
  base text := 'https://x.supabase.co/storage/v1/object/public/app-updates/';
begin
  perform t.ok((select count(*) from public.schema_steps where step = 31) = 1, 'step 31 is recorded once');
  perform t.ok(public.version_parts('0.10.0') > public.version_parts('0.9.9'), '0.10.0 comes after 0.9.9');
  perform t.ok(public.version_parts('nonsense') = array[0, 0, 0], 'an odd version counts as 0.0.0');

  -- ── nobody but the server writes releases ──
  perform t.as_anon();
  perform t.err(format('insert into public.app_releases (version, notes, web_url, web_sha256) values (%L, %L, %L, %L)', '9.9.9', 'x', base || 'a.zip', H),
    'permission denied', 'a phone without an account cannot add a release');
  perform t.as_user(U);
  perform t.err(format('insert into public.app_releases (version, notes, web_url, web_sha256) values (%L, %L, %L, %L)', '9.9.9', 'x', base || 'a.zip', H),
    'permission denied', 'a signed-in person cannot add a release');
  perform t.ok(public.app_update('0.14.1', 0) is null, 'no releases yet: nothing to do');

  perform t.as_admin();
  perform t.err(format('insert into public.app_releases (version, notes) values (%L, %L)', '1.0.0', 'x'), 'app_releases_something', 'a release has a file');
  perform t.err(format('insert into public.app_releases (version, notes, web_url) values (%L, %L, %L)', '1.0.0', 'x', base || 'a.zip'), 'app_releases_web_whole', 'a file has its checksum');
  perform t.err(format('insert into public.app_releases (version, notes, web_url, web_sha256) values (%L, %L, %L, %L)', '1.0.0', 'x', 'http://evil/a.zip', H), 'app_releases_web_url_check', 'https only');
  perform t.err(format('insert into public.app_releases (version, notes, web_url, web_sha256) values (%L, %L, %L, %L)', 'v1', 'x', base || 'a.zip', H), 'app_releases_version_check', 'a version is three numbers');

  -- 0.15.0: the first with updates inside the app; Android parts level 1, so an APK and a bundle
  insert into public.app_releases (version, notes, native, web_url, web_sha256, web_bytes, apk_url, apk_sha256, apk_bytes, published_at)
    values ('0.15.0', 'Updates inside the app.', 1, base || '0.15.0/web.zip', H, 900000, base || '0.15.0/app.apk', H2, 5000000, now() - interval '2 days');
  -- 0.15.1: a web change only
  insert into public.app_releases (version, notes, native, web_url, web_sha256, web_bytes, published_at)
    values ('0.15.1', 'A kinder lesson screen.', 1, base || '0.15.1/web.zip', H, 910000, now() - interval '1 day');

  perform t.as_anon();
  -- ── a phone with the new Android parts: a live update, with every newer note ──
  r := public.app_update('0.15.0', 1);
  perform t.ok(r->>'kind' = 'web' and r->>'version' = '0.15.1' and r->>'url' = base || '0.15.1/web.zip' and r->>'sha256' = H, 'live update to 0.15.1');
  perform t.ok(jsonb_array_length(r->'notes') = 1 and r->'notes'->0->>'notes' = 'A kinder lesson screen.', 'only the notes it has not seen');
  perform t.ok(not (r->>'required')::boolean, 'not required');
  perform t.ok(public.app_update('0.15.1', 1) is null, 'up to date: nothing');
  perform t.ok(public.app_update('0.16.0', 1) is null, 'a phone newer than every release: nothing');

  -- ── an older APK (before 0.15.0, level 0): the APK first ──
  r := public.app_update('0.14.1', 0);
  perform t.ok(r->>'kind' = 'apk' and r->>'version' = '0.15.0' and r->>'url' = base || '0.15.0/app.apk' and r->>'sha256' = H2, 'the newest APK');
  perform t.ok(jsonb_array_length(r->'notes') = 2 and r->'notes'->0->>'version' = '0.15.1', 'both notes, newest first');
  perform t.ok(public.app_update('0.14.1', null)->>'kind' = 'apk', 'no level given counts as 0');

  -- ── a release that must be installed ──
  perform t.as_admin();
  insert into public.app_releases (version, notes, native, web_url, web_sha256, required)
    values ('0.15.2', 'A safety fix.', 1, base || '0.15.2/web.zip', H, true);
  perform t.as_user(U);
  r := public.app_update('0.15.0', 1);
  perform t.ok(r->>'version' = '0.15.2' and (r->>'required')::boolean, 'required when any newer release is');
  perform t.ok(public.app_update('0.15.2', 1) is null, 'and nothing once it is in');

  -- ── a newer level of Android parts with no APK yet: wait rather than break the app ──
  perform t.as_admin();
  insert into public.app_releases (version, notes, native, web_url, web_sha256) values ('0.16.0', 'Needs new Android parts.', 2, base || '0.16.0/web.zip', H);
  perform t.as_anon();
  r := public.app_update('0.15.2', 1);
  perform t.ok(r is null, 'the bundle needs Android parts this phone lacks, and there is no newer APK: nothing yet');
  perform t.as_admin();
  update public.app_releases set apk_url = base || '0.16.0/app.apk', apk_sha256 = H2 where version = '0.16.0';
  perform t.as_anon();
  r := public.app_update('0.15.2', 1);
  perform t.ok(r->>'kind' = 'apk' and r->>'version' = '0.16.0', 'then its APK');
  perform t.ok(public.app_update('0.15.2', 2)->>'kind' = 'web', 'a phone that already has level 2 takes the live update');
end $$;
rollback;
select 'all step 31 checks passed' as result;
