-- Checks for 04_conversation.sql, run against the local stand-in database (see harness.sh).
-- Every check prints PASS or stops the run with the reason. Run it on a database freshly built by harness.sh:
--   psql -v ON_ERROR_STOP=1 -d sukoon_t -f this file
create schema if not exists t;
grant usage on schema t to public;
create or replace function t.as_user(u uuid) returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true); execute 'set local role authenticated'; end $$;
create or replace function t.as_admin() returns void language plpgsql as $$
begin execute 'reset role'; end $$;
create or replace function t.ok(c boolean, msg text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAIL: %', msg; end if; raise notice 'PASS  %', msg; end $$;
create or replace function t.err(stmt text, pat text, msg text) returns void language plpgsql as $$
declare m text; begin
  begin execute stmt; exception when others then m := sqlerrm; end;
  if m is null then raise exception 'FAIL: % (it succeeded)', msg; end if;
  if m not ilike '%' || pat || '%' then raise exception 'FAIL: % (wrong error: %)', msg, m; end if;
  raise notice 'PASS  %', msg;
end $$;
-- Two visible seekers meet and write all seven lights. Returns the path. Nobody has said "take it further" yet.
create or replace function t.lit_pair(x uuid, y uuid) returns uuid language plpgsql as $$
declare pid uuid; l text;
begin
  perform t.as_user(x); perform public.express_interest(y);
  perform t.as_user(y); pid := (public.express_interest(x)->>'path_id')::uuid;
  foreach l in array array['niyyah','aaina','guftagu','sulh','ghar','deen','ufuq'] loop
    perform t.as_user(x); perform public.seal_light(pid, l, 'x on ' || l);
    perform t.as_user(y); perform public.seal_light(pid, l, 'y on ' || l);
  end loop;
  return pid;
end $$;
-- Both say yes and both go on without a wali: the path is ready for a conversation.
create or replace function t.ready_pair(x uuid, y uuid) returns uuid language plpgsql as $$
declare pid uuid; u uuid;
begin
  pid := t.lit_pair(x, y);
  foreach u in array array[x, y] loop
    perform t.as_user(u); perform public.choose_further(pid, true);
  end loop;
  foreach u in array array[x, y] loop
    perform t.as_user(u);
    perform public.declare_no_wali('none', 'My father has passed away and I have no male relative.');
    perform public.proceed_without_wali(pid);
  end loop;
  return pid;
end $$;
grant execute on all functions in schema t to public;

do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); W uuid := gen_random_uuid();
  D uuid := gen_random_uuid(); F uuid := gen_random_uuid(); G uuid := gen_random_uuid(); H uuid := gen_random_uuid();
  I uuid := gen_random_uuid(); J uuid := gen_random_uuid(); E uuid := gen_random_uuid();
  pid uuid; pid2 uuid; pid3 uuid; pid4 uuid; pid5 uuid;
  s jsonb; r jsonb; n int; rows int;
  link public.wali_links; req public.wali_requests;
