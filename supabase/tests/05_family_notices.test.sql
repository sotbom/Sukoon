-- Checks for 05_family_notices.sql, run against the local stand-in database (see harness.sh).
--   psql -v ON_ERROR_STOP=1 -d sukoon_t -f this file
-- The helpers are the same as in 04_conversation.test.sql.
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

-- ───────── reply and delete for everyone (D-57) ─────────
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  pid uuid; pid2 uuid; m1 bigint; m2 bigint; m3 bigint; o jsonb; r jsonb;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,D]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Quiet River','woman',true), (B,'seeker','Steady Cedar','man',true),
    (C,'seeker','Soft Lantern','woman',true), (D,'seeker','Tall Pine','man',true);
  pid := t.ready_pair(A, B);
  pid2 := t.ready_pair(C, D);
  perform t.as_user(A); perform public.start_conversation(pid);
  perform t.as_user(C); perform public.start_conversation(pid2);

  perform t.as_user(A); m1 := (public.send_chat(pid, 'Assalamu alaikum', null, null)->>'id')::bigint;
  perform t.as_user(B); o := public.send_chat(pid, 'Wa alaikum assalam', 'niyyah', m1); m2 := (o->>'id')::bigint;
  perform t.ok((o->>'reply_to')::bigint = m1, 'a reply points to the message it answers');
  perform t.as_user(C); m3 := (public.send_chat(pid2, 'Another pair', null, null)->>'id')::bigint;

  perform t.as_user(B);
  perform t.err(format('select public.send_chat(%L, %L, null, %s)', pid, 'x', m3), 'cannot be replied to', 'a reply cannot point into another conversation');
  perform t.err(format('select public.send_chat(%L, %L, null, %s)', pid, '', m1), 'between 1 and 2000', 'the rules of send_message still hold');

  perform t.as_user(A);
  r := public.chat_since(pid, 0);
  perform t.ok(jsonb_array_length(r->'messages') = 2 and (r->'messages'->1->>'reply_to')::bigint = m1
               and (r->'messages'->0->>'mine')::boolean and not (r->'messages'->1->>'mine')::boolean, 'chat_since gives both messages with reply_to and mine');
  perform t.as_user(C);
  perform t.err(format('select public.chat_since(%L, 0)', pid), 'not yours', 'an outsider cannot read the chat');
  perform t.err(format('select public.delete_message(%s)', m1), 'only delete your own', 'an outsider cannot delete a message');

  perform t.as_user(B);
  perform t.err(format('select public.delete_message(%s)', m1), 'only delete your own', 'a person cannot delete the other''s message');
  perform t.as_user(A);
  perform public.delete_message(m1);
  perform public.delete_message(m1);   -- twice is harmless
  perform t.as_user(B);
  r := public.chat_since(pid, 0);
  perform t.ok(r->'messages'->0->>'body' = '' and (r->'messages'->0->>'deleted')::boolean, 'the other person sees it deleted, with no text');
  perform t.ok(r->'deleted' = jsonb_build_array(m1), 'the deleted ids reach the other phone, even for older messages');
  r := public.chat_since(pid, m2);
  perform t.ok(jsonb_array_length(r->'messages') = 0 and r->'deleted' = jsonb_build_array(m1), 'a later poll still carries the deleted ids');
  execute 'reset role';
  perform t.ok((select body = '' and topic is null from public.messages where id = m1), 'the text is erased on the server');
  perform t.ok((select reply_to = m1 from public.messages where id = m2), 'a reply keeps pointing to the deleted message');

  perform t.as_user(B);
  perform t.err(format('select public.send_chat(%L, %L, null, %s)', pid, 'x', m1), 'cannot be replied to', 'a deleted message cannot be replied to');
  perform public.end_conversation(pid);
  perform t.err(format('select public.delete_message(%s)', m2), 'not open', 'nothing can be deleted after the conversation ended');
  perform t.as_user(A);
  perform t.err('select * from public.messages', 'permission denied', 'messages still cannot be read directly');
end $$;
rollback;

