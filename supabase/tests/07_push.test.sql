-- Checks for 07_push.sql, run against the local stand-in database (see harness.sh).
-- It runs the 06 checks first (which run the 05 checks), for the shared helpers.
\ir 06_photos.test.sql
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); W uuid := gen_random_uuid();
  tA text := 'tokenA_' || repeat('a', 40); tB text := 'tokenB_' || repeat('b', 40); tW text := 'tokenW_' || repeat('w', 40);
  pid uuid; n int; cl jsonb; l text; link public.wali_links; req public.wali_requests;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,W]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Quiet River','woman',true), (B,'seeker','Steady Cedar','man',true),
    (C,'seeker','Hidden Oak','man',true), (W,'wali','Abbu',null,false);

  perform t.as_user(A);
  perform t.err('select * from public.push_tokens', 'permission denied', 'tokens cannot be read directly');
  perform t.err('select * from public.push_outbox', 'permission denied', 'the outbox cannot be read directly');
  perform t.err('select public.push_claim(1)', 'permission denied', 'a person cannot send a notification');
  perform t.err($q$select public.save_push_token('<script>')$q$, 'not a notification token', 'a token must look like one');
  perform public.save_push_token(tA);
  perform t.as_user(B); perform public.save_push_token(tB);
  perform t.as_user(W); perform public.save_push_token(tW);

  -- interest: one notice, nameless; none for a person with no phone registered
  perform t.as_user(C); perform public.express_interest(A);
  perform t.as_user(A); perform public.express_interest(B);
  execute 'reset role';
  perform t.ok((select count(*) from public.push_outbox where user_id = A and kind = 'interest') = 1, 'A is told someone is interested');
  perform t.ok((select count(*) from public.push_outbox where user_id = C) = 0, 'nothing for C, who has no phone registered');
  perform t.ok((select count(*) from public.push_outbox where user_id = B and kind = 'interest') = 1, 'B is told someone is interested');

  -- making it mutual: "mutual" for both, no second "interest"
  perform t.as_user(B); perform public.express_interest(A);
  execute 'reset role';
  perform t.ok((select count(*) from public.push_outbox where user_id = A and kind = 'interest') = 1, 'no interest notice when it becomes mutual');
  perform t.ok((select count(*) from public.push_outbox where kind = 'mutual') = 2, 'both are told it is mutual');

  -- the claim: fixed words, the right phone, sent once
  select id into n from public.push_outbox where user_id = A and kind = 'interest';
  cl := public.push_claim(n);
  perform t.ok(cl->'text'->>'body' = 'Someone is interested in you' and cl->'tokens' = jsonb_build_array(tA), 'the claim gives fixed words and A''s phone');
  perform t.ok(public.push_claim(n) is null, 'a row is sent only once');
  perform t.ok(not (cl::text ilike '%Hidden Oak%' or cl::text ilike '%Quiet River%'), 'no name in a notification');

  -- a message: "Someone messaged you"
  delete from public.push_outbox;
  pid := (select id from public.paths where least(a_id, b_id) = least(A, B) and greatest(a_id, b_id) = greatest(A, B));
  foreach l in array array['niyyah','aaina','guftagu','sulh','ghar','deen','ufuq'] loop
    perform t.as_user(A); perform public.seal_light(pid, l, 'a on ' || l);
    perform t.as_user(B); perform public.seal_light(pid, l, 'b on ' || l);
  end loop;
  perform t.as_user(A); perform public.choose_further(pid, true);
  perform t.as_user(B); perform public.choose_further(pid, true);
  execute 'reset role';
  perform t.ok((select count(*) from public.push_outbox where kind = 'further') = 2, 'both said "take it further": both are told');

  -- wali: a request reaches the wali; an approval reaches the person
  insert into public.wali_links (seeker_id, code, relation, wali_id, status, accepted_at) values (A, 'WALICODE10', 'Father', W, 'accepted', now()) returning * into link;
  perform t.as_user(A);
  insert into public.wali_requests (link_id, seeker_id, wali_id, about, ref) values (link.id, A, W, 'x', pid::text) returning * into req;
  perform t.as_user(W); perform public.answer_wali_request(req.id, 'approved');
  execute 'reset role';
  perform t.ok((select count(*) from public.push_outbox where user_id = W and kind = 'wali_request') = 1, 'the wali is told of a new request');
  perform t.ok((select count(*) from public.push_outbox where user_id = A and kind = 'wali_approved') = 1, 'A is told her wali answered');

  perform t.as_user(B);
  perform public.declare_no_wali('none', 'My father has passed away and I have no male relative.');
  perform public.proceed_without_wali(pid);
  perform t.as_user(A); perform public.start_conversation(pid);
  perform public.send_chat(pid, 'one', null, null);
  perform public.send_chat(pid, 'two', null, null);
  execute 'reset role';
  -- step 12 (10_push_count.sql) removed the 2-minute wait: each message has its own notice, with a count
  perform t.ok((select count(*) from public.push_outbox where user_id = B and kind = 'message') = 2, 'two quick messages: two notices (step 12)');
  select min(id) into n from public.push_outbox where user_id = B and kind = 'message';
  perform t.ok(public.push_claim(n)->'text'->>'body' = 'Someone messaged you', 'a message shows only "Someone messaged you"');
  perform t.ok((select count(*) from public.push_outbox where user_id = A and kind = 'message') = 0, 'no notice for my own message');

  -- families: both people and the wali
  update public.conversations set families_at = now() where path_id = pid;
  perform t.ok((select count(*) from public.push_outbox where kind = 'families') = 2, 'both are told about the families step');
  perform t.ok((select count(*) from public.push_outbox where user_id = W and kind = 'wali_news') = 1, 'the wali is told there is news');

  -- tokens: forget, a phone moving to another account, and a gone phone
  perform t.as_user(A); perform public.forget_push_token(tA);
  perform t.as_user(B); perform public.save_push_token(tA);
  execute 'reset role';
  perform t.ok((select user_id from public.push_tokens where token = tA) = B, 'a phone now used by B belongs to B');
  perform public.push_drop_token(tA);
  perform t.ok(not exists (select 1 from public.push_tokens where token = tA), 'a gone phone is removed');
end $$;
rollback;
