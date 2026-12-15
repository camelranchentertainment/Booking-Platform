// lib/seo/publicRoutes.js — the public, indexable marketing pages.
//
// One list feeds the sitemap (pages/sitemap.xml.ts) and the browser-cache rule
// for public pages in next.config.js, so a page added here is listed for search
// engines and gets the same caching as the rest of the marketing site.
//
// Only pages a signed-out visitor can read belong here. Sign-in pages (/login,
// /agent/login) are left out on purpose: they are marked noindex instead.
// CommonJS because next.config.js requires it (same as lib/shortLinks.js).

/**
 * @typedef {object} PublicRoute
 * @property {string} path        Path served, e.g. "/faq". "/" is the homepage.
 * @property {'weekly'|'monthly'|'yearly'} changefreq Sitemap hint for crawlers.
 * @property {number} priority    Sitemap priority, 0.0 to 1.0.
 */

/** @type {readonly PublicRoute[]} */
const PUBLIC_ROUTES = Object.freeze([
  { path: '/', changefreq: 'weekly', priority: 1.0 },
  { path: '/booking-agents', changefreq: 'weekly', priority: 0.9 },
  { path: '/faq', changefreq: 'monthly', priority: 0.8 },
  { path: '/demo', changefreq: 'monthly', priority: 0.8 },
  { path: '/pricing', changefreq: 'monthly', priority: 0.7 },
  { path: '/register', changefreq: 'monthly', priority: 0.6 },
  { path: '/agent/signup', changefreq: 'monthly', priority: 0.6 },
  { path: '/privacy', changefreq: 'yearly', priority: 0.3 },
  { path: '/delete-account', changefreq: 'yearly', priority: 0.2 },
]);

/**
 * Next.js header rules that let browsers keep public pages in their
 * back/forward cache while still checking for a new version on every visit.
 *
 * The site-wide rule in next.config.js sends `no-store`, which keeps signed-in
 * pages out of every cache but also turns off the browser's instant back/forward
 * navigation on the marketing pages. `max-age=0, must-revalidate` still makes
 * the browser fetch fresh HTML after every deploy; it only drops `no-store`.
 * These rules must come after the site-wide rule: the last matching rule wins.
 *
 * @returns {{source: string, headers: {key: string, value: string}[]}[]}
 */
function publicPageCacheHeaders() {
  return PUBLIC_ROUTES.map((route) => ({
    source: route.path,
    headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
  }));
}

module.exports = { PUBLIC_ROUTES, publicPageCacheHeaders };
