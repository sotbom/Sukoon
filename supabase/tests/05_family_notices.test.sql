-- Checks for 05_family_notices.sql, run against the local stand-in database (see harness.sh).
--   psql -v ON_ERROR_STOP=1 -d sukoon_t -f this file
create schema if not exists t;
grant usage on schema t to public;
create or replace function t.as_user(u uuid) returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true); execute 'set local role authenticated'; end $$;
create or replace function t.ok(c boolean, msg text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAIL: %', msg; end if; raise notice 'PASS  %', msg; end $$;

begin;
do $$
declare
  A uuid := gen_random_uuid(); W uuid := gen_random_uuid();
  link public.wali_links; req public.wali_requests; r record; n int;
begin
  insert into auth.users (id, email) values (A, 'a@x'), (W, 'w@x');
  insert into public.profiles (id, role, handle, gender) values (A, 'seeker', 'Amber Mint', 'man'), (W, 'wali', 'Wali One', null);
  insert into public.wali_links (seeker_id, code, relation) values (A, 'WALICODE05', 'Father') returning * into link;
  perform t.as_user(W); perform public.accept_wali_invite('WALICODE05');

  -- my_wards: relation and gender, never the name
  select * into r from public.my_wards();
  perform t.ok(r.relation = 'Father' and r.gender = 'man', 'my_wards gives the relation and the gender');
  perform t.ok(not exists (select 1 from information_schema.routines rt
                             join information_schema.parameters pa on pa.specific_name = rt.specific_name
                            where rt.routine_schema = 'public' and rt.routine_name = 'my_wards' and pa.parameter_name = 'handle'),
               'my_wards has no handle column');

  -- a request sent with a name is stored without it
  perform t.as_user(A);
  insert into public.wali_requests (link_id, seeker_id, wali_id, about, ref)
  values (link.id, A, W, 'Quiet Plum', 'path-1') returning * into req;
  perform t.ok(req.about = 'a potential spouse', 'a new request never carries the other name');

  -- the wali reads it without a name
  perform t.as_user(W);
  select count(*) into n from public.wali_requests where wali_id = W and about = 'a potential spouse';
  perform t.ok(n = 1, 'the wali sees "a potential spouse"');
  perform t.ok(not exists (select 1 from public.wali_requests where about ilike '%plum%'), 'no name reaches the wali');

  -- answering still works, and the name cannot be added later
  perform public.answer_wali_request(req.id, 'approved');
  execute 'reset role';
  update public.wali_requests set about = 'Quiet Plum' where id = req.id;
  perform t.ok((select about from public.wali_requests where id = req.id) = 'a potential spouse', 'an update cannot put a name back');
  perform t.ok((select status from public.wali_requests where id = req.id) = 'approved', 'the answer is kept');
end $$;
rollback;

-- An old row with a name is cleaned when the script runs again (safe to run twice).
begin;
do $$
declare A uuid := gen_random_uuid(); W uuid := gen_random_uuid(); link public.wali_links;
begin
  insert into auth.users (id, email) values (A, 'a2@x'), (W, 'w2@x');
  insert into public.profiles (id, role, handle, gender) values (A, 'seeker', 'Amber Mint', 'woman'), (W, 'wali', 'Wali Two', null);
  insert into public.wali_links (seeker_id, code, relation, wali_id, status, accepted_at) values (A, 'WALICODE06', 'Brother', W, 'accepted', now()) returning * into link;
  alter table public.wali_requests disable trigger wali_requests_no_name;
  insert into public.wali_requests (link_id, seeker_id, wali_id, about, ref) values (link.id, A, W, 'Quiet Plum', 'old');
  alter table public.wali_requests enable trigger wali_requests_no_name;
end $$;
\ir ../05_family_notices.sql
do $$ begin
  perform t.ok(not exists (select 1 from public.wali_requests where about <> 'a potential spouse'), 'running the script again cleans old names');
end $$;
rollback;
