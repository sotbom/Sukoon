-- Sukoon, step 14 (v0.9.2): a person deletes their own account (B-02).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 11.
-- Step 18 (16_admins_deletion_stars.sql) replaces delete_my_account with a 14-day wait (D-78). If you run this file
-- again after step 18, run step 18 again too.
--
-- What it adds:
--   delete_my_account()   the signed-in person deletes their own account, at once and for good
-- Rules enforced here:
--   * only the signed-in person, and only their own account.
--   * first everything they are part of comes to rest, the way it does when they step back themselves:
--     their interest is withdrawn, their open introductions close and a conversation ends. Then the account
--     row in `auth.users` is deleted, and every row that belongs to them goes with it (cascade): profile, card,
--     photo, answers, messages, the locked copy of their progress, notification tokens.
--   * a wali who deletes their account is removed from their ward's invitation (the ward invites someone again).
--   * a report made about them, or by them, stays for the admin with the name removed (reports keep no name).
--   * a suspended person cannot sign in, so cannot delete; an admin asks the owner to delete in the dashboard.

create or replace function public.delete_my_account()
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;
  update public.profiles set visible = false where id = me and visible;
  update public.interests set withdrawn = true where from_id = me and not withdrawn;
  update public.paths set status = 'closed', closed_by = me, closed_at = now()
   where status = 'open' and (a_id = me or b_id = me);
  delete from public.wali_links l where l.wali_id = me;
  delete from auth.users u where u.id = me;
  return true;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

notify pgrst, 'reload schema';
select 'Sukoon step 14 is in place: people can delete their own account.' as result;
