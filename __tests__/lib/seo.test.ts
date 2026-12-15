import fs from 'fs';
import path from 'path';
import { resolveMeta, SITE_NAME } from '../../lib/seo/meta';
import {
  faqPageJsonLd,
  organizationJsonLd,
  serializeJsonLd,
  softwareApplicationJsonLd,
  websiteJsonLd,
} from '../../lib/seo/structuredData';
import { ALL_FAQ_ENTRIES, FAQ_SECTIONS } from '../../lib/seo/faqContent';
import { buildSitemapXml } from '../../lib/seo/sitemap';
import { PUBLIC_ROUTES, publicPageCacheHeaders } from '../../lib/seo/publicRoutes';
import { BAND_ADMIN_MONTHLY_USD, TRIAL_DAYS } from '../../lib/bandPlan';
import { AGENT_TIERS } from '../../lib/booker/pricing';
import { SITE_ORIGIN } from '../../lib/siteUrl';
import { isPublicPath } from '../../lib/webAnalytics';

const ROOT = path.join(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** True when a pages/ file serves this route. */
function pageExists(route: string): boolean {
  const base = path.join(ROOT, 'pages', route === '/' ? 'index' : route);
  return fs.existsSync(`${base}.tsx`) || fs.existsSync(path.join(base, 'index.tsx'));
}

describe('resolveMeta', () => {
  it('adds the brand to the title and builds an absolute canonical URL', () => {
    const m = resolveMeta({ title: 'FAQ', description: 'd', path: '/faq' });
    expect(m.title).toBe(`FAQ | ${SITE_NAME}`);
    expect(m.canonical).toBe(`${SITE_ORIGIN}/faq`);
    expect(m.robots).toContain('index');
    expect(m.robots).not.toContain('noindex');
  });

  it('keeps the homepage canonical as the bare origin with a slash', () => {
    expect(resolveMeta({ title: 't', description: 'd', path: '/' }).canonical).toBe(`${SITE_ORIGIN}/`);
  });

  it('drops a trailing slash so /faq/ and /faq share one canonical', () => {
    expect(resolveMeta({ title: 't', description: 'd', path: '/faq/' }).canonical).toBe(`${SITE_ORIGIN}/faq`);
  });

  it('can leave the brand off and mark a page noindex', () => {
    const m = resolveMeta({ title: 'Own title', description: 'd', path: '/login', bareTitle: true, noindex: true });
    expect(m.title).toBe('Own title');
    expect(m.robots).toBe('noindex, follow');
  });

  it.each(['faq', '/faq?x=1', '/faq#top'])('refuses the unclean path %s', (p) => {
    expect(() => resolveMeta({ title: 't', description: 'd', path: p })).toThrow();
  });
});

describe('structured data', () => {
  it('escapes "<" so page text cannot close the script tag', () => {
    const out = serializeJsonLd({ text: '</script><script>alert(1)</script>' });
    expect(out).not.toContain('<');
    expect(JSON.parse(out).text).toBe('</script><script>alert(1)</script>');
  });

  it('prices the band plan and every priced agent tier from the shared constants', () => {
    const offers = softwareApplicationJsonLd().offers as Array<{ name: string; price: string }>;
    expect(offers.find((o) => o.name === 'Band Admin')?.price).toBe(String(BAND_ADMIN_MONTHLY_USD));
    expect(offers.find((o) => o.name === 'Band Member')?.price).toBe('0');
    for (const tier of AGENT_TIERS.filter((t) => t.monthlyUsd !== null)) {
      expect(offers.some((o) => o.price === String(tier.monthlyUsd))).toBe(true);
    }
    for (const o of offers) expect(o.price).not.toBe('null');
  });

  it('links the website and the product to the organization', () => {
    const orgId = organizationJsonLd()['@id'];
    expect(websiteJsonLd().publisher).toEqual({ '@id': orgId });
    expect(softwareApplicationJsonLd().publisher).toEqual({ '@id': orgId });
  });

  it('builds FAQ markup from the visible questions and refuses an empty list', () => {
    const ld = faqPageJsonLd(ALL_FAQ_ENTRIES);
    expect((ld.mainEntity as unknown[]).length).toBe(ALL_FAQ_ENTRIES.length);
    expect(() => faqPageJsonLd([])).toThrow();
  });
});

describe('FAQ content', () => {
  it('has unique section anchors and unique questions', () => {
    const ids = FAQ_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const qs = ALL_FAQ_ENTRIES.map((e) => e.q);
    expect(new Set(qs).size).toBe(qs.length);
  });

  it('quotes the current band price, trial length and every agent price', () => {
    const text = ALL_FAQ_ENTRIES.map((e) => e.a).join(' ');
    expect(text).toContain(`$${BAND_ADMIN_MONTHLY_USD} a month`);
    expect(text).toContain(`${TRIAL_DAYS}-day free trial`);
    for (const t of AGENT_TIERS) if (t.monthlyUsd !== null) expect(text).toContain(`$${t.monthlyUsd} a month`);
  });

  it('never names a specific genre as the only one supported', () => {
    const text = ALL_FAQ_ENTRIES.map((e) => `${e.q} ${e.a}`).join(' ').toLowerCase();
    expect(text).not.toMatch(/\b(country|americana)\b/);
  });
});

describe('public routes and sitemap', () => {
  it.each(PUBLIC_ROUTES.map((r) => [r.path]))('%s is served by a page', (route) => {
    expect(pageExists(route)).toBe(true);
  });

  it('lists every public route once, on the www origin, and leaves out sign-in pages', () => {
    const xml = buildSitemapXml();
    for (const r of PUBLIC_ROUTES) {
      expect(xml.split(`<loc>${SITE_ORIGIN}${r.path}</loc>`).length - 1).toBe(1);
    }
    expect(xml).not.toContain('/login');
    expect(xml).toContain('<loc>https://www.camelranchbooking.com/faq</loc>');
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });

  it('has no hand-written sitemap left in public/ to shadow the generated one', () => {
    expect(fs.existsSync(path.join(ROOT, 'public/sitemap.xml'))).toBe(false);
  });

  it('keeps the browser-cache rule to the public pages only', () => {
    const rules = publicPageCacheHeaders();
    expect(rules.map((r) => r.source)).toEqual(PUBLIC_ROUTES.map((r) => r.path));
    for (const r of rules) {
      expect(r.source).not.toMatch(/^\/(api|admin|band|member|agent\/(?!signup))/);
      expect(r.headers[0].value).toContain('must-revalidate');
      expect(r.headers[0].value).not.toContain('s-maxage');
    }
  });

  it('lets analytics count the new FAQ page', () => {
    expect(isPublicPath('/faq')).toBe(true);
  });
});

describe('robots.txt and llms.txt', () => {
  const robots = read('public/robots.txt');
  const llms = read('public/llms.txt');

  it('points crawlers at the sitemap on the www origin', () => {
    expect(robots).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
  });

  it.each(['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'])(
    'names %s so AI search can read the public pages',
    (bot) => {
      expect(robots).toContain(`User-agent: ${bot}`);
    },
  );

  it('keeps signed-in areas closed in every group', () => {
    const groups = robots.split(/\n(?=User-agent:)/).filter((g) => g.startsWith('User-agent'));
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups.filter((x) => x.includes('Allow: /'))) {
      for (const d of ['/api/', '/admin', '/band', '/agent/']) expect(g).toContain(`Disallow: ${d}`);
    }
  });

  it('quotes the same prices as the app in llms.txt', () => {
    expect(llms).toContain(`Band Admin $${BAND_ADMIN_MONTHLY_USD}/month with a ${TRIAL_DAYS}-day free trial`);
    for (const t of AGENT_TIERS) if (t.monthlyUsd !== null) expect(llms).toContain(`$${t.monthlyUsd}/month`);
  });

  it('only links to public pages in llms.txt', () => {
    const links = [...llms.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(0);
    for (const url of links) {
      expect(url.startsWith(SITE_ORIGIN)).toBe(true);
      expect(PUBLIC_ROUTES.some((r) => `${SITE_ORIGIN}${r.path}` === url)).toBe(true);
    }
  });
});
