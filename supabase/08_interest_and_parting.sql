-- Sukoon, step 10 (v0.8.5): who is interested in me glows in Explore; parting with a reason, if one wishes.
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 07. If you ever run 05 again, run this file again after it (it replaces my_notices()).
--
-- What it adds:
--   explore_people()        Explore, with "admires": this person is interested in me and I have not answered.
--                           Those people come first, so the limit of 60 never hides them (D-65).
--   parting_words           when someone ends a conversation, an optional reason, and whether the other may read it
--   end_conversation_kindly(path, reason, share)   ends it like end_conversation(), and keeps the reason
--   parting(path)           the reason as each person may see it: the writer always; the other only if shared
--   my_notices()            adds "ended": the other person ended a conversation (a block looks the same)
-- Rules enforced here:
--   * interest is still never shown on a phone's lock screen (07_push.sql is unchanged). Inside the app the
--     person who is interested is shown to the one they are interested in (owner decision, 9 Dec, D-65).
--   * a reason is never required; it is passed on only when its writer chose to share it.
--   * a block never carries a reason, and never says it was a block.

-- ───────────── 1. Explore, with the people who are interested in me first ─────────────
create or replace function public.explore_people()
returns table (id uuid, handle text, gender text, card jsonb, interested boolean, admires boolean)
language plpgsql security definer stable set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  mine public.profiles;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mine from public.profiles x where x.id = me;
  if mine.id is null or mine.role <> 'seeker' or mine.gender is null or not mine.visible then return; end if;
  return query
    select q.id, q.handle, q.gender, q.card, q.interested, q.admires from (
      select p.id, p.handle, p.gender, p.card, p.created_at,
             exists (select 1 from public.interests i where i.from_id = me and i.to_id = p.id and not i.withdrawn) as interested,
             exists (select 1 from public.interests i where i.from_id = p.id and i.to_id = me and not i.withdrawn) as admires
        from public.profiles p
       where p.role = 'seeker' and p.visible and p.gender is not null and p.gender <> mine.gender and p.id <> me
         and not exists (select 1 from public.paths x where least(x.a_id, x.b_id) = least(me, p.id) and greatest(x.a_id, x.b_id) = greatest(me, p.id))
    ) q
     order by q.admires desc, q.created_at, q.id
     limit 60;
end $$;
revoke all on function public.explore_people() from public, anon;
grant execute on function public.explore_people() to authenticated;

-- ───────────── 2. Parting words ─────────────
create table if not exists public.parting_words (
  path_id    uuid primary key references public.conversations (path_id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete cascade,
  reason     text not null check (char_length(reason) between 1 and 400),
  shared     boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.parting_words enable row level security;
revoke all on public.parting_words from anon, authenticated;

create or replace function public.end_conversation_kindly(p_path uuid, p_reason text default null, p_share boolean default false)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if r is not null and char_length(r) > 400 then raise exception 'Please keep it under 400 characters.'; end if;
  perform public.end_conversation(p_path);            -- checks that the path is mine, and ends it
  -- kept only when I am the one who ended it (not when it had already ended another way)
  if r is not null and exists (select 1 from public.conversations c where c.path_id = p_path and c.ended_by = me and c.end_reason = 'closed') then
    insert into public.parting_words (path_id, author_id, reason, shared) values (p_path, me, r, coalesce(p_share, false))
    on conflict (path_id) do nothing;
  end if;
  return true;
end $$;
revoke all on function public.end_conversation_kindly(uuid, text, boolean) from public, anon;
grant execute on function public.end_conversation_kindly(uuid, text, boolean) to authenticated;

create or replace function public.parting(p_path uuid)
returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare me uuid := (select auth.uid()); pth public.paths; w public.parting_words;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  pth := public._my_path(p_path);
  if pth.id is null then raise exception 'That introduction is not yours.'; end if;
  select * into w from public.parting_words x where x.path_id = p_path;
  if w.path_id is null then return jsonb_build_object('reason', null, 'mine', false, 'shared', false); end if;
  if w.author_id = me then return jsonb_build_object('reason', w.reason, 'mine', true, 'shared', w.shared); end if;
  return jsonb_build_object('reason', case when w.shared then w.reason end, 'mine', false, 'shared', w.shared);
end $$;
revoke all on function public.parting(uuid) from public, anon;
grant execute on function public.parting(uuid) to authenticated;

-- ───────────── 3. Notices: the other person ended a conversation ─────────────
-- The same as in 05_family_notices.sql, with "ended" added at the end of the list.
create or replace function public.my_notices()
returns table (kind text, peer uuid, handle text, at timestamptz)
language sql security definer stable set search_path = '' as $$
  with me as (select (select auth.uid()) as id),
  mine as (
    select p.*, case when p.a_id = me.id then p.b_id else p.a_id end as other
      from public.paths p, me where me.id in (p.a_id, p.b_id)
  ),
  ev as (
    select 'interest'::text as kind, null::uuid as peer, i.created_at as at
      from public.interests i, me
     where i.to_id = me.id and not i.withdrawn
       and not exists (select 1 from public.paths p where least(p.a_id, p.b_id) = least(i.from_id, i.to_id)
                                                     and greatest(p.a_id, p.b_id) = greatest(i.from_id, i.to_id))
    union all
    select 'mutual', m.other, m.created_at from mine m where m.status = 'open'
    union all
    select 'further', m.other, (select max(c.chosen_at) from public.path_choices c where c.path_id = m.id)
      from mine m where m.status = 'open'
       and (select count(*) from public.path_choices c where c.path_id = m.id and c.further) = 2
    union all
    select 'wali_approved', m.other, r.answered_at
      from mine m join public.wali_requests r on r.ref = m.id::text, me
     where r.seeker_id = me.id and r.status = 'approved' and m.status = 'open'
    union all
    select 'families', m.other, c.families_at
      from mine m join public.conversations c on c.path_id = m.id where c.families_at is not null
    union all
    select 'message', m.other, (select max(x.created_at) from public.messages x, me
                                  where x.path_id = m.id and x.author_id <> me.id and x.deleted_at is null)
      from mine m join public.conversations c on c.path_id = m.id where c.ended_at is null
    union all
    select 'ended', m.other, c.ended_at
      from mine m join public.conversations c on c.path_id = m.id, me
     where c.ended_at is not null and c.ended_by is not null and c.ended_by <> me.id
  )
  select ev.kind, ev.peer, pr.handle, ev.at
    from ev left join public.profiles pr on pr.id = ev.peer
   where ev.at is not null and ev.at > now() - interval '30 days'
   order by ev.at desc
   limit 50
$$;
revoke all on function public.my_notices() from public, anon;
grant execute on function public.my_notices() to authenticated;

notify pgrst, 'reload schema';
select 'Sukoon step 10 is in place: interest glows in Explore, and a parting can carry a reason.' as result;
