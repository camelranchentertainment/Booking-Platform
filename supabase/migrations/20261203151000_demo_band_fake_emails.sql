-- 20261203151000_demo_band_fake_emails.sql
--
-- The Big Damn Example Band becomes the public click-through demo. Its venue
-- names, contact names and phone numbers are already invented (phones are in
-- the 555-01xx range reserved for fiction), but its email addresses use
-- ordinary .com domains, some of which may belong to real businesses. A
-- public demo must never publish a real address, so every email in the demo
-- band's data moves to the reserved .example top-level domain (RFC 2606),
-- which can never receive mail:
--
--   booking@therustynailtulsa.com  ->  booking@therustynailtulsa.example
--
-- The visitor still sees a realistic "who to email" for each venue.
--
-- Scope: only the demo band's rows. Profiles (login emails) are not touched:
-- changing them would desync auth. RLS and grants are unchanged.
--
-- Data-only migration; safe to re-run (already-.example addresses are skipped).

begin;

do $$
declare
  demo_act constant uuid := '280f06bf-011c-4806-abce-fff416627803';
  demo_name text;
begin
  -- Refuse to run against anything but the demo band, in case the row was
  -- renamed or this file is applied to a different database.
  select act_name into demo_name from public.acts where id = demo_act;
  if demo_name is distinct from 'Big Damn Example Band' then
    raise notice 'Demo band % not found (got %); nothing changed.', demo_act, demo_name;
    return;
  end if;

  update public.venues
     set email = regexp_replace(email, '\.[A-Za-z]+$', '.example')
   where act_id = demo_act and email ~ '@' and email !~* '\.example$';

  update public.contacts
     set email = regexp_replace(email, '\.[A-Za-z]+$', '.example')
   where act_id = demo_act and email ~ '@' and email !~* '\.example$';

  update public.act_personnel
     set email = regexp_replace(email, '\.[A-Za-z]+$', '.example')
   where act_id = demo_act and email ~ '@' and email !~* '\.example$';

  update public.epk_settings
     set contact_email = regexp_replace(contact_email, '\.[A-Za-z]+$', '.example')
   where act_id = demo_act and contact_email ~ '@' and contact_email !~* '\.example$';

  update public.acts
     set contact_email = regexp_replace(contact_email, '\.[A-Za-z]+$', '.example')
   where id = demo_act and contact_email ~ '@' and contact_email !~* '\.example$';

  update public.email_log
     set from_address = case when from_address ~ '@' and from_address !~* '\.example$'
                             then regexp_replace(from_address, '\.[A-Za-z]+$', '.example')
                             else from_address end,
         recipient    = case when recipient ~ '@' and recipient !~* '\.example$'
                             then regexp_replace(recipient, '\.[A-Za-z]+$', '.example')
                             else recipient end
   where act_id = demo_act
     and (from_address !~* '\.example$' or recipient !~* '\.example$');
end;
$$;

commit;
