// lib/seo/sitemap.ts — builds /sitemap.xml from the shared public route list.

import { SITE_ORIGIN } from '../siteUrl';
import { PUBLIC_ROUTES } from './publicRoutes';

/** Escapes the five XML special characters. */
function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * The sitemap XML for every public page.
 * No <lastmod>: the pages carry no reliable edit date, and Google ignores a
 * lastmod that is not accurate.
 *
 * @returns a complete sitemaps.org urlset document
 */
export function buildSitemapXml(): string {
  const urls = PUBLIC_ROUTES.map((r) => {
    const loc = xmlEscape(`${SITE_ORIGIN}${r.path}`);
    return `  <url><loc>${loc}</loc><changefreq>${r.changefreq}</changefreq><priority>${r.priority.toFixed(1)}</priority></url>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}
