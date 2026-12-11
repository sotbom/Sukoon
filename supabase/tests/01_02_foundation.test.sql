-- Checks for 01_foundation.sql and 02_wali_requests.sql (and what later steps changed in them), run against the
-- local stand-in database (see harness.sh). Every check prints PASS or stops the run with the reason.
\ir 03_paths.test.sql
begin;
do $$
declare
  S1 uuid := gen_random_uuid(); S2 uuid := gen_random_uuid(); W1 uuid := gen_random_uuid(); W2 uuid := gen_random_uuid();
  link public.wali_links; req public.wali_requests; n int;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[S1,S2,W1,W2]) as g(u);

  -- ───────── profiles: each person only their own ─────────
  perform t.as_user(S1);
  insert into public.profiles (id, role, handle, gender) values (S1, 'seeker', 'Found Seeker', 'woman');
  perform t.ok(true, 'a person creates their own profile');
  perform t.err(format('insert into public.profiles (id, role) values (%L, %L)', S2, 'seeker'), 'row-level security', 'nobody creates a profile for someone else');
  perform t.err('update public.profiles set role = ''wali'' where id = auth.uid()', 'permission denied', 'a person can never change their role');
  perform t.err(format('update public.profiles set handle = %L where id = auth.uid()', 'Bad <b>'), 'profiles_handle_plain', 'markup in a name is refused');
  perform t.as_user(S2); insert into public.profiles (id, role, handle, gender) values (S2, 'seeker', 'Other Seeker', 'man');
  perform t.as_user(W1); insert into public.profiles (id, role) values (W1, 'wali');
  perform t.as_user(W2); insert into public.profiles (id, role) values (W2, 'wali');
  perform t.as_user(S1);
  perform t.ok((select count(*) from public.profiles) = 1, 'a person reads only their own profile');
  update public.profiles set handle = 'Other Seeker 2' where id = S2;
  get diagnostics n = row_count;
  perform t.ok(n = 0, 'a person cannot change someone else''s profile');
  execute 'set local role anon';
  perform t.err('select * from public.profiles', 'permission denied', 'a visitor who is not signed in reads nothing');

  -- ───────── wali_links: an invitation, accepted once by a wali ─────────
  perform t.as_user(S1);
  insert into public.wali_links (seeker_id, code, relation) values (S1, 'FOUNDCODE1', 'Father');
  perform t.err(format('insert into public.wali_links (seeker_id, code) values (%L, %L)', S1, 'FOUNDCODE2'), 'wali_links_one_per_seeker', 'one wali at a time');
  perform t.as_user(W1);
  perform t.err(format('insert into public.wali_links (seeker_id, code) values (%L, %L)', W1, 'WALICODE01'), 'row-level security', 'a wali cannot make an invitation');
  perform t.as_user(S2);
  perform t.ok((select count(*) from public.wali_links) = 0, 'nobody can list other people''s codes');
  perform t.err('select public.accept_wali_invite(''FOUNDCODE1'')', 'Only a wali', 'a seeker cannot accept an invitation');
  perform t.as_user(W1);
  perform t.err('select public.accept_wali_invite(''NOSUCHCODE'')', 'not valid', 'a wrong code is refused');
  link := public.accept_wali_invite(' foundcode1 ');
  perform t.ok(link.wali_id = W1 and link.status = 'accepted', 'the wali accepts with the code, in any letter case');
  perform t.as_user(W2);
  perform t.err('select public.accept_wali_invite(''FOUNDCODE1'')', 'already been used', 'a code works once');
  perform t.as_user(W1);
  perform t.ok((select count(*) from public.wali_links) = 1, 'the wali sees the invitation they accepted');
  perform t.ok((select count(*) from public.my_wards()) = 1, 'and has one ward');
  perform t.ok((select count(*) from public.my_wards() w where to_jsonb(w)::text like '%Found Seeker%') = 0, 'a wali is shown no name (D-53)');

  -- ───────── wali_requests: the seeker asks, only their wali answers ─────────
  perform t.as_user(S1);
  insert into public.wali_requests (link_id, seeker_id, wali_id, about, ref) values (link.id, S1, W1, 'Quiet River', 'path-1') returning * into req;
  perform t.ok(req.about = 'a potential spouse', 'a request stores no name (D-53)');
  perform t.err(format('insert into public.wali_requests (link_id, seeker_id, wali_id, about, ref) values (%L, %L, %L, %L, %L)', link.id, S1, W2, 'x', 'path-2'), 'row-level security', 'a request goes only to one''s own wali');
  perform t.err(format('select public.answer_wali_request(%L, %L)', req.id, 'approved'), 'not addressed to you', 'a seeker cannot approve their own request');
  perform t.as_user(W2);
  perform t.ok((select count(*) from public.wali_requests) = 0, 'another wali sees nothing');
  perform t.err(format('select public.answer_wali_request(%L, %L)', req.id, 'approved'), 'not addressed to you', 'another wali cannot answer');
  perform t.as_user(W1);
  perform t.err(format('select public.answer_wali_request(%L, %L)', req.id, 'maybe'), 'approved or declined', 'only approved or declined');
  perform t.ok((public.answer_wali_request(req.id, 'approved')).status = 'approved', 'the wali approves');
  perform t.as_user(S1);
  perform t.ok((select status from public.wali_requests where id = req.id) = 'approved', 'the seeker sees the answer');
  delete from public.wali_links where id = link.id;
  perform t.ok(not exists (select 1 from public.wali_requests where id = req.id), 'removing the wali removes the requests with them');
end $$;
rollback;
select 'all 01_02_foundation checks passed' as result;
