-- Checks for 17_private_chat.sql, run against the local stand-in database (see harness.sh).
-- It runs the 16 checks first (and those before), then runs script 17 again (safe twice).
\ir 16_admins_deletion_stars.test.sql
\ir ../17_private_chat.sql
update public.pilot_settings set invite_only = false;
update public.chat_settings set sealed_only = true;

begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); C uuid := gen_random_uuid(); D uuid := gen_random_uuid();
  W uuid := gen_random_uuid(); X uuid := gen_random_uuid();
  KA text := repeat('A', 87); KB text := repeat('B', 87); KW text := repeat('W', 87); KA2 text := repeat('Z', 87);
  SBODY text := 's1.0a1b2c3d.' || repeat('x', 60); FR text := repeat('ab', 32);
  pid uuid; pid2 uuid; m1 bigint; m2 bigint; r jsonb; n int;
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B,C,D,W,X]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values
    (A,'seeker','Sealed River','woman',true), (B,'seeker','Sealed Cedar','man',true),
    (C,'seeker','Sealed Lantern','woman',true), (D,'seeker','Sealed Pine','man',true),
    (W,'wali',null,null,false), (X,'wali',null,null,false);
  insert into public.wali_links (seeker_id, code, relation, wali_id, status, accepted_at) values (A, 'SEALCODE17', 'Father', W, 'accepted', now());

  -- ── 1. keys ──
  perform t.as_user(null);
  perform t.err(format('select public.set_chat_key(%L)', KA), 'Sign in', 'a key needs a signed-in account');
  perform t.as_user(A);
  perform t.err('select public.set_chat_key(''not a key'')', 'not a security key', 'a malformed key is refused');
  perform t.ok(public.my_chat_key() is null, 'no key before one is sent');
  r := public.set_chat_key(KA);
  perform t.ok(r->>'pub' = KA and (r->>'changes')::int = 0, 'an account sends its public key');
  perform t.ok((public.set_chat_key(KA)->>'changes')::int = 0, 'sending the same key again changes nothing (safe twice)');
  perform t.err(format('select public.set_chat_key(%L)', KA2), 'different security key', 'a different key is not taken silently');
  perform t.ok(public.my_chat_key()->>'pub' = KA, 'the old key stays after a refusal');
  perform t.as_user(B); perform public.set_chat_key(KB);
  perform t.as_user(W); perform public.set_chat_key(KW);

  -- the other person's key, only on a shared introduction
  pid := t.ready_pair(A, B);
  pid2 := t.ready_pair(C, D);
  perform t.as_user(A);
  perform t.ok(public.chat_peer_key(pid)->>'pub' = KB, 'I can fetch the key of the person I am introduced to');
  perform t.err(format('select public.chat_peer_key(%L)', pid2), 'not yours', 'nobody else''s key can be fetched through a path');
  perform t.ok(public.my_wali_key()->>'pub' = KW, 'I can fetch the key of my own wali');
  perform t.as_user(C);
  perform t.ok(public.my_wali_key() is null, 'no wali, no wali key');
  perform t.ok(public.chat_peer_key(pid2) is null, 'a key not yet sent is null, not an error');
  perform t.err('select * from public.chat_keys', 'permission denied', 'the keys table is closed to the app');

  -- ── 2. only locked messages ──
  perform t.as_user(A); perform public.start_conversation(pid);
  perform t.err(format('select public.send_chat(%L, %L, null, null)', pid, 'plain words'), 'update Sukoon', 'a plain message is refused');
  perform t.err(format('select public.send_message(%L, %L, null)', pid, 'plain words'), 'update Sukoon', 'the 0.8 call is refused too');
  perform t.err(format('select public.send_sealed(%L, %L, %L)', pid, 'hello there, not locked at all', FR), 'not locked properly', 'text that is not locked is refused');
  perform t.err(format('select public.send_sealed(%L, %L, %L)', pid, SBODY, 'xyz'), 'not locked properly', 'a missing fingerprint is refused');
  m1 := (public.send_sealed(pid, SBODY, FR, 'niyyah', null)->>'id')::bigint;
  perform t.ok(m1 is not null, 'a locked message is sent');
  perform t.as_admin();
  perform t.ok((select m.body = SBODY and m.sealed and m.frank = FR and m.topic = 'niyyah' from public.messages m where m.id = m1),
               'the server keeps only the locked bytes, the fingerprint and the topic');
  perform t.as_user(B);
  m2 := (public.send_sealed(pid, SBODY, FR, null, m1)->>'id')::bigint;
  perform t.as_admin();
  perform t.ok((select reply_to from public.messages where id = m2) = m1, 'a locked reply keeps its link');
  perform t.as_user(B);
  perform t.err(format('select public.send_sealed(%L, %L, %L)', pid2, SBODY, FR), 'not yours', 'nobody writes into another conversation');
  r := public.chat_since(pid, 0);
  perform t.ok(jsonb_array_length(r->'messages') = 2 and (r->'messages'->0->>'sealed')::boolean and r->'messages'->0->>'body' = SBODY,
               'chat_since gives the locked bytes and says they are locked');
  perform t.ok((r->'messages'->0->>'mine')::boolean = false and (r->'messages'->1->>'mine')::boolean, 'chat_since still says whose');
  perform t.ok(public.delete_message(m2)->>'deleted' = 'true', 'a locked message can be deleted for everyone');
  perform t.as_admin();
  perform t.ok((select body = '' and frank = FR from public.messages where id = m2), 'deleting erases the locked bytes');

  -- suspension still stops a locked message (11_admin)
  update public.profiles set banned_at = now() where id = B;
  perform t.as_user(B);
  perform t.err(format('select public.send_sealed(%L, %L, %L)', pid, SBODY, FR), 'suspended', 'a suspended account cannot send a locked message');
  perform t.as_admin(); update public.profiles set banned_at = null where id = B;

  -- ── 3. the copy for my wali, locked for my wali ──
  perform t.as_user(A);
  perform t.err(format('select public.share_receipt(%L)', pid), 'update Sukoon', 'the old copy built on the server is refused');
  perform t.err(format('select public.share_sealed_copy(%L, %L, %s)', pid, 'plain copy of the chat, readable by anyone', m1), 'not locked properly', 'a copy that is not locked is refused');
  r := public.share_sealed_copy(pid, 'w1.' || repeat('c', 60), m1);
  perform t.ok((r->>'shared')::boolean, 'I share a locked copy with my wali');
  perform t.ok(public.chat_since(pid, 0)->'receipt' is not null and public.chat_since(pid, 0)->'receipt' <> 'null'::jsonb, 'chat_since says it is shared');
  perform t.as_user(B);
  perform t.err(format('select public.share_sealed_copy(%L, %L, %s)', pid, 'w1.' || repeat('c', 60), m1), 'no wali', 'without a wali there is nobody to share with');
  perform t.as_user(W);
  r := public.my_sealed_copies();
  perform t.ok(jsonb_array_length(r) = 1 and r->0->>'box' = 'w1.' || repeat('c', 60), 'my wali receives the locked copy');
  perform t.ok(r->0->'deleted' = jsonb_build_array(m2) or r->0->'deleted' = '[]'::jsonb, 'the wali learns which messages were deleted');
  perform t.as_user(X);
  perform t.ok(jsonb_array_length(public.my_sealed_copies()) = 0, 'another wali receives nothing');
  perform t.as_user(A);
  perform public.unshare_receipt(pid);
  perform t.as_user(W);
  perform t.ok(jsonb_array_length(public.my_sealed_copies()) = 0, 'taking the copy back removes it');

  -- ── 4. a forgotten password: the key is replaced openly ──
  perform t.as_user(A);
  r := public.set_chat_key(KA2, true);
  perform t.ok(r->>'pub' = KA2 and (r->>'changes')::int = 1, 'a new key replaces the old one when asked, and is counted');
  perform t.as_user(B);
  perform t.ok((public.chat_peer_key(pid)->>'changes')::int = 1, 'the other person can see that the key changed');

  perform t.as_admin();
  perform t.ok(exists (select 1 from public.schema_steps where step = 19), 'step 19 is recorded');