-- ───────── "Take this forward to our families?" (D-58) ─────────
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); W uuid := gen_random_uuid(); X uuid := gen_random_uuid();
  pid uuid; f jsonb; l text; n int;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,W,X]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Quiet River','woman',true), (B,'seeker','Steady Cedar','man',true),
    (W,'wali','Abbu',null,false), (X,'wali','Other wali',null,false);
  pid := t.ready_pair(A, B);
  execute 'reset role';
  insert into public.wali_links (seeker_id, code, relation, wali_id, status, accepted_at) values (A, 'WALICODE07', 'Father', W, 'accepted', now());
  perform t.as_user(A); perform public.start_conversation(pid);

  perform t.as_user(A);
  perform t.err(format('select public.choose_family(%L, true)', pid), 'all seven', 'the question waits until I marked all seven lights');
  foreach l in array array['niyyah','aaina','guftagu','sulh','ghar','deen','ufuq'] loop perform public.mark_topic(pid, l, true); end loop;
  f := public.chat_since(pid, 0)->'family';
  perform t.ok((f->>'ready')::boolean and not (f->>'mine')::boolean and not (f->>'both')::boolean, 'after seven marks the question is ready for me');
  f := public.choose_family(pid, true);
  perform t.ok((f->>'mine')::boolean and not (f->>'both')::boolean, 'my yes is recorded, both not yet');

  perform t.as_user(B);
  f := public.chat_since(pid, 0)->'family';
  perform t.ok(not (f->>'mine')::boolean and not (f->>'both')::boolean and not (f->>'ready')::boolean, 'B is not told A''s answer');
  perform t.as_user(W);
  perform t.ok(not exists (select 1 from public.ward_news()), 'the wali is told nothing yet');

  perform t.as_user(A); f := public.choose_family(pid, false);
  perform t.ok(not (f->>'mine')::boolean, 'a yes can be taken back before both said yes');
  perform public.choose_family(pid, true);

  perform t.as_user(B);
  foreach l in array array['niyyah','aaina','guftagu','sulh','ghar','deen','ufuq'] loop perform public.mark_topic(pid, l, true); end loop;
  f := public.choose_family(pid, true);
  perform t.ok((f->>'both')::boolean and (f->>'at') is not null, 'both said yes: it is recorded for both');
  perform t.as_user(A);
  perform t.ok((public.chat_since(pid, 0)->'family'->>'both')::boolean, 'A sees that both said yes');
  f := public.choose_family(pid, false);
  perform t.ok((f->>'both')::boolean, 'after both said yes it cannot be taken back');

  perform t.as_user(W);
  select count(*) into n from public.ward_news() w where w.kind = 'families';
  perform t.ok(n = 1, 'A''s wali is told both wish to take it to the families');
  perform t.ok((select to_jsonb(nw) from (select * from public.ward_news()) nw) ?& array['link_id','kind','at']
               and not ((select to_jsonb(nw) from (select * from public.ward_news()) nw) ? 'handle'), 'the wali gets no name and no message');
  perform t.as_user(X);
  perform t.ok(not exists (select 1 from public.ward_news()), 'another wali is told nothing');
  perform t.err('select * from public.family_choices', 'permission denied', 'answers cannot be read directly');

  perform t.as_user(B); perform public.end_conversation(pid);
  perform t.err(format('select public.choose_family(%L, true)', pid), 'not open', 'no answer after the conversation ended');
end $$;
rollback;

