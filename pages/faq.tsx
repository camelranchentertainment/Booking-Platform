// pages/faq.tsx — public frequently asked questions.
//
// The Help Center (/help) is behind sign-in, so before this page nothing that
// answers "what is it, who is it for, what does it cost" could be read by
// search engines or AI assistants. Every answer here is also sent as FAQPage
// structured data; the markup and the visible text come from the same list
// (lib/seo/faqContent.ts), so they always match.

import Link from 'next/link';
import BrandLogo from '../components/BrandLogo';
import SeoHead from '../components/seo/SeoHead';
import { FAQ_SECTIONS, ALL_FAQ_ENTRIES } from '../lib/seo/faqContent';
import { faqPageJsonLd, organizationJsonLd } from '../lib/seo/structuredData';
import styles from '../styles/faq.module.css';

const DESCRIPTION =
  'Answers about Camel Ranch Booking, the booking and tour management software for independent bands: pricing, the free trial, the AI booking agent, Gmail outreach, calendar sync and band member access.';

/** Public FAQ page. Static: no data fetching, no sign-in. */
export default function FaqPage() {
  return (
    <>
      <SeoHead
        title="Band Booking Software FAQ"
        description={DESCRIPTION}
        path="/faq"
        jsonLd={[faqPageJsonLd(ALL_FAQ_ENTRIES), organizationJsonLd()]}
      />

      <div className={styles.page}>
        <header className={styles.header}>
          <Link href="/" aria-label="Camel Ranch Booking home">
            <BrandLogo />
          </Link>
          <nav aria-label="Account" className={styles.headerLinks}>
            <Link href="/demo" className={styles.headerLink}>Live demo</Link>
            <Link href="/login" className={styles.headerLink}>Log in</Link>
          </nav>
        </header>

        <main className={styles.main}>
          <p className={styles.eyebrow}>Questions and answers</p>
          <h1 className={styles.title}>Camel Ranch Booking FAQ</h1>
          <p className={styles.lead}>
            Camel Ranch Booking is booking and tour management software for independent bands and touring
            artists of any genre. Here is what it does, what it costs and how the AI booking agent works.
          </p>

          <nav aria-label="FAQ topics">
            <ul className={styles.toc}>
              {FAQ_SECTIONS.map((s) => (
                <li key={s.id}><a href={`#${s.id}`}>{s.heading}</a></li>
              ))}
            </ul>
          </nav>

          {FAQ_SECTIONS.map((s) => (
            <section key={s.id} id={s.id} className={styles.section} aria-labelledby={`${s.id}-h`}>
              <h2 id={`${s.id}-h`} className={styles.sectionHeading}>{s.heading}</h2>
              {s.entries.map((e) => (
                <div key={e.q}>
                  <h3 className={styles.question}>{e.q}</h3>
                  <p className={styles.answer}>{e.a}</p>
                </div>
              ))}
            </section>
          ))}

          <aside className={styles.cta} aria-label="Get started">
            <p className={styles.ctaText}>
              See it with a real-looking band first, or set up your own in a few minutes.
            </p>
            <div className={styles.ctaLinks}>
              <Link href="/register" className={styles.ctaPrimary}>Start free trial</Link>
              <Link href="/demo" className={styles.ctaSecondary}>Try the demo band</Link>
              <Link href="/booking-agents" className={styles.ctaSecondary}>For booking agents</Link>
            </div>
          </aside>
        </main>
      </div>
    </>
  );
}
