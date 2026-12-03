-- rollback for 20261203151000_demo_band_fake_emails.sql
-- Every address the migration changed was a .com address (checked against
-- production on 2026-12-03), so this maps .example back to .com for the demo
-- band only. Do not run it while the public demo is live: it puts the
-- original, possibly real, addresses back in front of visitors.

begin;

do $$
declare
  demo_act constant uuid := '280f06bf-011c-4806-abce-fff416627803';
begin
  update public.venues        set email         = regexp_replace(email, '\.example$', '.com', 'i')         where act_id = demo_act and email ~* '\.example$';
  update public.contacts      set email         = regexp_replace(email, '\.example$', '.com', 'i')         where act_id = demo_act and email ~* '\.example$';
  update public.act_personnel set email         = regexp_replace(email, '\.example$', '.com', 'i')         where act_id = demo_act and email ~* '\.example$';
  update public.epk_settings  set contact_email = regexp_replace(contact_email, '\.example$', '.com', 'i') where act_id = demo_act and contact_email ~* '\.example$';
  update public.acts          set contact_email = regexp_replace(contact_email, '\.example$', '.com', 'i') where id = demo_act and contact_email ~* '\.example$';
  update public.email_log
     set from_address = regexp_replace(from_address, '\.example$', '.com', 'i'),
         recipient    = regexp_replace(recipient, '\.example$', '.com', 'i')
   where act_id = demo_act and (from_address ~* '\.example$' or recipient ~* '\.example$');
end;
$$;

commit;