-- ───────── a copy of the conversation for my own wali (D-59) ─────────
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); W uuid := gen_random_uuid(); V uuid := gen_random_uuid();
  pid uuid; m1 bigint; m2 bigint; m3 bigint; r record; n int;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,W,V]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Quiet River','woman',true), (B,'seeker','Steady Cedar','man',true),
    (W,'wali','Abbu',null,false), (V,'wali','Other',null,false);
  pid := t.ready_pair(A, B);
  execute 'reset role';
  insert into public.wali_links (seeker_id, code, relation, wali_id, status, accepted_at) values (A, 'WALICODE08', 'Father', W, 'accepted', now());
  insert into public.wali_links (seeker_id, code, relation) values (B, 'WALICODE09', 'Father');   -- B's wali never accepted
  perform t.as_user(A); perform public.start_conversation(pid);
  perform t.err(format('select public.share_receipt(%L)', pid), 'no messages', 'nothing to share before a message');
  m1 := (public.send_chat(pid, 'Hello from A', null, null)->>'id')::bigint;
  perform t.as_user(B); m2 := (public.send_chat(pid, 'Hello from B', null, null)->>'id')::bigint;

  perform t.as_user(W);
  perform t.ok(not exists (select 1 from public.my_receipts()), 'the wali sees nothing until a copy is shared');
  perform t.as_user(B);
  perform t.err(format('select public.share_receipt(%L)', pid), 'no wali who has accepted', 'a person whose wali has not accepted cannot share');
  perform t.as_user(V);
  perform t.err(format('select public.share_receipt(%L)', pid), 'not yours', 'an outsider cannot share');

  perform t.as_user(A);
  perform t.ok((public.share_receipt(pid)->>'shared')::boolean, 'A shares a copy with her own wali');
  perform t.ok((public.chat_since(pid, 0)->'receipt') is not null, 'A sees that she shared it');
  perform t.as_user(B);
  perform t.ok((public.chat_since(pid, 0)->'receipt') = 'null'::jsonb, 'B''s own state shows no copy of his');
  m3 := (public.send_chat(pid, 'Written after the copy', null, null)->>'id')::bigint;

  perform t.as_user(W);
  select * into r from public.my_receipts();
  perform t.ok(jsonb_array_length(r.lines) = 2, 'the wali reads the messages up to the moment of sharing');
  perform t.ok((r.lines->0->>'mine')::boolean and not (r.lines->1->>'mine')::boolean, 'the wali can tell which lines her person wrote');
  perform t.ok(not (r.lines::text ilike '%Quiet River%' or r.lines::text ilike '%Steady Cedar%'), 'no names in the copy');
  perform t.as_user(V);
  perform t.ok(not exists (select 1 from public.my_receipts()), 'another wali sees nothing');

  perform t.as_user(A); perform public.delete_message(m1);
  perform t.as_user(W);
  select * into r from public.my_receipts();
  perform t.ok(jsonb_array_length(r.lines) = 1 and r.lines->0->>'body' = 'Hello from B', 'a message deleted for everyone leaves the copy too');
  perform t.err('select * from public.chat_receipts', 'permission denied', 'copies cannot be read directly');

  perform t.as_user(A); perform public.unshare_receipt(pid);
  perform t.as_user(W);
  perform t.ok(not exists (select 1 from public.my_receipts()), 'A can take the copy back');
end $$;
rollback;

-- ───────── notices inside the app (D-60) ─────────
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  pid uuid; k text[];
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,D]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Quiet River','woman',true), (B,'seeker','Steady Cedar','man',true),
    (C,'seeker','Hidden Oak','man',true), (D,'seeker','Soft Lantern','woman',true);

  perform t.as_user(C); perform public.express_interest(A);
  perform t.as_user(A);
  select array_agg(n.kind) into k from public.my_notices() n;
  perform t.ok(k = array['interest'], 'A is told someone is interested');
  perform t.ok((select n.peer is null and n.handle is null from public.my_notices() n where n.kind = 'interest'), 'but never who');
  perform t.as_user(C);
  perform t.ok(not exists (select 1 from public.my_notices()), 'the one who is interested is told nothing');
  perform public.withdraw_interest(A);
  perform t.as_user(A);
  perform t.ok(not exists (select 1 from public.my_notices() n where n.kind = 'interest'), 'a withdrawn interest is no longer a notice');

  pid := t.ready_pair(A, B);   -- mutual, seven lights, both said "take it further", both go on without a wali
  perform t.as_user(A);
  select array_agg(n.kind order by n.kind) into k from public.my_notices() n;
  perform t.ok(k @> array['mutual','further'] and not k @> array['interest'], 'mutual and "take it further" become notices; a mutual interest is not "someone"');
  perform t.ok((select n.handle = 'Steady Cedar' from public.my_notices() n where n.kind = 'mutual'), 'once mutual, the chosen name is given');
  perform public.start_conversation(pid);
  perform t.as_user(B); perform public.send_chat(pid, 'Salaam', null, null);
  perform t.as_user(A);
  perform t.ok(exists (select 1 from public.my_notices() n where n.kind = 'message' and n.handle = 'Steady Cedar'), 'a message from B is a notice for A');
  perform t.as_user(B);
  perform t.ok(not exists (select 1 from public.my_notices() n where n.kind = 'message'), 'my own message is not a notice for me');
  perform t.as_user(D);
  perform t.ok(not exists (select 1 from public.my_notices()), 'an outsider is told nothing');
end $$;
rollback;
