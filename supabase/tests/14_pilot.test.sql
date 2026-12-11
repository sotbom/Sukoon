-- Checks for 14_pilot.sql, run against the local stand-in database (see harness.sh).
-- It runs the 13 checks first (and those before), for the shared helpers, then runs script 14 again (safe twice).
\ir 13_names_and_steps.test.sql
\ir ../14_pilot.sql
begin;
do $$
declare
  ADM uuid := gen_random_uuid(); A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); W uuid := gen_random_uuid();
  code text; j jsonb;
begin
  update public.pilot_settings set invite_only = true;   -- the harness turns it off for the older walks
  insert into auth.users (id, email) values (ADM, 'sk-padm-0001@id.test'), (A, 'sk-pila-0002@id.test'), (B, 'sk-pilb-0003@id.test'), (W, 'sk-pilw-0004@id.test');
  insert into public.profiles (id, role, handle, gender) values (ADM,'seeker','Pilot Admin','woman'), (A,'seeker','Pilot Anna','woman'), (B,'seeker','Pilot Bilal','man'), (W,'wali',null,null);
  perform public.make_admin('SK-PADM-0001');

  -- a new seeker: not admitted, no promises
  perform t.as_user(A);
  j := public.pilot_status();
  perform t.ok((j->>'invite_only')::boolean and not (j->>'member')::boolean and j->>'terms' is null and (j->>'terms_now')::int = 1, 'a new seeker is told: invite only, not admitted, promises not accepted');
  perform t.err('update public.profiles set visible = true where id = auth.uid()', 'accept the promises', 'no Explore before the promises');
  perform t.err('select public.accept_terms(0)', 'changed', 'an old version of the promises is refused');
  perform t.ok(public.accept_terms(1), 'the promises are accepted');
  perform t.err('update public.profiles set visible = true where id = auth.uid()', 'invitation code', 'no Explore without an invitation in a closed pilot');
  perform t.err('select public.redeem_invite(''NOPE2345'')', 'does not work', 'an unknown code is refused');
  perform t.err('select * from public.invites', 'permission denied', 'codes cannot be read from the app');
  perform t.err('select public.admin_create_invite(1, null)', 'Only an admin', 'a seeker cannot make codes');

  -- the admin makes a code for one person
  perform t.as_user(ADM);
  perform t.ok((public.pilot_status()->>'member')::boolean, 'an admin is always admitted');
  code := public.admin_create_invite(1, 'For Anna');
  perform t.ok(code ~ '^[A-HJ-NP-Z2-9]{8}$', 'a code is 8 letters and digits that are hard to confuse: ' || code);
  perform t.err('select public.admin_create_invite(0)', '1 to 500', 'a code admits at least one person');

  perform t.as_user(A);
  perform t.ok(public.redeem_invite(lower(substr(code,1,4)) || '-' || substr(code,5)), 'the code works in small letters and with a dash');
  perform t.ok(public.redeem_invite('anything'), 'once admitted, entering a code again is harmless');
  update public.profiles set visible = true where id = A;
  perform t.ok((select visible from public.profiles where id = A), 'admitted and promised: she appears in Explore');

  perform t.as_user(B);
  perform public.accept_terms(1);
  perform t.err(format('select public.redeem_invite(%L)', code), 'does not work', 'a used-up code admits nobody else');
  perform t.as_user(W);
  perform t.err(format('select public.redeem_invite(%L)', code), 'Only a person looking', 'a wali needs no code');

  -- revoking, and the list
  perform t.as_user(ADM);
  code := public.admin_create_invite(5, 'Family group');
  perform t.ok(public.admin_revoke_invite(code), 'the admin revokes a code');
  perform t.as_user(B);
  perform t.err(format('select public.redeem_invite(%L)', code), 'does not work', 'a revoked code admits nobody');
  perform t.as_user(ADM);
  j := public.admin_invites();
  perform t.ok(jsonb_array_length(j->'codes') = 2
    and exists (select 1 from jsonb_array_elements(j->'codes') x where (x->>'used')::int = 1 and x->>'note' = 'For Anna' and (x->>'uses_left')::int = 0)
    and exists (select 1 from jsonb_array_elements(j->'codes') x where x->>'code' = code and (x->>'revoked')::boolean), 'the admin sees the codes, how often used, and which are revoked');

  -- the pilot opened: no code needed any more, the promises still are
  perform public.admin_set_invite_only(false);
  perform t.as_user(B);
  update public.profiles set visible = true where id = B;
  perform t.ok((select visible from public.profiles where id = B), 'with invite_only off, the promises are enough');

  -- the owner in the SQL Editor is not stopped
  execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true);
  update public.pilot_settings set invite_only = true;
  update public.profiles set visible = false where id = W; update public.profiles set visible = true where id = W;
  perform t.ok(true, 'the owner in the SQL Editor can still change rows by hand');

  -- the no-wali pledges
  perform t.as_user(A);
  perform t.err('select public.declare_no_wali(''none'', ''I have no living male relative.'', false)', 'three promises', 'a declaration with the pledges refused is refused');
  perform t.ok(public.declare_no_wali('none', 'I have no living male relative.'), 'an older app (no pledge flag) is still accepted');
  execute 'reset role';
  perform t.ok((select pledged_at is null from public.no_wali_declarations where user_id = A), 'but no pledge time is kept for it');
  perform t.as_user(A);
  perform t.ok(public.declare_no_wali('none', 'I have no living male relative.', true), 'with the pledges it is kept');
  execute 'reset role';
  perform t.ok((select pledged_at is not null from public.no_wali_declarations where user_id = A), 'the time of the pledges is stored');
  perform t.as_user(ADM);
  perform t.ok(exists (select 1 from jsonb_array_elements(public.admin_no_wali()) x where x->'person'->>'id' = A::text and x->>'pledged_at' is not null), 'the admin sees when the pledges were confirmed');
end $$;
rollback;
select 'all 14_pilot checks passed' as result;
