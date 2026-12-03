-- rollback for 20261203150000_demo_read_only_guard.sql
-- Removes the demo read-only trigger from every public table, then the three
-- functions. After this, a demo account can write like any band admin, so
-- turn the /demo entry off (unset DEMO_ADMIN_EMAIL / DEMO_MEMBER_EMAIL in
-- Vercel) before running it.

begin;

do $$
declare
  r record;
begin
  for r in
    select t.tgrelid::regclass as tbl
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and t.tgname = 'zz_block_demo_writes'
  loop
    execute format('drop trigger if exists zz_block_demo_writes on %s', r.tbl);
  end loop;
end;
$$;

drop function if exists public.attach_demo_guard(regclass);
drop function if exists public.block_demo_writes();
drop function if exists public.is_demo_session();

commit;
