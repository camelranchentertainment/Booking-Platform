-- rollback for 20261203160000_demo_nightly_refresh.sql
-- Removes the date-refresh function and its bookkeeping table. Dates already
-- moved stay where they are. Remove the /api/cron/demo-refresh entry from
-- vercel.json first, or the cron will log an error every night.

begin;

drop function if exists public.refresh_all_demo_dates();
drop function if exists public.demo_user_ids();
drop function if exists public.refresh_demo_dates(uuid);
drop table if exists public.demo_state;

commit;
