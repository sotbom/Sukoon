-- Sukoon, step 4: a wali can see who they stand beside, and answers requests to approve a conversation.
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
--
-- What it adds:
--   my_wards()             for a wali: the chosen name of each person whose invitation they accepted
--   wali_requests          "may I talk with <name>?", sent by a person to their own wali
--   answer_wali_request()  the wali approves or declines (and may change the answer later)
-- Rules enforced here:
--   * a request can only go to the wali who accepted that person's invitation
--   * the person sees only their own requests; the wali sees only requests addressed to them
--   * only that wali can answer, and only with "approved" or "declined"

create or replace function public.my_wards()
returns table (link_id uuid, handle text, relation text, accepted_at timestamptz)
language sql security definer stable set search_path = ''
as $$
  select l.id, p.handle, l.relation, l.accepted_at
    from public.wali_links l join public.profiles p on p.id = l.seeker_id
   where l.wali_id = (select auth.uid()) and l.status = 'accepted'
   order by l.accepted_at
$$;
revoke all on function public.my_wards() from public, anon;
grant execute on function public.my_wards() to authenticated;

create table if not exists public.wali_requests (
  id          uuid primary key default gen_random_uuid(),
  link_id     uuid not null references public.wali_links (id) on delete cascade,
  seeker_id   uuid not null references public.profiles (id) on delete cascade,
  wali_id     uuid not null references public.profiles (id) on delete cascade,
  about       text not null check (char_length(about) between 1 and 80),
  ref         text not null check (char_length(ref) between 1 and 40),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  unique (seeker_id, ref)
);
create index if not exists wali_requests_wali on public.wali_requests (wali_id);
alter table public.wali_requests enable row level security;
revoke all on public.wali_requests from anon, authenticated;
grant select, insert, delete on public.wali_requests to authenticated;

drop policy if exists "wali_requests: seeker reads own"   on public.wali_requests;
drop policy if exists "wali_requests: wali reads theirs"  on public.wali_requests;
drop policy if exists "wali_requests: seeker asks"        on public.wali_requests;
drop policy if exists "wali_requests: seeker withdraws"   on public.wali_requests;
create policy "wali_requests: seeker reads own"  on public.wali_requests for select to authenticated using ((select auth.uid()) = seeker_id);
create policy "wali_requests: wali reads theirs" on public.wali_requests for select to authenticated using ((select auth.uid()) = wali_id);
create policy "wali_requests: seeker asks"       on public.wali_requests for insert to authenticated
  with check ((select auth.uid()) = seeker_id and status = 'pending' and answered_at is null
              and exists (select 1 from public.wali_links l
                           where l.id = link_id and l.seeker_id = (select auth.uid()) and l.wali_id = wali_requests.wali_id and l.status = 'accepted'));
create policy "wali_requests: seeker withdraws"  on public.wali_requests for delete to authenticated using ((select auth.uid()) = seeker_id);

create or replace function public.answer_wali_request(p_id uuid, p_response text)
returns public.wali_requests
language plpgsql security definer set search_path = ''
as $$
declare
  me  uuid := (select auth.uid());
  req public.wali_requests;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_response not in ('approved', 'declined') then raise exception 'Answer with approved or declined.'; end if;
  update public.wali_requests r set status = p_response, answered_at = now()
   where r.id = p_id and r.wali_id = me
  returning r.* into req;
  if req.id is null then raise exception 'That request is not addressed to you.'; end if;
  return req;
end $$;
revoke all on function public.answer_wali_request(uuid, text) from public, anon;
grant execute on function public.answer_wali_request(uuid, text) to authenticated;

select 'Sukoon step 4 is in place: wali requests are ready.' as result;