begin
  perform t.as_admin();
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,W,D,F,G,H,I,J,E]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Quiet River','woman',true), (B,'seeker','Steady Cedar','man',true), (C,'seeker','Hidden Oak','man',true),
    (W,'wali','Guardian','man',false), (D,'seeker','Soft Lantern','woman',true), (F,'seeker','Calm Harbour','man',true),
    (G,'seeker','Amber Dune','woman',true), (H,'seeker','Tall Pine','man',true), (I,'seeker','Wide Sky','woman',true),
    (J,'seeker','Still Lake','man',true), (E,'seeker','Bright Moon','woman',true);
  -- from step 16 (14_pilot.sql) appearing in Explore needs the promises: these people have accepted them
  if to_regclass('public.consents') is not null then
    execute 'insert into public.consents (user_id, version) select unnest($1), 1' using array[A,B,C,D,F,G,H,I,J,E];
  end if;

  -- ───────── nothing can be read or written directly ─────────
  perform t.as_user(A);
  perform t.err('select * from public.conversations', 'permission denied', 'conversations cannot be read directly');
  perform t.err('select * from public.messages', 'permission denied', 'messages cannot be read directly');
  perform t.err('select * from public.reports', 'permission denied', 'reports cannot be read directly');
  perform t.err('select * from public.blocks', 'permission denied', 'blocks cannot be read directly');
  perform t.err('select * from public.topic_marks', 'permission denied', 'topic marks cannot be read directly');
  perform t.err('select public.purge_ended_conversations()', 'permission denied', 'only the admin can purge old conversations');

  -- ───────── A (with a wali) and B (going on without one) ─────────
  pid := t.lit_pair(A, B);
  perform t.as_user(A); perform public.express_interest(C);   -- secret until C does the same
  perform t.as_user(C); pid2 := (public.express_interest(A)->>'path_id')::uuid;
  perform t.ok(pid2 is not null, 'A also has a second open path, with C');
  perform t.as_user(A);
  s := public.conversation_state(pid);
  perform t.ok(s->>'state' = 'waiting', 'all lights lit, nobody has said yes: waiting');
  perform t.err(format('select public.start_conversation(%L)', pid), 'Not yet', 'it cannot be opened yet');
  perform public.choose_further(pid, true);
  perform t.as_user(B); perform public.choose_further(pid, true);
  perform t.ok(public.conversation_state(pid)->>'state' = 'waiting', 'both said yes, but no wali condition is met: still waiting');

  -- A's wali approves
  perform t.as_user(A);
  insert into public.wali_links (seeker_id, code, relation) values (A, 'WALICODE01', 'father') returning * into link;
  perform t.as_user(W); perform public.accept_wali_invite('WALICODE01');
  perform t.as_user(A);
  insert into public.wali_requests (link_id, seeker_id, wali_id, about, ref) values (link.id, A, W, 'Steady Cedar', pid::text) returning * into req;
  perform t.as_user(W); perform public.answer_wali_request(req.id, 'approved');
  perform t.as_user(A);
  perform t.ok(public.conversation_state(pid)->>'state' = 'waiting', 'A''s wali approved, B has not settled his side: still waiting');
  perform t.as_user(B);
  perform public.declare_no_wali('none', 'My father has passed away and I have no male relative.');
  perform public.proceed_without_wali(pid);
  perform t.ok(public.conversation_state(pid)->>'state' = 'ready', 'both yes, A''s wali approved, B goes on without one: ready');

  -- outsiders
  perform t.as_user(C);
  perform t.err(format('select public.conversation_state(%L)', pid), 'not yours', 'an outsider cannot see the conversation state');
  perform t.err(format('select public.start_conversation(%L)', pid), 'not yours', 'nor open it');
  perform t.as_user(W);
  perform t.err(format('select * from public.messages_since(%L)', pid), 'not yours', 'A''s wali cannot read the messages');

  -- open it
  perform t.as_user(B);
  s := public.start_conversation(pid);
  perform t.ok(s->>'state' = 'open', 'B opens the conversation');
  perform t.as_user(A);
  perform t.ok(public.start_conversation(pid)->>'state' = 'open', 'A pressing open as well changes nothing');
  perform t.as_admin();
  perform t.ok((select count(*) from public.conversations where path_id = pid) = 1, 'there is one conversation');
  perform t.ok(not (select visible from public.profiles where id = A) and not (select visible from public.profiles where id = B),
    'exclusive mode: both A and B have left Explore');

  -- exclusive mode
  perform t.as_user(A);
  perform t.err(format('update public.profiles set visible = true where id = %L', A), 'Explore stays paused', 'A cannot appear in Explore again during the conversation');
  perform t.err(format('select public.seal_light(%L, ''niyyah'', ''hello'')', pid2), 'paused', 'A''s other path is paused');
  perform t.as_user(C);
  perform t.err(format('select public.seal_light(%L, ''niyyah'', ''hello'')', pid2), 'paused', 'and C cannot move on it either');
  perform t.ok(public.conversation_state(pid2)->>'state' = 'paused', 'C sees that path as paused, not why');
  perform t.ok(not exists (select 1 from public.discover() d where d.id in (A, B)), 'C no longer finds A or B in Explore');
  perform t.as_admin();
  perform t.err(format('insert into public.interests (from_id, to_id) values (%L, %L)', B, E), 'paused', 'a new interest from someone in a conversation is refused, even at the table');

  -- messages
  perform t.as_user(A);
  r := public.send_message(pid, '  Assalamu alaikum. Where would you like to begin?  ', 'niyyah');
  perform t.ok((r->>'id') is not null, 'A sends a message under the first topic');
  perform t.err(format('select public.send_message(%L, ''   '')', pid), 'between 1 and 2000', 'an empty message is refused');
  perform t.err(format('select public.send_message(%L, %L)', pid, repeat('x', 2001)), 'between 1 and 2000', 'so is one over 2000 characters');
  perform t.err(format('select public.send_message(%L, ''hi'', ''money'')', pid), 'seven topics', 'a topic must be one of the seven');
  perform t.as_user(B);
  perform t.ok((select count(*) from public.messages_since(pid)) = 1, 'B reads one message');
  perform t.ok((select m.body from public.messages_since(pid) m) = 'Assalamu alaikum. Where would you like to begin?', 'trimmed, as written');
  perform t.ok((select not m.mine from public.messages_since(pid) m), 'marked as not his');
  perform public.send_message(pid, 'Wa alaikum assalam. With niyyah, as the lights did.');
  perform t.ok((select count(*) from public.messages_since(pid, (r->>'id')::bigint)) = 1, 'reading "since" returns only the newer message');
  perform t.as_user(A);
  perform t.ok((select count(*) from public.messages_since(pid) m where m.mine) = 1, 'A sees her own message marked as hers');
  perform t.ok((public.conversation_state(pid)->>'last_id')::bigint = (select max(m.id) from public.messages_since(pid) m), 'the state carries the newest message id for polling');

  -- topics talked through
  perform public.mark_topic(pid, 'niyyah', true);
  perform t.as_user(B);
  perform t.ok(public.conversation_state(pid)->'peer_topics' ? 'niyyah', 'B sees that A marked niyyah as talked through');
  perform t.err(format('select public.mark_topic(%L, ''money'', true)', pid), 'seven topics', 'only the seven topics can be marked');

  -- a wali changes their mind: the conversation ends, the path closes
  perform t.as_user(W); perform public.answer_wali_request(req.id, 'declined');
  perform t.as_user(A);
  s := public.conversation_state(pid);
  perform t.ok(s->>'state' = 'ended', 'A''s wali declines later: the conversation has ended');
  perform t.ok(s->>'end_reason' is null and not (s->>'ended_by_me')::boolean, 'nobody is named as the one who ended it');
  perform t.err(format('select public.send_message(%L, ''still there?'')', pid), 'not open', 'no more messages');
  perform t.err(format('select public.start_conversation(%L)', pid), 'has ended', 'and it does not reopen');
  perform t.ok((select count(*) from public.messages_since(pid)) = 2, 'the two people can still read what was written, until it is purged');
  perform t.as_user(B);
  perform t.ok(public.conversation_state(pid)->>'state' = 'ended', 'B sees it has ended too');
  perform t.ok((select status from public.my_paths() p where p.path_id = pid) = 'closed', 'and the path has come to rest');
  -- exclusive mode is over
  perform t.as_user(A);
  perform t.ok(public.seal_light(pid2, 'niyyah', 'hello again'), 'A''s other path moves again');
  update public.profiles set visible = true where id = A;
  get diagnostics rows = row_count;
  perform t.ok(rows = 1, 'and A may appear in Explore again when she chooses');

  -- ───────── report and block ─────────
  pid3 := t.ready_pair(D, F);
  perform t.as_user(D); perform public.start_conversation(pid3);
  perform public.send_message(pid3, 'Assalamu alaikum.');
  perform t.as_user(F);
  perform t.err(format('select public.report_person(%L, ''rude'')', pid3), 'reasons listed', 'a report needs one of the listed reasons');
  perform t.ok(public.report_person(pid3, 'disrespect', 'He was rude about my family.'), 'F reports D');
  perform t.err('select * from public.reports', 'permission denied', 'F cannot read reports, not even his own');
  perform t.ok(public.conversation_state(pid3)->>'state' = 'open', 'a report alone does not end the conversation');
  perform t.ok(public.block_person(pid3), 'F blocks D');
  s := public.conversation_state(pid3);
  perform t.ok(s->>'state' = 'ended' and s->>'end_reason' = 'blocked', 'F sees he ended it with a block');
  perform t.as_user(D);
  s := public.conversation_state(pid3);
  perform t.ok(s->>'state' = 'ended' and s->>'end_reason' is null, 'D sees only that it has ended, never that she was blocked');
  perform t.err(format('select public.send_message(%L, ''hello?'')', pid3), 'not open', 'D can write no more');
  perform t.as_admin();
  perform t.ok((select count(*) from public.reports where reporter_id = F and reported_id = D and category = 'disrespect') = 1, 'the admin sees the report');
  perform t.ok((select count(*) from public.blocks where blocker_id = F and blocked_id = D) = 1, 'and the block');
  update public.profiles set visible = true where id in (D, F);
  perform t.as_user(D);
  perform t.ok(not exists (select 1 from public.discover() d where d.id = F), 'D and F never meet in Explore again');

  -- ───────── ending a conversation ─────────
  pid4 := t.ready_pair(G, H);
  perform t.as_user(G); perform public.start_conversation(pid4);
  perform public.send_message(pid4, 'Assalamu alaikum.');
  perform t.as_user(H);
  perform t.ok(public.end_conversation(pid4), 'H ends the conversation');
  s := public.conversation_state(pid4);
  perform t.ok((s->>'ended_by_me')::boolean and s->>'end_reason' = 'closed', 'H sees he ended it');
  perform t.as_user(G);
  perform t.ok(public.conversation_state(pid4)->>'state' = 'ended' and not (public.conversation_state(pid4)->>'ended_by_me')::boolean, 'G sees it has ended, not by her');

  -- stepping back on the path (from 03) ends the conversation too
  pid5 := t.ready_pair(I, J);
  perform t.as_user(I); perform public.start_conversation(pid5);
  perform t.ok(public.end_path(pid5), 'I steps back from the path');
  perform t.as_user(J);
  perform t.ok(public.conversation_state(pid5)->>'state' = 'ended', 'the conversation ended with it');

  -- ───────── retention ─────────
  perform t.as_admin();
  update public.conversations set ended_at = now() - interval '31 days' where path_id = pid4;
  n := public.purge_ended_conversations();
  perform t.ok(n = 1, 'purging removes the one message of the conversation that ended 31 days ago');
  perform t.ok((select count(*) from public.messages where path_id = pid3) = 1, 'a conversation that ended today keeps its messages');
  perform t.ok(public.purge_ended_conversations() = 0, 'purging again finds nothing');
exception when others then
  raise;
end $$;
