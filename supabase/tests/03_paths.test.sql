-- Checks for 03_paths.sql, run against the local stand-in database (see harness.sh).
-- Every check prints PASS or stops the run with the reason. It leaves its people behind, so run it on a database freshly built by harness.sh. Run: psql -v ON_ERROR_STOP=1 -d sukoon_t -f this file
create schema if not exists t;
grant usage on schema t to public;
create or replace function t.as_user(u uuid) returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true); execute 'set local role authenticated'; end $$;
create or replace function t.as_anon() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); execute 'set local role anon'; end $$;
create or replace function t.as_admin() returns void language plpgsql as $$
begin execute 'reset role'; end $$;
create or replace function t.ok(c boolean, msg text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAIL: %', msg; end if; raise notice 'PASS  %', msg; end $$;
-- run a statement, which must fail with a message containing `pat`
create or replace function t.err(stmt text, pat text, msg text) returns void language plpgsql as $$
declare m text; begin
  begin execute stmt; exception when others then m := sqlerrm; end;
  if m is null then raise exception 'FAIL: % (it succeeded)', msg; end if;
  if m not ilike '%' || pat || '%' then raise exception 'FAIL: % (wrong error: %)', msg, m; end if;
  raise notice 'PASS  %', msg;
end $$;
grant execute on all functions in schema t to public;

do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  W uuid := gen_random_uuid(); E uuid := gen_random_uuid(); F uuid := gen_random_uuid(); X uuid := gen_random_uuid();
  Z uuid := gen_random_uuid();
  r jsonb; s jsonb; pid uuid; pid2 uuid; n int; txt text; i int; rows int;
  lights text[] := array['niyyah','aaina','guftagu','sulh','ghar','deen','ufuq'];
  link public.wali_links; req public.wali_requests;
  rec record; extra uuid[] := '{}'; m uuid; k int;
begin
  -- people, created as the app would: by themselves, then switching visibility on
  perform t.as_admin();
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,D,W,E,F,X,Z]) as g(u);
  insert into public.profiles (id, role, handle, gender) values
    (A,'seeker','Quiet River','woman'), (B,'seeker','Steady Cedar','man'), (C,'seeker','Hidden Oak','man'), (D,'seeker','Soft Lantern','woman'),
    (W,'wali','Guardian','man'), (E,'seeker','Amber Dune','woman'), (F,'seeker','Calm Harbour','man'), (X,'seeker','Wide Sky','woman'),
    (Z,'seeker','Stray Wind','man');
  -- from step 16 (14_pilot.sql) appearing in Explore needs the promises: these people have accepted them
  if to_regclass('public.consents') is not null then
    execute 'insert into public.consents (user_id, version) select unnest($1), 1' using array[A,B,C,D,E,F,X,Z];
  end if;
  update public.profiles set visible = true where id in (B,D,E,F,X);

  -- ───────── Explore ─────────
  perform t.as_user(A);
  perform t.ok((select count(*) from public.discover()) = 0, 'a person who is not visible themselves sees nobody');
  update public.profiles set visible = true where id = A;
  get diagnostics rows = row_count;
  perform t.ok(rows = 1, 'a person can switch their own visibility on');
  update public.profiles set visible = true where id = C;
  get diagnostics rows = row_count;
  perform t.ok(rows = 0, 'but cannot change anyone else''s row');
  perform t.err(format('update public.profiles set role = ''wali'' where id = %L', A), 'permission denied', 'a role can never be changed');
  perform t.ok((select count(*) from public.discover()) = 2 and not exists (select 1 from public.discover() dd where dd.id in (C, D, W, A)),
    'A sees only B and F: visible men, not hidden C, not same-gender D, not wali W, not herself');
  perform t.ok((select count(*) from public.discover() dd where dd.interested) = 0, 'nothing is marked as interested yet');
  perform t.err('select * from public.interests', 'permission denied', 'interests cannot be read directly');
  perform t.err('select * from public.paths', 'permission denied', 'paths cannot be read directly');
  perform t.err('select * from public.light_answers', 'permission denied', 'light answers cannot be read directly');
  perform t.err('select * from public.path_choices', 'permission denied', 'choices cannot be read directly');
  perform t.err('select * from public.path_waivers', 'permission denied', 'waivers cannot be read directly');
  perform t.err('insert into public.interests (from_id, to_id) values (gen_random_uuid(), gen_random_uuid())', 'permission denied', 'interest cannot be written directly');
  perform t.as_anon();
  perform t.err('select * from public.discover()', 'permission denied', 'visitors who are not signed in cannot discover');
  perform t.err(format('select public.express_interest(%L)', B), 'permission denied', 'nor express interest');
  perform t.as_user(C);
  perform t.ok((select count(*) from public.discover()) = 0, 'hidden C sees nobody');
  perform t.err(format('select public.express_interest(%L)', A), 'Visible in Explore', 'hidden C cannot ask to be introduced');
  perform t.as_user(W);
  perform t.ok((select count(*) from public.discover()) = 0, 'a wali account has no Explore');

  -- ───────── interest is secret until mutual ─────────
  perform t.as_user(A);
  perform t.err(format('select public.express_interest(%L)', C), 'not available', 'A cannot express interest in hidden C');
  perform t.err(format('select public.express_interest(%L)', D), 'not available', 'nor in same-gender D');
  perform t.err(format('select public.express_interest(%L)', W), 'not available', 'nor in a wali');
  perform t.err(format('select public.express_interest(%L)', A), 'not available', 'nor in herself');
  perform t.err('select public.express_interest(gen_random_uuid())', 'not available', 'nor in someone who does not exist (same message)');
  r := public.express_interest(B);
  perform t.ok((r->>'mutual')::boolean is false, 'A expresses interest in B: not mutual yet');
  r := public.express_interest(B);
  perform t.ok((r->>'mutual')::boolean is false, 'pressing again changes nothing');
  perform t.ok((select count(*) from public.my_paths()) = 0, 'A has no path yet');
  perform t.ok((select dd.interested from public.discover() dd where dd.id = B), 'A sees her own interest in B');
  perform t.as_user(B);
  perform t.ok((select count(*) from public.my_paths()) = 0, 'B has no path and learns nothing');
  perform t.ok(not exists (select 1 from public.discover() dd where dd.interested), 'B cannot tell that A is interested');
  perform t.ok((select count(*) from public.discover()) = 4, 'B sees A, D, E and X (the visible women)');
  r := public.express_interest(A);
  perform t.ok((r->>'mutual')::boolean is true and (r->>'path_id') is not null, 'B expresses interest: it is mutual and a path is made');
  pid := (r->>'path_id')::uuid;
  perform t.err(format('select public.express_interest(%L)', A), 'already have an introduction', 'no second path with the same person');
  perform t.ok((select count(*) from public.discover() dd where dd.id = A) = 0, 'B no longer sees A in Explore');
  perform t.as_user(A);
  perform t.ok((select count(*) from public.discover() dd where dd.id = B) = 0, 'A no longer sees B in Explore');
  select * into rec from public.my_paths();
  perform t.ok(rec.path_id = pid and rec.peer_handle = 'Steady Cedar' and rec.status = 'open' and not rec.closed_by_me, 'A finds the path and B''s chosen name');
  perform t.ok(public.withdraw_interest(B) is false, 'interest cannot be withdrawn once it is mutual');

  -- withdrawing before it is mutual
  r := public.express_interest(F);
  perform t.ok(public.withdraw_interest(F) is true, 'interest can be withdrawn before it is mutual');
  perform t.ok(public.withdraw_interest(F) is false, 'withdrawing twice does nothing');
  perform t.ok(not (select dd.interested from public.discover() dd where dd.id = F), 'a withdrawn interest is no longer shown as sent');
  perform t.as_user(F);
  r := public.express_interest(A);
  perform t.ok((r->>'mutual')::boolean is false, 'a withdrawn interest does not count for the other side');
  perform t.as_user(A);
  r := public.express_interest(F);
  perform t.ok((r->>'mutual')::boolean is true, 'pressing it again after F''s interest: they meet, and it did not count twice');
  perform t.as_admin();
  delete from public.paths where least(a_id, b_id) = least(A, F) and greatest(a_id, b_id) = greatest(A, F);
  delete from public.interests where (from_id = A and to_id = F) or (from_id = F and to_id = A);
  perform t.as_user(A);

  -- ───────── the seven lights ─────────
  perform t.as_user(A);
  perform t.err(format('select public.seal_light(%L, ''ghar'', ''out of order'')', pid), 'in order', 'lights must be written in order');
  perform t.err(format('select public.seal_light(%L, ''nonsense'', ''x'')', pid), 'seven lights', 'only the seven lights exist');
  perform t.err(format('select public.seal_light(%L, ''niyyah'', %L)', pid, '   '), 'between 1 and 1200', 'an empty answer is refused');
  perform t.err(format('select public.seal_light(%L, ''niyyah'', %L)', pid, repeat('x', 1201)), 'between 1 and 1200', 'a very long answer is refused');
  perform t.ok(public.seal_light(pid, 'niyyah', '  A: I want a calm home.  '), 'A seals the first light');
  perform t.err(format('select public.seal_light(%L, ''niyyah'', ''again'')', pid), 'already sealed', 'a sealed light cannot be rewritten');
  perform t.err(format('update public.light_answers set body = ''changed'' where path_id = %L', pid), 'permission denied', 'nor edited directly');
  perform t.err(format('delete from public.light_answers where path_id = %L', pid), 'permission denied', 'nor deleted directly');
  select * into rec from public.path_lights(pid) where light = 'niyyah';
  perform t.ok(rec.mine = 'A: I want a calm home.' and not rec.theirs_sealed and rec.theirs is null, 'A sees her own answer (trimmed) and that B has not written yet');
  perform t.as_user(B);
  select * into rec from public.path_lights(pid) where light = 'niyyah';
  perform t.ok(rec.mine is null and rec.theirs_sealed and rec.theirs is null, 'B can tell A has sealed, but is NOT given A''s words before sealing his own');
  perform t.ok((public.path_state(pid)->>'revealed')::int = 0, 'nothing is revealed yet');
  perform t.ok(public.seal_light(pid, 'niyyah', 'B: I want to be a good husband.'), 'B seals the first light');
  select * into rec from public.path_lights(pid) where light = 'niyyah';
  perform t.ok(rec.mine = 'B: I want to be a good husband.' and rec.theirs = 'A: I want a calm home.', 'now B sees A''s answer');
  perform t.as_user(A);
  select * into rec from public.path_lights(pid) where light = 'niyyah';
  perform t.ok(rec.theirs = 'B: I want to be a good husband.', 'and A sees B''s: both were sealed first');
  perform t.ok((select count(*) from public.path_lights(pid)) = 7, 'seven rows, always');
  perform t.err(format('select public.choose_further(%L, true)', pid), 'seven lights', 'cannot take it further before all seven are lit');
  -- third parties
  perform t.as_user(Z);
  perform t.err(format('select * from public.path_lights(%L)', pid), 'not yours', 'a stranger cannot read a path');
  perform t.err(format('select public.path_state(%L)', pid), 'not yours', 'nor its state');
  perform t.err(format('select public.seal_light(%L, ''aaina'', ''x'')', pid), 'not yours', 'nor write into it');
  perform t.err(format('select public.choose_further(%L, true)', pid), 'not yours', 'nor choose for it');
  perform t.err(format('select public.end_path(%L)', pid), 'not yours', 'nor end it');
  perform t.err(format('select public.proceed_without_wali(%L)', pid), 'not yours', 'nor waive a wali on it');
  -- the rest of the lights, B first this time
  perform t.as_user(B);
  for i in 2..7 loop perform public.seal_light(pid, lights[i], 'B ' || lights[i]); end loop;
  perform t.as_user(A);
  s := public.path_state(pid);
  perform t.ok((s->>'sealed_mine')::int = 1 and (s->>'sealed_theirs')::int = 7 and (s->>'revealed')::int = 1, 'A: B has sealed all seven, one is shown, six wait for A');
  select count(*) into n from public.path_lights(pid) l where l.theirs is not null;
  perform t.ok(n = 1, 'only the one light A has also sealed shows B''s words');
  for i in 2..6 loop perform public.seal_light(pid, lights[i], 'A ' || lights[i]); end loop;
  perform t.ok((public.path_state(pid)->>'revealed')::int = 6, 'six revealed');
  perform t.err(format('select public.choose_further(%L, true)', pid), 'seven lights', 'six are not seven');
  perform public.seal_light(pid, 'ufuq', 'A ufuq');
  s := public.path_state(pid);
  perform t.ok((s->>'revealed')::int = 7 and s->>'my_further' is null and s->>'peer_further' is null and s->>'peer_wali' is null, 'all seven revealed; no answers yet');

  -- ───────── take it further ─────────
  r := public.choose_further(pid, true);
  perform t.ok((r->>'my_further')::boolean is true and r->>'peer_further' is null and r->>'status' = 'open', 'A says yes: B''s answer is unknown to her');
  perform t.err(format('select public.choose_further(%L, false)', pid), 'already answered', 'an answer is given once');
  perform t.as_user(B);
  s := public.path_state(pid);
  perform t.ok(s->>'my_further' is null and s->>'peer_further' is null, 'B cannot tell that A said yes');
  r := public.choose_further(pid, true);
  perform t.ok((r->>'my_further')::boolean is true and (r->>'peer_further')::boolean is true, 'B says yes: now both know');
  perform t.as_user(A);
  perform t.ok((public.path_state(pid)->>'peer_further')::boolean is true, 'and A sees it too');

  -- ───────── a wali, or none ─────────
  perform t.err(format('select public.proceed_without_wali(%L)', pid), 'reason and your word', 'cannot proceed without a wali before declaring');
  perform t.err('select public.declare_no_wali(''none'', ''short'')', 'sentence or two', 'a reason must be written');
  perform t.err('select public.declare_no_wali(''whatever'', ''a long enough reason'')', 'situations listed', 'the situation must be one listed');
  perform public.declare_no_wali('unsafe', 'Involving my family would not be safe for me.');
  perform t.ok(public.proceed_without_wali(pid), 'A declares and proceeds without a wali');
  perform t.ok((select reason from public.no_wali_declarations) like 'Involving my family%', 'A can read her own reason');
  perform t.as_user(B);
  perform t.ok((select count(*) from public.no_wali_declarations) = 0, 'B cannot read A''s reason');
  perform t.ok(public.path_state(pid)->>'peer_wali' = 'none', 'B is told only THAT A has no wali');
  perform t.ok(public.path_state(pid)::text not like '%safe%' and public.path_state(pid)::text not like '%unsafe%', 'never why');
  -- B uses a wali
  perform t.err(format('select public.accept_wali_invite(%L)', 'NOPE'), 'Only a wali', 'a seeker cannot accept an invitation');
  insert into public.wali_links (seeker_id, code, relation) values (B, 'BCODE23456', 'Father') returning * into link;
  perform t.as_user(W);
  perform public.accept_wali_invite('bcode23456');
  perform t.as_user(B);
  insert into public.wali_requests (link_id, seeker_id, wali_id, about, ref) values (link.id, B, W, 'Quiet River', pid::text) returning * into req;
  perform t.as_user(A);
  perform t.ok(public.path_state(pid)->>'peer_wali' is null, 'while B''s wali has not answered, A sees nothing yet');
  perform t.as_user(W);
  perform public.answer_wali_request(req.id, 'approved');
  perform t.as_user(A);
  perform t.ok(public.path_state(pid)->>'peer_wali' = 'approved', 'B''s wali approved: A sees "approved"');
  perform t.as_user(W);
  perform public.answer_wali_request(req.id, 'declined');
  perform t.as_user(A);
  perform t.ok(public.path_state(pid)->>'peer_wali' = 'declined', 'a withdrawal shows as "declined"');
  perform public.withdraw_no_wali();
  perform t.ok((select count(*) from public.no_wali_declarations) = 0, 'A takes her declaration back');
  perform t.ok((public.path_state(pid)->>'my_waiver')::boolean is false, 'and her waiver on the path goes with it');

  -- ───────── a no closes the path for both ─────────
  perform t.as_user(E);
  r := public.express_interest(F);
  perform t.as_user(F);
  perform t.ok(not exists (select 1 from public.my_paths()), 'F: E''s interest is invisible to him');
  r := public.express_interest(E);
  pid2 := (r->>'path_id')::uuid;
  perform t.ok(pid2 is not null, 'E and F meet');
  perform t.as_user(E);
  for i in 1..7 loop perform public.seal_light(pid2, lights[i], 'E ' || lights[i]); end loop;
  perform t.as_user(F);
  for i in 1..7 loop perform public.seal_light(pid2, lights[i], 'F ' || lights[i]); end loop;
  r := public.choose_further(pid2, false);
  perform t.ok(r->>'status' = 'closed' and (r->>'closed_by_me')::boolean, 'F says no: the path closes');
  perform t.as_user(E);
  s := public.path_state(pid2);
  perform t.ok(s->>'status' = 'closed' and (s->>'closed_by_me')::boolean is false and s->>'peer_further' is null, 'E sees it has come to rest, with no reason');
  perform t.err(format('select public.choose_further(%L, true)', pid2), 'come to rest', 'nothing more can be done on a closed path');
  perform t.err(format('select public.seal_light(%L, ''niyyah'', ''x'')', pid2), 'come to rest', 'nor written');
  perform t.ok(not exists (select 1 from public.discover() dd where dd.id = F), 'and they never appear to each other again');
  perform t.ok(public.end_path(pid2) is false, 'ending a closed path does nothing');

  -- ───────── stepping back ─────────
  perform t.as_admin();
  update public.profiles set visible = true where id = Z;
  perform t.as_user(X);
  r := public.express_interest(Z);
  perform t.as_user(Z);
  r := public.express_interest(X);
  pid2 := (r->>'path_id')::uuid;
  perform t.ok(pid2 is not null, 'X and Z meet');
  perform t.ok(public.end_path(pid2) is true, 'Z steps back');
  perform t.as_user(X);
  s := public.path_state(pid2);
  perform t.ok(s->>'status' = 'closed' and (s->>'closed_by_me')::boolean is false, 'X sees it has come to rest, not who or why');
  perform t.ok(not exists (select 1 from public.discover() dd where dd.id = Z), 'they never appear to each other again');

  -- ───────── five a day, and no way round it ─────────
  perform t.as_admin();
  for k in 1..6 loop
    m := gen_random_uuid(); extra := extra || m;
    insert into auth.users (id, email) values (m, m::text);
    insert into public.profiles (id, role, handle, gender, visible) values (m, 'seeker', 'Extra ' || k, 'man', true);
  end loop;
  perform t.as_user(X);   -- X already used one introduction (Z) today
  for k in 1..4 loop perform public.express_interest(extra[k]); end loop;
  perform t.err(format('select public.express_interest(%L)', extra[5]), 'enough introductions', 'the sixth introduction in a day is refused');
  perform t.ok(public.withdraw_interest(extra[1]) is true, 'withdrawing one...');
  perform t.err(format('select public.express_interest(%L)', extra[5]), 'enough introductions', '...does not free a place for another');
  r := public.express_interest(extra[1]);
  perform t.ok((r->>'mutual')::boolean is false, 'but pressing the withdrawn one again is allowed: it is the same introduction');

  -- ───────── names and cards ─────────
  perform t.as_user(X);
  perform t.err('update public.profiles set handle = ''<img src=x onerror=alert(1)>'' where id = ' || quote_literal(X), 'profiles_handle_plain', 'a name with markup is refused');
  perform t.err('update public.profiles set handle = ''Bad & Name'' where id = ' || quote_literal(X), 'profiles_handle_plain', 'so is an ampersand');
  perform t.err('update public.profiles set handle = E''Line\nBreak'' where id = ' || quote_literal(X), 'profiles_handle_plain', 'and a line break');
  update public.profiles set handle = 'Wide Sky 2' where id = X;
  get diagnostics rows = row_count;
  perform t.ok(rows = 1, 'an ordinary name is fine');
  perform t.err('update public.profiles set card = to_jsonb(repeat(''x'', 31000)) where id = ' || quote_literal(X), 'profiles_card', 'a card that is not an object, or is huge, is refused');
  perform t.err('update public.profiles set card = jsonb_build_object(''about'', repeat(''x'', 31000)) where id = ' || quote_literal(X), 'profiles_card_size', 'a card over 30,000 characters is refused');
  perform t.ok((select count(*) from public.profiles) = 1, 'a person can read only their own profile row; others come only through Explore');
exception when others then
  raise;
end $$;
