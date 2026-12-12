-- Checks for 22_standing.sql, run against the local stand-in database (see harness.sh).
-- It runs the 21 checks first (and those before), then runs script 22 again (safe twice).
\ir 21_report_messages.test.sql
\ir ../22_standing.sql
\ir ../22_standing.sql
update public.pilot_settings set invite_only = false;
update public.chat_settings set sealed_only = false;

begin;
do $$
declare
  O uuid := gen_random_uuid(); X uuid := gen_random_uuid(); Y uuid := gen_random_uuid(); Z uuid := gen_random_uuid();
  pid uuid; r jsonb;
begin
  insert into auth.users (id, email, banned_until) values (O, 'sk-sown-0001@id.test', null), (X, 'sk-sxxx-0002@id.test', null),
    (Y, 'sk-syyy-0003@id.test', null), (Z, 'sk-szzz-0004@id.test', null);
  insert into public.profiles (id, role, handle, gender, visible) values
    (O,'seeker','Stand Owner','woman',false), (X,'seeker','Stand Xena','woman',true), (Y,'seeker','Stand Yusuf','man',true),
    (Z,'seeker','Stand Zara','woman',false);
  perform public.make_admin('SK-SOWN-0001');
  insert into public.push_tokens (token, user_id) values ('tok-stand-yusuf-0123456789abcdef', Y);

  -- ── nobody signed out asks ──
  perform t.as_user(null);
  perform t.err('select public.my_standing()', 'Sign in', 'my_standing needs a sign-in');
  perform t.as_user(Y);
  perform t.ok(public.my_standing() = '{"suspended": false}'::jsonb, 'not suspended: only that');

  -- ── a suspension for some days leaves sign-in open ──
  pid := t.ready_pair(X, Y);
  perform t.as_user(O);
  perform public.admin_suspend(Y, 'rude again', 3);
  perform t.as_admin();
  perform t.ok((select banned_until from auth.users where id = Y) is null, 'sign-in stays open during a suspension for some days');
  perform t.ok(exists (select 1 from public.push_outbox o where o.user_id = Y and o.kind = 'suspended'), 'the person gets a notification');
  perform t.ok(public.push_text('suspended')->>'body' = 'Your account is suspended temporarily', 'in the owner''s words');
  perform t.ok(public.push_text('warning')->>'body' = 'You got a warning', 'and a warning says so');
  perform t.ok((select status from public.paths where id = pid) = 'closed', 'their introduction came to rest');

  perform t.as_user(Y);
  r := public.my_standing();
  perform t.ok((r->>'suspended')::boolean and r->>'since' is not null and r->>'until' is not null and r->'deleted_after' = 'null'::jsonb,
               'the person reads: suspended, since, until');
  perform t.ok(not (r ? 'reason') and not (r ? 'ban_reason') and not (r ? 'by'), 'never the reason nor the admin');

  -- they keep learning: their locked copy of progress still saves
  r := public.save_backup('QUJDREVGR0hJSktMTU5PUA==', 310000, 'QUJDREVGR0hJSktM', 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldY');
  perform t.ok(r->>'saved_at' is not null, 'a suspended person still saves their learning');
  -- but Explore and conversations stay closed
  perform t.err(format('update public.profiles set visible = true where id = %L', Y), 'suspended', 'they cannot appear in Explore');
  perform t.err(format('select public.express_interest(%L)', Z), 'Visible in Explore', 'nor send interest (they cannot be in Explore)');
  perform t.ok(not exists (select 1 from public.explore_people()), 'and Explore shows them nobody');

  -- ── a suspension until lifted: the person also reads the day of deletion ──
  perform t.as_user(O);
  perform public.admin_unban(Y);
  perform public.admin_ban(Y, 'threats');
  perform t.as_admin();
  perform t.ok((select banned_until from auth.users where id = Y) is null, 'sign-in stays open during a suspension until lifted');
  perform t.as_user(Y);
  r := public.my_standing();
  perform t.ok(r->'until' = 'null'::jsonb and (r->>'deleted_after')::timestamptz > now() + interval '29 days', 'with the day the account is deleted unless lifted');

  -- ── lifted: free again ──
  perform t.as_user(O);
  perform public.admin_unban(Y);
  perform t.as_user(Y);
  perform t.ok(not (public.my_standing()->>'suspended')::boolean, 'when lifted, my_standing says so');

  perform t.as_admin();
  perform t.ok(exists (select 1 from public.schema_steps where step = 24), 'step 24 is recorded');
end $$;
rollback;

-- The clean-up in section 1 of the script, checked on its own (outside the walk above).
begin;
insert into auth.users (id, email, banned_until) values ('00000000-0000-0000-0000-00000000d0d0', 'sk-sold-0009@id.test', now() + interval '100 years');
\ir ../22_standing.sql
do $$ begin
  perform t.ok((select banned_until from auth.users where email = 'sk-sold-0009@id.test') is null, 'running the script opens sign-in for someone suspended before');
end $$;
rollback;
select 'all 22_standing checks passed' as result;
