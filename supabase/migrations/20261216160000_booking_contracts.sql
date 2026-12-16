-- 20261216160000_booking_contracts.sql
--
-- Contract files on a show. A show can hold several (the copy sent to the
-- venue, the fully signed copy). Contracts state the pay, and Members never see
-- financial data, so they can't go in `band-documents`: its read policy lets
-- every member of the band open every file.
--
-- Who it affects: band admins and superadmin, through /api/bookings/contracts*.
-- What gates it: RLS is on with NO policies, there are no grants to
-- authenticated/anon, and the bucket has no storage policies. Only the service
-- role reaches the table or the files; the API routes check the caller is an
-- admin of the show's band and then hand out short-lived signed links.
--
-- Removing a contract sets deleted_at; the row and the file are kept.
-- Deleting a show keeps its contract rows too (booking_id becomes null).
--
-- grants: service_role only booking_contracts
-- Rollback: rollback/20261216160000_booking_contracts.down.sql

begin;

create table if not exists public.booking_contracts (
  id           uuid        primary key default gen_random_uuid(),
  act_id       uuid        not null references public.acts(id) on delete cascade on update cascade,
  booking_id   uuid        references public.bookings(id) on delete set null on update cascade,
  kind         text        not null default 'sent' check (kind in ('sent', 'signed', 'other')),
  file_name    text        not null check (char_length(btrim(file_name)) between 1 and 200),
  storage_path text        not null unique,
  mime_type    text        not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes   integer     not null check (size_bytes between 1 and 10485760),
  uploaded_by  uuid        references auth.users(id) on delete set null on update cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  deleted_by   uuid        references auth.users(id) on delete set null on update cascade
);

create index if not exists booking_contracts_booking_idx
  on public.booking_contracts (booking_id, created_at desc) where deleted_at is null;
create index if not exists booking_contracts_act_idx on public.booking_contracts (act_id);
create index if not exists booking_contracts_uploaded_by_idx on public.booking_contracts (uploaded_by);
create index if not exists booking_contracts_deleted_by_idx on public.booking_contracts (deleted_by);

drop trigger if exists booking_contracts_touch_updated_at on public.booking_contracts;
create trigger booking_contracts_touch_updated_at
  before update on public.booking_contracts
  for each row execute function public.crb_touch_updated_at();

alter table public.booking_contracts enable row level security;

revoke all on public.booking_contracts from public, anon, authenticated;
grant all on public.booking_contracts to service_role;

select public.attach_demo_guard('public.booking_contracts');

-- Private bucket. The size and type limits are enforced by Storage itself.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('show-contracts', 'show-contracts', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

commit;
