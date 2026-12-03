-- 20261203160000_demo_nightly_refresh.sql
--
-- Keeps the public demo band current. Its shows were entered once; without
-- this, "upcoming" shows slide into the past day by day and the demo goes
-- stale. Every night /api/cron/demo-refresh calls refresh_all_demo_dates(),
-- which moves every date on each demo band forward by the days since the last
-- run, so the calendar always looks the way it did on day one relative to
-- today.
--
-- * public.demo_state: one row per demo band, remembering the day its dates
--   were last aligned (the "anchor"). Service role only.
-- * public.refresh_demo_dates(act_id): shifts the band's dates by
--   (today - anchor) days and moves the anchor to today, in one transaction.
--   Idempotent within a day (a retry shifts 0). The first run only records
--   today as the anchor and moves nothing.
--   Refuses any band that has no demo login, so it can never move a real
--   band's dates.
-- * public.refresh_all_demo_dates(): runs that for every band that has a demo
--   login, so the cron needs no configuration.
-- * public.demo_user_ids(): the demo logins, for the cron's nightly login
--   clean-up (removing any 2FA factor a visitor added).
--
-- Depends on 20261203150000_demo_read_only_guard.sql (attach_demo_guard).
-- RLS: demo_state has RLS on with no policies (service role bypasses RLS);
-- all three functions are executable by service_role only.

begin;

create table if not exists public.demo_state (
  act_id       uuid        primary key references public.acts(id) on delete cascade,
  dates_anchor date        not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.demo_state is
  'Public demo band bookkeeping: the day its dates were last moved forward (refresh_demo_dates).';

alter table public.demo_state enable row level security;

-- grants: service_role only demo_state
revoke all on public.demo_state from anon, authenticated;
grant all on public.demo_state to service_role;

select public.attach_demo_guard('public.demo_state');

create or replace function public.refresh_demo_dates(p_act uuid)
returns integer
language plpgsql
-- Definer so it can read auth.users to confirm the band is a demo band.
-- Execute is granted to service_role only (below).
security definer
set search_path = ''
as $$
declare
  v_today  date := (now() at time zone 'utc')::date;
  v_anchor date;
  v_days   integer;
  v_shift  interval;
begin
  if p_act is null then
    raise exception 'act id is required' using errcode = '22004';
  end if;

  -- Only a band that has a demo login may have its dates moved.
  if not exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.act_id = p_act
      and coalesce(u.raw_app_meta_data ->> 'is_demo', '') = 'true'
  ) then
    raise exception 'Band % has no demo login; refusing to move its dates', p_act
      using errcode = '42501';
  end if;

  select s.dates_anchor into v_anchor
  from public.demo_state s
  where s.act_id = p_act
  for update;

  if v_anchor is null then
    insert into public.demo_state (act_id, dates_anchor)
    values (p_act, v_today)
    on conflict (act_id) do nothing;
    return 0;
  end if;

  v_days := v_today - v_anchor;
  if v_days <= 0 then
    return 0;
  end if;
  v_shift := make_interval(days => v_days);

  update public.bookings set
    show_date            = show_date + v_days,
    show_end_date        = show_end_date + v_shift,
    date_paid            = date_paid + v_days,
    deposit_paid_date    = deposit_paid_date + v_days,
    pitched_at           = pitched_at + v_shift,
    followup_at          = followup_at + v_shift,
    responded_at         = responded_at + v_shift,
    last_contact_date    = last_contact_date + v_shift,
    guest_list_locked_at = guest_list_locked_at + v_shift
  where act_id = p_act;

  update public.tours set
    start_date = start_date + v_days,
    end_date   = end_date + v_days
  where act_id = p_act;

  update public.tour_venues tv set
    booking_date      = tv.booking_date + v_days,
    pitched_at        = tv.pitched_at + v_shift,
    responded_at      = tv.responded_at + v_shift,
    last_contacted_at = tv.last_contacted_at + v_shift,
    sent_at           = tv.sent_at + v_shift,
    opened_at         = tv.opened_at + v_shift
  from public.tours t
  where t.id = tv.tour_id
    and t.act_id = p_act;

  update public.booking_personnel set
    responded_at = responded_at + v_shift
  where act_id = p_act;

  update public.expenses set
    expense_date = expense_date + v_days
  where act_id = p_act;

  update public.email_log set
    sent_at      = sent_at + v_shift,
    opened_at    = opened_at + v_shift,
    clicked_at   = clicked_at + v_shift,
    responded_at = responded_at + v_shift
  where act_id = p_act;

  update public.followup_queue set
    scheduled_for = scheduled_for + v_shift,
    sent_at       = sent_at + v_shift,
    skipped_at    = skipped_at + v_shift
  where act_id = p_act;

  update public.campaign_venues set
    last_contacted_at = last_contacted_at + v_shift,
    last_replied_at   = last_replied_at + v_shift
  where act_id = p_act;

  update public.set_lists set
    published_at = published_at + v_shift
  where act_id = p_act;

  update public.daily_notes set
    note_date = note_date + v_days
  where act_id = p_act;

  update public.demo_state set
    dates_anchor = v_today,
    updated_at   = now()
  where act_id = p_act;

  return v_days;
end;
$$;

comment on function public.refresh_demo_dates(uuid) is
  'Moves every date on a demo band forward to today (service role only; refuses non-demo bands).';

revoke all on function public.refresh_demo_dates(uuid) from public, anon, authenticated;
grant execute on function public.refresh_demo_dates(uuid) to service_role;

create or replace function public.demo_user_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from auth.users u
  where coalesce(u.raw_app_meta_data ->> 'is_demo', '') = 'true';
$$;

comment on function public.demo_user_ids() is
  'Auth user ids of the read-only demo logins (service role only).';

revoke all on function public.demo_user_ids() from public, anon, authenticated;
grant execute on function public.demo_user_ids() to service_role;

create or replace function public.refresh_all_demo_dates()
returns table (act_id uuid, shifted_days integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select distinct p.act_id as id
    from public.profiles p
    where p.act_id is not null
      and p.id in (select public.demo_user_ids())
  loop
    act_id := r.id;
    shifted_days := public.refresh_demo_dates(r.id);
    return next;
  end loop;
end;
$$;

comment on function public.refresh_all_demo_dates() is
  'Runs refresh_demo_dates for every band that has a demo login (service role only).';

revoke all on function public.refresh_all_demo_dates() from public, anon, authenticated;
grant execute on function public.refresh_all_demo_dates() to service_role;

commit;
