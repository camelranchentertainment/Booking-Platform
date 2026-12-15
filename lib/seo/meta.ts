// lib/seo/meta.ts — the values every public page's <head> is built from.
//
// Kept apart from the React component (components/seo/SeoHead.tsx) so the
// rules (title length, absolute URLs) can be unit-tested in the node test env.

import { SITE_ORIGIN } from '../siteUrl';

export const SITE_NAME = 'Camel Ranch Booking';

/** Used by pages that do not set their own description (mostly signed-in pages). */
export const DEFAULT_DESCRIPTION =
  'Booking software for independent bands and touring artists: venues, Gmail outreach, tours, show day and money in one place, with an AI booking agent that does the legwork while you approve every step.';

/** Social share image, 1200×630. */
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/images/og-banner.png`;

export interface PageMeta {
  /** Page title without the brand suffix, e.g. "Frequently asked questions". */
  title: string;
  description: string;
  /** Canonical path, e.g. "/faq". Query strings and hashes are not allowed. */
  path: string;
  /** Leave the brand off the end, for titles that already lead with it. */
  bareTitle?: boolean;
  /** Ask search engines not to list this page (sign-in pages). */
  noindex?: boolean;
}

export interface ResolvedMeta {
  title: string;
  description: string;
  canonical: string;
  ogImage: string;
  robots: string;
}

/**
 * Builds the absolute, crawler-ready values for one page.
 *
 * @param meta the page's title, description and path
 * @returns the full title, absolute canonical URL, share image and robots value
 * @throws Error when the path is not a clean absolute path (a canonical URL
 *   carrying a query string or hash would split the page's ranking)
 */
export function resolveMeta(meta: PageMeta): ResolvedMeta {
  if (!meta.path.startsWith('/') || /[?#]/.test(meta.path)) {
    throw new Error(`SEO path must be a clean absolute path, got "${meta.path}"`);
  }
  const canonicalPath = meta.path === '/' ? '/' : meta.path.replace(/\/+$/, '');
  return {
    title: meta.bareTitle ? meta.title : `${meta.title} | ${SITE_NAME}`,
    description: meta.description,
    canonical: `${SITE_ORIGIN}${canonicalPath}`,
    ogImage: DEFAULT_OG_IMAGE,
    robots: meta.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large',
  };
}
