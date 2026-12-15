// lib/bandPlan.ts — the Band Admin plan as advertised on the public pages.
//
// The homepage, /register, the FAQ, structured data and llms.txt all quote
// these numbers; keep them here so they cannot disagree with one another.
// (Stripe holds the real price; change both together.)

/** Monthly price of the Band Admin plan, in US dollars. */
export const BAND_ADMIN_MONTHLY_USD = 18;

/** Length of the Band Admin free trial, in days. No card is needed to start it. */
export const TRIAL_DAYS = 14;
