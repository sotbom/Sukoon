-- Sukoon, step 20 (v0.9.8): the admin console's Overview and Admins tabs (D-88).
-- Paste the whole file into Supabase > SQL Editor > New query, then press Run. Safe to run more than once.
-- Run it after 01 to 17.
--
-- What it adds:
--   admin_stats(weeks)   totals per week (Pakistan time) for the Overview graphs: new seekers and walis, mutual
--                        introductions, conversations opened, reports made, reports dealt with; how conversations
--                        ended; how many days a report waits, on average. Only counts: no person is named, scored
--                        or ranked, and no message, answer or photo is read.
--   admin_list()         the admins: sign-in ID, chosen name, since when.
-- Rules enforced here:
--   * only an admin can call either (both start with _admin()).

create or replace function public.admin_stats(p_weeks int default 12) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare
  n     int := least(greatest(coalesce(p_weeks, 12), 4), 52);
  first date := (date_trunc('week', now() at time zone 'Asia/Karachi') - make_interval(weeks => n - 1))::date;
begin
  perform public._admin();
  return jsonb_build_object(
    'weeks', (select jsonb_agg(jsonb_build_object(
        'week',        w.d,
        'seekers',     (select count(*) from public.profiles p where p.role = 'seeker' and (p.created_at at time zone 'Asia/Karachi')::date >= w.d and (p.created_at at time zone 'Asia/Karachi')::date < w.d + 7),
        'walis',       (select count(*) from public.profiles p where p.role = 'wali'   and (p.created_at at time zone 'Asia/Karachi')::date >= w.d and (p.created_at at time zone 'Asia/Karachi')::date < w.d + 7),
        'mutual',      (select count(*) from public.paths x where (x.created_at at time zone 'Asia/Karachi')::date >= w.d and (x.created_at at time zone 'Asia/Karachi')::date < w.d + 7),
        'conversations', (select count(*) from public.conversations c where (c.started_at at time zone 'Asia/Karachi')::date >= w.d and (c.started_at at time zone 'Asia/Karachi')::date < w.d + 7),
        'reports',     (select count(*) from public.reports r where (r.created_at at time zone 'Asia/Karachi')::date >= w.d and (r.created_at at time zone 'Asia/Karachi')::date < w.d + 7),
        'resolved',    (select count(*) from public.reports r where r.resolved_at is not null and (r.resolved_at at time zone 'Asia/Karachi')::date >= w.d and (r.resolved_at at time zone 'Asia/Karachi')::date < w.d + 7))
        order by w.d)
      from (select (first + 7 * g)::date as d from generate_series(0, n - 1) g) w),
    'ended', jsonb_build_object(
        'closed',  (select count(*) from public.conversations c where c.ended_at is not null and c.end_reason = 'closed'),
        'blocked', (select count(*) from public.conversations c where c.ended_at is not null and c.end_reason = 'blocked'),
        'wali',    (select count(*) from public.conversations c where c.ended_at is not null and c.end_reason = 'wali'),
        'open',    (select count(*) from public.conversations c where c.ended_at is null)),
    'families',    (select count(*) from public.conversations c where c.families_at is not null),
    'report_days', (select round(avg(extract(epoch from r.resolved_at - r.created_at) / 86400)::numeric, 1)
                      from public.reports r where r.resolved_at is not null),
    'open_oldest', (select min(r.created_at) from public.reports r where r.resolved_at is null));
end $$;
revoke all on function public.admin_stats(int) from public, anon;
grant execute on function public.admin_stats(int) to authenticated;

create or replace function public.admin_list() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public._admin();
  return coalesce((select jsonb_agg(public._who(a.user_id) || jsonb_build_object('added_at', a.added_at) order by a.added_at)
                     from public.admins a), '[]'::jsonb);
end $$;
revoke all on function public.admin_list() from public, anon;
grant execute on function public.admin_list() to authenticated;

insert into public.schema_steps (step, script) values (20, '18_admin_console.sql') on conflict (step) do nothing;
notify pgrst, 'reload schema';
select 'Sukoon step 20 is in place: the admin console has its Overview graphs and the list of admins.' as result;
