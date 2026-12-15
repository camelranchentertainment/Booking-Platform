// components/seo/SeoHead.tsx — title, description, canonical URL, share card
// and structured data for one public page.
//
// Every tag carries a `key`, so it replaces the site-wide default that
// pages/_app.tsx renders instead of sitting beside it. (Tags written in
// pages/_document.tsx cannot be replaced that way, which is why the defaults
// live in _app.)

import Head from 'next/head';
import { resolveMeta, SITE_NAME, type PageMeta } from '../../lib/seo/meta';
import { serializeJsonLd, type JsonLd } from '../../lib/seo/structuredData';

interface SeoHeadProps extends PageMeta {
  /** schema.org objects to embed as JSON-LD. */
  jsonLd?: JsonLd[];
}

/** Renders the <head> tags search engines and link previews read for a page. */
export default function SeoHead({ jsonLd = [], ...meta }: SeoHeadProps) {
  const m = resolveMeta(meta);
  return (
    <Head>
      <title key="title">{m.title}</title>
      <meta key="description" name="description" content={m.description} />
      <meta key="robots" name="robots" content={m.robots} />
      <link key="canonical" rel="canonical" href={m.canonical} />

      <meta key="og:site_name" property="og:site_name" content={SITE_NAME} />
      <meta key="og:type" property="og:type" content="website" />
      <meta key="og:url" property="og:url" content={m.canonical} />
      <meta key="og:title" property="og:title" content={m.title} />
      <meta key="og:description" property="og:description" content={m.description} />
      <meta key="og:image" property="og:image" content={m.ogImage} />

      <meta key="twitter:card" name="twitter:card" content="summary_large_image" />
      <meta key="twitter:title" name="twitter:title" content={m.title} />
      <meta key="twitter:description" name="twitter:description" content={m.description} />
      <meta key="twitter:image" name="twitter:image" content={m.ogImage} />

      {jsonLd.map((item, i) => (
        <script
          key={`jsonld-${i}`}
          type="application/ld+json"
          // Safe: serializeJsonLd escapes "<" so page text cannot close the tag.
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(item) }}
        />
      ))}
    </Head>
  );
}
