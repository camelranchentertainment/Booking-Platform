-- rollback for 20261216160000_booking_contracts.sql
-- Drops the contract records. The files stay in the private `show-contracts`
-- bucket (Storage refuses to drop a bucket that has files): empty and delete it
-- from the Supabase Storage page if it is no longer wanted.

begin;
drop table if exists public.booking_contracts;
commit;