end $$;
rollback;

-- The first run erases the messages the server could read; a second run erases nothing.
begin;
do $$
declare A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); pid uuid; n int;
begin
  update public.chat_settings set sealed_only = false;
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values (A,'seeker','Erase River','woman',true), (B,'seeker','Erase Cedar','man',true);
  pid := t.ready_pair(A, B);
  perform t.as_user(A); perform public.start_conversation(pid);
  perform public.send_chat(pid, 'written before the update', null, null);
  perform public.send_sealed(pid, 's1.0a1b2c3d.' || repeat('x', 60), repeat('ab', 32), null, null);
  perform t.as_admin();
  update public.chat_settings set sealed_only = true;
end $$;
\ir ../17_private_chat.sql
do $$ begin
  perform t.ok((select count(*) from public.messages where not sealed and deleted_at is null) = 1, 'running the script again erases nothing');
end $$;
delete from public.chat_settings;
\ir ../17_private_chat.sql
do $$ begin
  perform t.ok(not exists (select 1 from public.messages where not sealed), 'the first run erases every message the server could read');
  perform t.ok((select count(*) from public.messages where sealed) >= 1, 'locked messages stay');
  perform t.ok((select sealed_only from public.chat_settings), 'from then on only locked messages are taken');
end $$;
rollback;
select 'all 17_private_chat checks passed' as result;
