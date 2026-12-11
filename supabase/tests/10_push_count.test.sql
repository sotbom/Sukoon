-- Checks for 10_push_count.sql, run against the local stand-in database (see harness.sh).
-- It runs the 07 checks first (and those before), for the shared helpers.
\ir 07_push.test.sql
begin;
do $$
declare
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid();
  tB text := 'tokenB2_' || repeat('b', 40); cl jsonb; i int; ids bigint[];
begin
  insert into auth.users (id, email) select g.u, g.u::text from unnest(array[A,B]) as g(u);
  insert into public.profiles (id, role, handle, gender, visible) values (A,'seeker','Calm Lake','woman',false), (B,'seeker','Tall Pine','man',false);
  perform t.as_user(B); perform public.save_push_token(tB);
  execute 'reset role';

  -- three messages in a row: three notifications, counted
  for i in 1..3 loop perform public._push(B, 'message'); end loop;
  perform t.ok((select count(*) from public.push_outbox where user_id = B and kind = 'message') = 3, 'every message sends a notification (no 2-minute wait)');
  select array_agg(id order by id) into ids from public.push_outbox where user_id = B and kind = 'message';
  perform t.ok(public.push_claim(ids[1])->'text'->>'body' = 'Someone messaged you', 'the first has no count');
  cl := public.push_claim(ids[2]);
  perform t.ok(cl->'text'->>'body' = 'Someone messaged you (2)' and (cl->>'count')::int = 2, 'the second says (2)');
  perform t.ok(public.push_claim(ids[3])->'text'->>'body' = 'Someone messaged you (3)', 'the third says (3)');
  perform t.ok(not (cl::text ilike '%Calm Lake%' or cl::text ilike '%Tall Pine%'), 'still no name');

  -- opening the app starts the count again
  perform t.as_user(A);
  perform t.err('select * from public.push_seen', 'permission denied', 'the table cannot be read directly');
  perform t.as_user(B); perform public.push_seen();
  execute 'reset role';
  -- (one transaction has one clock: move the earlier messages and the opening back in time)
  update public.push_outbox set created_at = now() - interval '1 minute' where user_id = B;
  update public.push_seen set seen_at = now() - interval '30 seconds' where user_id = B;
  perform public._push(B, 'message');
  select max(id) into i from public.push_outbox where user_id = B and kind = 'message';
  perform t.ok(public.push_claim(i)->'text'->>'body' = 'Someone messaged you', 'after opening the app the count starts from one');

  perform set_config('request.jwt.claim.sub', '', true);
  perform t.err('select public.push_seen()', 'Sign in first', 'push_seen needs a sign-in');
end $$;
rollback;
select 'all 10_push_count checks passed' as result;
