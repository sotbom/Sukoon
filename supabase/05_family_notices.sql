-- Sukoon, step 7 (v0.8.1): what a wali is shown, without names.
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01, 02, 03 and 04.
--
-- What it changes (decision D-53):
--   my_wards()      a wali is no longer sent the chosen name of the person they stand beside.
--                   They get the relation and the person's gender, so the app can say "Your son".
--   wali_requests   a request never carries the other person's name: "about" is always
--                   'a potential spouse', also for requests sent by an older app, and old rows are cleaned.

-- 1. my_wards() without the name. The result columns change, so the old function is dropped first.
drop function if exists public.my_wards();
create function public.my_wards()
returns table (link_id uuid, relation text, gender text, accepted_at timestamptz)
language sql security definer stable set search_path = ''
as $$
  select l.id, l.relation, p.gender, l.accepted_at
    from public.wali_links l join public.profiles p on p.id = l.seeker_id
   where l.wali_id = (select auth.uid()) and l.status = 'accepted'
   order by l.accepted_at
$$;
revoke all on function public.my_wards() from public, anon;
grant execute on function public.my_wards() to authenticated;

-- 2. A request to a wali never names the other person.
create or replace function public._wali_request_no_name()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.about := 'a potential spouse';
  return new;
end $$;
revoke all on function public._wali_request_no_name() from public, anon, authenticated;

drop trigger if exists wali_requests_no_name on public.wali_requests;
create trigger wali_requests_no_name before insert or update of about on public.wali_requests
  for each row execute function public._wali_request_no_name();

update public.wali_requests set about = 'a potential spouse' where about <> 'a potential spouse';

select 'Sukoon step 7 is in place: walis see no names.' as result;
