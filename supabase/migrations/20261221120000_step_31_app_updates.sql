-- Sukoon, step 31 (v0.15.0): updates inside the app, with patch notes (D-109).
-- A migration (D-105): Supabase runs it by itself when the pull request that adds it is merged into main.
-- It runs after step 30. Safe to run more than once.
--
-- What changes:
--   * public.app_releases: one row for each published version of the app: its patch notes, and where its files are.
--     A release has a web bundle (the www/ folder as a zip: a "live update", no reinstall), an APK (a whole new
--     Android app, for when the Android parts change), or both. `native` is the level of the Android parts the
--     release needs (package.json "nativeVersion"); a phone whose installed APK is older needs the APK.
--   * public.app_update(p_version, p_native): what the phone should do. The app only asks and shows (rule 2).
--   * The Storage bucket "app-updates" (public: anyone may download; nobody may upload except the Edge Function
--     "release", which uses the service role). The app is not secret: the same files are inside every APK.
-- Who writes: only the Edge Function "release" (supabase/functions/release), started by the GitHub workflow
-- "Publish an app update". Nobody with the publishable key can add, change or remove a release.

-- ───────────── 1. the releases ─────────────
create table if not exists public.app_releases (
  version      text primary key check (version ~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$'),
  notes        text not null check (char_length(notes) between 1 and 4000),
  native       int not null default 0 check (native between 0 and 999),
  web_url      text check (web_url ~ '^https://'),
  web_sha256   text check (web_sha256 ~ '^[0-9a-f]{64}$'),
  web_bytes    bigint check (web_bytes > 0),
  apk_url      text check (apk_url ~ '^https://'),
  apk_sha256   text check (apk_sha256 ~ '^[0-9a-f]{64}$'),
  apk_bytes    bigint check (apk_bytes > 0),
  required     boolean not null default false,
  published_at timestamptz not null default now(),
  constraint app_releases_web_whole check ((web_url is null) = (web_sha256 is null)),
  constraint app_releases_apk_whole check ((apk_url is null) = (apk_sha256 is null)),
  constraint app_releases_something check (web_url is not null or apk_url is not null)
);
alter table public.app_releases enable row level security;
revoke all on public.app_releases from anon, authenticated;
grant select on public.app_releases to anon, authenticated;
drop policy if exists app_releases_read on public.app_releases;
create policy app_releases_read on public.app_releases for select to anon, authenticated using (true);

-- '0.14.1' -> {0,14,1}, so that 0.10.0 comes after 0.9.9. Anything else -> {0,0,0}.
create or replace function public.version_parts(p_version text) returns int[]
language sql immutable set search_path = '' as $$
  select case when p_version ~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$' then string_to_array(p_version, '.')::int[] else array[0, 0, 0] end
$$;

-- ───────────── 2. what the phone should do ─────────────
-- p_version: the version the phone is running now (www/js/content/brand.js).
-- p_native:  the level of the Android parts in the installed APK (from its version code; 0 for APKs before 0.15.0).
-- Returns null when there is nothing newer. Otherwise:
--   { version, kind: 'web' | 'apk', notes: [{version, notes, date}] (every release newer than the phone, newest first, at most 12),
--     required, url, sha256, bytes }
-- kind 'web': download the zip and switch to it. kind 'apk': download the APK and hand it to Android's installer;
-- then `version`, `url`, `sha256`, `bytes` are those of the newest release that has an APK. After installing it, the
-- phone asks again and gets any web update that came after that APK.
create or replace function public.app_update(p_version text, p_native int default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine int[] := public.version_parts(p_version);
  newest public.app_releases; apk public.app_releases; notes jsonb; must boolean;
begin
  select * into newest from public.app_releases r
    where public.version_parts(r.version) > mine
    order by public.version_parts(r.version) desc limit 1;
  if newest.version is null then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object('version', x.version, 'notes', x.notes, 'date', to_char(x.published_at, 'YYYY-MM-DD'))
                            order by public.version_parts(x.version) desc), '[]'::jsonb),
         coalesce(bool_or(x.required), false)
    into notes, must
    from (select * from public.app_releases r where public.version_parts(r.version) > mine
          order by public.version_parts(r.version) desc limit 12) x;

  -- the Android parts on the phone are enough, and the newest release has a web bundle: a live update
  if newest.native <= coalesce(p_native, 0) and newest.web_url is not null then
    return jsonb_build_object('version', newest.version, 'kind', 'web', 'notes', notes, 'required', must,
                              'url', newest.web_url, 'sha256', newest.web_sha256, 'bytes', newest.web_bytes);
  end if;
  -- otherwise the newest APK
  select * into apk from public.app_releases r
    where r.apk_url is not null and public.version_parts(r.version) > mine
    order by public.version_parts(r.version) desc limit 1;
  if apk.version is null then return null; end if;   -- nothing this phone can install yet
  return jsonb_build_object('version', apk.version, 'kind', 'apk', 'notes', notes, 'required', must,
                            'url', apk.apk_url, 'sha256', apk.apk_sha256, 'bytes', apk.apk_bytes);
end $$;
revoke all on function public.app_update(text, int) from public;
grant execute on function public.app_update(text, int) to anon, authenticated;

-- ───────────── 3. the files ─────────────
-- On Supabase only (the local test database has no storage schema). Public: a download needs no sign-in.
-- At most 60 MB a file, and only zips and APKs.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('app-updates', 'app-updates', true, 62914560, array['application/zip', 'application/vnd.android.package-archive'])
      on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

insert into public.schema_steps (step, script) values (31, '20261221120000_step_31_app_updates.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 31 is in place: the app can offer updates with patch notes.' as result;
