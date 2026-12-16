-- Sukoon, step 26 (v0.11.1): smaller storage limits for accounts that have not joined the pilot (D-97).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 22 (it does not need 23).
--
-- Why: anyone on the internet can create a Sukoon account (the publishable key is public by design), and the
-- free Supabase plan has 500 MB of database. Before this step one account could store a 3 MB locked copy and a
-- 0.4 MB photo, so about 150 made-up accounts could fill the database. This step keeps the big limits for real
-- pilot members and admins only.
--
-- What it adds (no new tables; two checks that run when a row is saved):
--   * a locked copy (backups) larger than 1 MB is accepted only from a pilot member, an admin, or, once the pilot
--     is open to everyone (invite_only off), any seeker. 1 MB is far more than lessons and a journal need;
--     the big copies are the ones that hold conversations, which only admitted people can have.
--   * a photo is accepted only from a pilot member or an admin while the pilot is invite only. A photo is shown
--     only inside an introduction, which needs admission anyway.
-- Rules enforced here:
--   * only a person's own saves from the app are checked; the owner in the SQL Editor is not stopped.
--   * nothing already stored is changed or removed.

-- ───────────── 1. who may store more ─────────────
create or replace function public._may_store_more(p_user uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.pilot_members m where m.user_id = p_user)
      or public._is_admin(p_user)
      or (not coalesce((select s.invite_only from public.pilot_settings s), true)
          and exists (select 1 from public.profiles p where p.id = p_user and p.role = 'seeker'))
$$;
revoke all on function public._may_store_more(uuid) from public, anon, authenticated;

-- ───────────── 2. the locked copy ─────────────
create or replace function public._small_backup_cap() returns int language sql immutable as $$ select 1000000 $$;
revoke all on function public._small_backup_cap() from public, anon, authenticated;

create or replace function public._guard_backup_size() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is distinct from new.user_id then return new; end if;
  if char_length(new.ct) <= public._small_backup_cap() or public._may_store_more(new.user_id) then return new; end if;
  raise exception 'Your saved copy is larger than Sukoon keeps before you join the pilot. Enter your invitation code first.';
end $$;
revoke all on function public._guard_backup_size() from public, anon, authenticated;
drop trigger if exists backups_size on public.backups;
create trigger backups_size before insert or update on public.backups
  for each row execute function public._guard_backup_size();

-- ───────────── 3. the photo ─────────────
create or replace function public._guard_photo_pilot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is distinct from new.user_id then return new; end if;
  if public._may_store_more(new.user_id) then return new; end if;
  raise exception 'Sukoon is in a closed pilot. Enter your invitation code first.';
end $$;
revoke all on function public._guard_photo_pilot() from public, anon, authenticated;
drop trigger if exists photos_pilot on public.photos;
create trigger photos_pilot before insert or update on public.photos
  for each row execute function public._guard_photo_pilot();

insert into public.schema_steps (step, script) values (26, '24_storage_limits.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 26 is in place: only pilot members and admins can store large copies and photos.' as result;
