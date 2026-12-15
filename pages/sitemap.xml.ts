// pages/sitemap.xml.ts — serves /sitemap.xml, built from lib/seo/publicRoutes.js
// so a new public page is listed by adding it in one place.
// (Replaces the hand-written public/sitemap.xml, which had drifted: it listed
// /login and left out /demo.)

import type { GetServerSideProps } from 'next';
import { buildSitemapXml } from '../lib/seo/sitemap';

/** Writes the XML straight to the response; there is nothing to render. */
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.write(buildSitemapXml());
  res.end();
  return { props: {} };
};

/** Never rendered: getServerSideProps ends the response first. */
export default function Sitemap() {
  return null;
}
