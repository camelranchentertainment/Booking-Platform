// lib/seo/faqContent.ts — the questions on the public /faq page.
//
// Written as plain, self-contained answers: search engines and AI assistants
// quote a single answer on its own, so each one names the product and does not
// lean on the question before it. The same text feeds the FAQPage markup.
//
// Keep every claim true to the live product and the homepage copy. Prices come
// from the shared constants so a price change cannot leave this page behind.

import { AGENT_TIERS } from '../booker/pricing';
import { BAND_ADMIN_MONTHLY_USD, TRIAL_DAYS } from '../bandPlan';
import type { FaqEntry } from './structuredData';

export interface FaqSection {
  /** Anchor id, e.g. "pricing" for /faq#pricing. */
  id: string;
  heading: string;
  entries: FaqEntry[];
}

/** "$35/month for up to 19 bands, $45/month for 20–49 bands, custom pricing for 50+." */
function agentPriceSentence(): string {
  const parts = AGENT_TIERS.map((t) => {
    if (t.monthlyUsd === null) return `custom pricing for ${t.minBands} or more bands`;
    const range = t.maxBands === null ? `${t.minBands} or more bands` : t.minBands === 0 ? `up to ${t.maxBands} bands` : `${t.minBands}–${t.maxBands} bands`;
    return `$${t.monthlyUsd} a month for ${range}`;
  });
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export const FAQ_SECTIONS: readonly FaqSection[] = [
  {
    id: 'about',
    heading: 'About Camel Ranch Booking',
    entries: [
      {
        q: 'What is Camel Ranch Booking?',
        a: 'Camel Ranch Booking is booking and tour management software for independent bands and touring artists. It keeps your venues, Gmail outreach, tours, show calendar, day sheets for the band and your money in one shared system, and it includes an AI booking agent that does the legwork while you approve every step.',
      },
      {
        q: 'Who is Camel Ranch Booking for?',
        a: 'It is built for working, independent musicians who book their own shows: the band leader or manager who does the booking, the band members and crew who need to know where to be, and independent booking agents who book several bands. It works for any genre.',
      },
      {
        q: 'Can I try it before signing up?',
        a: 'Yes. The live demo at camelranchbooking.com/demo opens a full booking office for a made-up band, with tours, shows, venues, pay and day sheets already filled in. You can look around as the band leader or as a band member. There is no sign-up, and nothing you change is saved.',
      },
    ],
  },
  {
    id: 'pricing',
    heading: 'Pricing',
    entries: [
      {
        q: 'How much does Camel Ranch Booking cost?',
        a: `The Band Admin plan is $${BAND_ADMIN_MONTHLY_USD} a month and starts with a ${TRIAL_DAYS}-day free trial. No credit card is needed to start. Band members and crew use it free. Booking agents who book several bands pay ${agentPriceSentence()}.`,
      },
      {
        q: 'Do my band members have to pay?',
        a: 'No. Band members and crew are free. The band admin invites them by email, and they get their own login to see their shows, load-in and set times, venue details and their own pay.',
      },
      {
        q: 'Is there a free trial?',
        a: `Yes. The Band Admin plan includes a ${TRIAL_DAYS}-day free trial, and you do not need a credit card to start it.`,
      },
    ],
  },
  {
    id: 'ai-agent',
    heading: 'The AI booking agent',
    entries: [
      {
        q: 'What does the AI booking agent do?',
        a: 'Every band admin gets an AI booking agent inside the dashboard. It knows your tours, shows, venues, inbox and money. You can ask it what came in from venues this week, have it find live-music venues in a city, add shows to a tour with their times, write a confirmation email to the right contact, or log a payment against a show.',
      },
      {
        q: 'Does the AI agent book shows or send emails without asking me?',
        a: 'No. Every show, email and payment the agent proposes comes to you as a card first. Nothing happens until you approve it, and you can change it before you do.',
      },
      {
        q: 'Is the AI agent safe to use with my inbox?',
        a: 'The agent will not act on instructions hidden inside an email, and it warns you about messages that look like phishing. It tells you when it does not know something instead of guessing. Letting it search your Gmail is a separate setting that is off until you turn it on.',
      },
    ],
  },
  {
    id: 'features',
    heading: 'Booking, tours and show day',
    entries: [
      {
        q: 'How does Camel Ranch Booking help me find venues?',
        a: 'You can search any city for live-music venues and add them to your own venue database, with booking contacts and your history with each room, so you know who to pitch and what you were paid last time.',
      },
      {
        q: 'Can I send booking emails from my own Gmail?',
        a: 'Yes. You connect the Gmail account your band books from, and pitches go out from your own address, including AI-drafted pitches, follow-up templates and bulk sends to every venue on a tour. Replies from your venues sync back into the app.',
      },
      {
        q: 'Does it sync with my calendar?',
        a: 'Yes. Shows sync to Google Calendar, and a subscribe link works in Apple Calendar, Outlook or any other calendar app.',
      },
      {
        q: 'How does it keep the whole band in sync on show day?',
        a: 'Each band member sees a day sheet for every show: the address, load-in and set times, who to call, and their own pay. Nobody has to text the band leader for the details.',
      },
      {
        q: 'Can I bring in shows I have already played?',
        a: 'Yes. You can import your past shows so your history, venues and earnings are in one place from the first day.',
      },
      {
        q: 'Does it track money and expenses?',
        a: 'Yes. It records agreed fees, money actually received and road expenses by show, tour and year, and splits pay between band members, so the numbers are ready at tax time.',
      },
    ],
  },
  {
    id: 'agents',
    heading: 'For booking agents',
    entries: [
      {
        q: 'Does Camel Ranch Booking work for booking agents with several bands?',
        a: 'Yes. The Booking Agent workspace puts every band you book in one place: their shows and holds, your own venue book and private contacts, a weekend view across all your acts, and the commission each band owes you. The bands do not need their own account.',
      },
    ],
  },
];

/** Every question on the page, in order, for the FAQPage markup. */
export const ALL_FAQ_ENTRIES: readonly FaqEntry[] = FAQ_SECTIONS.flatMap((s) => s.entries);
