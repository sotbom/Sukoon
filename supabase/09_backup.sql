-- Sukoon, step 11 (v0.8.6): a locked copy of each person's progress, so nothing is lost when the app is
-- removed from a phone, or when a person moves to a new phone (D-69).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 08.
--
-- What it adds:
--   backups          one row per account: the person's progress, ENCRYPTED ON THE PHONE with their password
--                    (AES-256-GCM, key from PBKDF2). The server keeps only scrambled text it cannot read,
--                    plus the salt and the number of rounds needed to unlock it again with the password.
--   save_backup(salt, iter, iv, ct)   the phone replaces its own copy
--   my_backup()                       the phone reads its own copy back (after a new install or on a new phone)
--   forget_backup()                   the person removes their copy
-- Rules enforced here:
--   * a person can read, replace or remove only their own copy; nobody can read the table directly.
--   * the copy must look like encrypted text (base64 only), so readable data cannot be stored here by mistake.
--   * a copy is at most about 3 MB.
--   * when an account is deleted, its copy goes with it.

create table if not exists public.backups (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  salt     text not null,
  iter     integer not null,
  iv       text not null,
  ct       text not null,
  saved_at timestamptz not null default now()
);
alter table public.backups enable row level security;
revoke all on public.backups from anon, authenticated;

create or replace function public.save_backup(p_salt text, p_iter integer, p_iv text, p_ct text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); at timestamptz := now();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_salt is null or p_salt !~ '^[A-Za-z0-9+/]{16,88}={0,2}$'
     or p_iv is null or p_iv !~ '^[A-Za-z0-9+/]{12,44}={0,2}$'
     or p_ct is null or char_length(p_ct) not between 24 and 3000000 or p_ct !~ '^[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'That is not a locked copy.';
  end if;
  if p_iter is null or p_iter not between 100000 and 5000000 then raise exception 'That is not a locked copy.'; end if;
  insert into public.backups (user_id, salt, iter, iv, ct, saved_at) values (me, p_salt, p_iter, p_iv, p_ct, at)
  on conflict (user_id) do update set salt = excluded.salt, iter = excluded.iter, iv = excluded.iv, ct = excluded.ct, saved_at = at;
  return jsonb_build_object('saved_at', at);
end $$;
revoke all on function public.save_backup(text, integer, text, text) from public, anon;
grant execute on function public.save_backup(text, integer, text, text) to authenticated;

create or replace function public.my_backup()
returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.backups;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into b from public.backups x where x.user_id = me;
  if b.user_id is null then return null; end if;
  return jsonb_build_object('salt', b.salt, 'iter', b.iter, 'iv', b.iv, 'ct', b.ct, 'saved_at', b.saved_at);
end $$;
revoke all on function public.my_backup() from public, anon;
grant execute on function public.my_backup() to authenticated;

create or replace function public.forget_backup()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  delete from public.backups x where x.user_id = me;
  return jsonb_build_object('saved', false);
end $$;
revoke all on function public.forget_backup() from public, anon;
grant execute on function public.forget_backup() to authenticated;

notify pgrst, 'reload schema';
select 'Sukoon step 11 is in place: each person''s progress is kept, locked with their password.' as result;
