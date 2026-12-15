// lib/seo/structuredData.ts — schema.org JSON-LD for the public pages.
//
// Search engines and AI answer engines read this to learn what Camel Ranch
// Booking is, who makes it and what it costs. Prices come from the same
// constants the pages show, so the markup cannot drift from the visible copy
// (Google treats markup that disagrees with the page as spam).

import { AGENT_TIERS } from '../booker/pricing';
import { BAND_ADMIN_MONTHLY_USD, TRIAL_DAYS } from '../bandPlan';
import { SITE_ORIGIN } from '../siteUrl';
import { SITE_NAME, DEFAULT_OG_IMAGE } from './meta';

export type JsonLd = Record<string, unknown>;

const ORG_ID = `${SITE_ORIGIN}/#organization`;
const SITE_ID = `${SITE_ORIGIN}/#website`;
const APP_ID = `${SITE_ORIGIN}/#software`;

/** A question and its plain-text answer, shown on the page and in FAQ markup. */
export interface FaqEntry {
  q: string;
  a: string;
}

/**
 * JSON.stringify for a <script type="application/ld+json"> body.
 * Escapes "<" so a "</script>" inside any string cannot end the tag early.
 *
 * @param data a JSON-serialisable schema.org object
 * @returns the JSON text, safe to place inside a script element
 */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** The company behind the product. */
export function organizationJsonLd(): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': ORG_ID,
    name: 'Camel Ranch Entertainment',
    alternateName: SITE_NAME,
    url: `${SITE_ORIGIN}/`,
    logo: `${SITE_ORIGIN}/camel-ranch-booking-square.svg`,
    email: 'scott@camelranchbooking.com',
  };
}

/** The website itself, linked to the organization. */
export function websiteJsonLd(): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': SITE_ID,
    name: SITE_NAME,
    url: `${SITE_ORIGIN}/`,
    publisher: { '@id': ORG_ID },
    inLanguage: 'en-US',
  };
}

/**
 * The product, with every published price.
 * Agent tiers priced by conversation (monthlyUsd null) are left out: an Offer
 * without a price is invalid markup.
 */
export function softwareApplicationJsonLd(): JsonLd {
  const agentOffers = AGENT_TIERS.filter((t) => t.monthlyUsd !== null).map((t) => ({
    '@type': 'Offer',
    name: `Booking Agent ${t.label} (${t.maxBands === null ? `${t.minBands}+` : `up to ${t.maxBands}`} bands)`,
    price: String(t.monthlyUsd),
    priceCurrency: 'USD',
    url: `${SITE_ORIGIN}/booking-agents`,
  }));
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': APP_ID,
    name: SITE_NAME,
    url: `${SITE_ORIGIN}/`,
    image: DEFAULT_OG_IMAGE,
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Band booking and tour management',
    operatingSystem: 'Web',
    description:
      'Booking and tour management software for independent bands and touring artists of any genre: venue discovery, Gmail outreach, tours, a shared show calendar, day sheets for the band, financial tracking, and an AI booking agent that proposes work for you to approve.',
    audience: { '@type': 'Audience', audienceType: 'Independent musicians, bands and booking agents' },
    publisher: { '@id': ORG_ID },
    offers: [
      {
        '@type': 'Offer',
        name: 'Band Admin',
        price: String(BAND_ADMIN_MONTHLY_USD),
        priceCurrency: 'USD',
        description: `${TRIAL_DAYS}-day free trial, no credit card required to start.`,
        url: `${SITE_ORIGIN}/register`,
      },
      {
        '@type': 'Offer',
        name: 'Band Member',
        price: '0',
        priceCurrency: 'USD',
        description: 'Free for band members and crew invited by their band admin.',
      },
      ...agentOffers,
    ],
  };
}

/**
 * FAQPage markup for questions that are visible on the same page.
 *
 * @param entries the questions exactly as rendered
 * @throws Error when the list is empty (an empty FAQPage is invalid markup)
 */
export function faqPageJsonLd(entries: readonly FaqEntry[]): JsonLd {
  if (entries.length === 0) throw new Error('faqPageJsonLd needs at least one question');
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: entries.map((e) => ({
      '@type': 'Question',
      name: e.q,
      acceptedAnswer: { '@type': 'Answer', text: e.a },
    })),
  };
}
