#!/usr/bin/env bash
# Builds a throw-away local PostgreSQL database that behaves like Supabase for our purposes, then
# loads the numbered scripts 01 to 25 (steps 1 to 27), then every file in supabase/migrations/ in name order
# (the baseline, then step 28 on), the way Supabase runs them. Used by the database tests and by the two-phone browser test.
#   - a stand-in `auth` schema: auth.users and auth.uid() (reads request.jwt.claim.sub, as Supabase does)
#   - the roles anon and authenticated, with the same default rights Supabase gives them
# Usage: harness.sh [dbname]     (needs a running cluster; see PGHOST/PGPORT below)
set -euo pipefail
DB="${1:-sukoon_t}"
export PGHOST="${PGHOST:-/tmp}" PGPORT="${PGPORT:-55432}" PGUSER="${PGUSER:-postgres}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
psql -q -d postgres -c "drop database if exists ${DB} with (force)" -c "create database ${DB}"
psql -q -v ON_ERROR_STOP=1 -d "$DB" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text, created_at timestamptz default now(), banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public to anon, authenticated;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase gives these roles rights on new tables by default; the scripts then revoke what they must.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
SQL
for f in 01_foundation 02_wali_requests 03_paths 04_conversation 05_family_notices 06_photos 07_push 08_interest_and_parting 09_backup 10_push_count 11_admin 12_account 13_names_and_steps 14_pilot 15_explore_rotation 16_admins_deletion_stars 17_private_chat 18_admin_console 19_admin_roles 20_cases 21_report_messages 22_standing 23_smart_reports 24_storage_limits 25_light_steps; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$HERE/$f.sql" >/dev/null
done
for f in "$HERE"/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null
done
# The older walks predate the closed pilot (14_pilot.sql): open it here. 14_pilot.test.sql turns it on again.
psql -q -v ON_ERROR_STOP=1 -d "$DB" -c "update public.pilot_settings set invite_only = false" >/dev/null
# The older walks write plain messages (before 17_private_chat.sql): allow them here. 17_private_chat.test.sql turns it on again.
psql -q -v ON_ERROR_STOP=1 -d "$DB" -c "update public.chat_settings set sealed_only = false" >/dev/null
# The older walks predate the steps of the lights (25_light_steps.sql): everyone counts as all seven here.
# 25_light_steps.test.sql turns the steps on again. They also send interest without photos (step 36):
# 36_three_photos.test.sql and browser-photos.mjs turn that on again.
psql -q -v ON_ERROR_STOP=1 -d "$DB" -c "update public.light_settings set gate = false, photos_first = false" >/dev/null
echo "database $DB ready"
