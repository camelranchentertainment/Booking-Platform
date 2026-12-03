-- 20261203150000_demo_read_only_guard.sql
--
-- Read-only demo accounts. The public "click through a demo band" experience
-- signs visitors into a shared demo account (Big Damn Example Band). That
-- account must be able to read everything its band can read and change
-- nothing: the app writes straight from the browser in ~170 places and many
-- RLS write policies check only act_id, not role, so the lock lives here, at
-- the database, where every write path ends up.
--
-- How a demo session is recognised: the auth user carries
-- `app_metadata.is_demo = true`. app_metadata is in the signed JWT and only
-- the service role can set it, so it cannot be added, removed or forged from
-- the browser. No profile lookup is needed.
--
-- What this adds:
-- * public.is_demo_session()   true when the current request's JWT is a demo JWT.
-- * public.block_demo_writes() statement-level trigger function: raises 42501
--   (insufficient_privilege, which PostgREST returns as 403) with message
--   DEMO_READ_ONLY for any INSERT / UPDATE / DELETE made by a demo session.
-- * public.attach_demo_guard(regclass) attaches that trigger to one table.
--   Every new table must call it (see _TEMPLATE.sql.example; enforced by
--   __tests__/migrations/demoGuard.test.ts).
-- * The trigger on every existing table in public.
--
-- Who it affects: only demo sessions. For every other caller the trigger costs
-- one JWT read per statement (no table lookup). The service role, cron jobs
-- and auth hooks carry no demo claim, so they are never blocked; that is what
-- lets the nightly demo refresh write.
--
-- Statement-level (not row-level) on purpose: one check per statement, and a
-- demo UPDATE that matches zero rows still fails loudly instead of silently
-- "succeeding".

begin;

create or replace function public.is_demo_session()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  -- Compare as text so a malformed claim can never raise a cast error;
  -- anything other than the exact value 'true' is not a demo session.
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'is_demo', '') = 'true';
$$;

comment on function public.is_demo_session() is
  'True when the request JWT has app_metadata.is_demo = true (read-only public demo account).';

create or replace function public.block_demo_writes()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if public.is_demo_session() then
    raise exception using
      errcode = '42501',
      message = 'DEMO_READ_ONLY',
      detail  = format('Demo accounts cannot %s %I.%I.', lower(tg_op), tg_table_schema, tg_table_name),
      hint    = 'This is a demo band. Start your free trial to make changes.';
  end if;
  -- Return value of a statement-level BEFORE trigger is ignored.
  return null;
end;
$$;

comment on function public.block_demo_writes() is
  'Statement-level guard: refuses INSERT/UPDATE/DELETE from demo sessions (see is_demo_session).';

create or replace function public.attach_demo_guard(target regclass)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- "zz_" so it sorts after the table's other BEFORE triggers in the
  -- trigger list; order does not matter for correctness because it raises.
  execute format('drop trigger if exists zz_block_demo_writes on %s', target);
  execute format(
    'create trigger zz_block_demo_writes before insert or update or delete on %s '
    'for each statement execute function public.block_demo_writes()',
    target
  );
end;
$$;

comment on function public.attach_demo_guard(regclass) is
  'Attaches the demo read-only trigger to a table. Call it for every new public table.';

-- The two trigger-path functions run with the caller's privileges, so every
-- role that can write must be able to execute them.
grant execute on function public.is_demo_session()   to anon, authenticated, service_role;
grant execute on function public.block_demo_writes() to anon, authenticated, service_role;

-- Only migrations (run as the owner) attach guards.
revoke all on function public.attach_demo_guard(regclass) from public, anon, authenticated;

-- Every existing table and partitioned table in public.
do $$
declare
  r record;
begin
  for r in
    select c.oid::regclass as tbl
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
    order by c.relname
  loop
    perform public.attach_demo_guard(r.tbl);
  end loop;
end;
$$;

commit;
