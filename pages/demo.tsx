// pages/demo.tsx — public "click through a demo band" entry.
//
// One click signs the visitor into a read-only demo login on the Big Damn
// Example Band, as the band leader or as a band member. No sign-up, no
// password: /api/demo/session returns a one-time token and this page redeems
// it in the browser. The demo can be explored end to end but nothing saves
// (lib/demo.ts).

import { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import BrandLogo from '../components/BrandLogo';
import { supabase } from '../lib/supabase';
import { isDemoClaims } from '../lib/demo';
import { SITE_ORIGIN } from '../lib/siteUrl';
import styles from '../styles/demo.module.css';

type Side = 'leader' | 'member';

const TITLE = 'Try the Demo Band | Camel Ranch Booking';
const DESCRIPTION =
  'Click through a full band booking office with no sign-up: tours, shows, venues, the calendar, member pay and day sheets, filled in for a made-up band.';

const DOORS: Array<{ side: Side; title: string; lead: string; points: string[] }> = [
  {
    side: 'leader',
    title: 'See it as the band leader',
    lead: 'The booking office: everything the person who books the band uses.',
    points: ['Tours and the venues you are pitching', 'Shows, deals and the calendar', 'Venue book and outreach history', 'Money by year and who gets paid what'],
  },
  {
    side: 'member',
    title: 'See it as a band member',
    lead: 'What the rest of the band sees on their phone.',
    points: ['My Shows and the calendar', 'Day sheet: times, address, who to call', 'Set lists pushed by the leader', 'My pay, show by show and by year'],
  },
];

interface SessionInfo {
  email: string | null;
  demo: boolean;
}

export default function DemoPage() {
  const [current, setCurrent] = useState<SessionInfo | null>(null);
  const [busy, setBusy] = useState<Side | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled || !session) return;
      setCurrent({
        email: session.user.email ?? null,
        demo: isDemoClaims({ app_metadata: session.user.app_metadata }),
      });
    });
    return () => { cancelled = true; };
  }, []);

  const open = async (side: Side) => {
    setBusy(side);
    setError(null);
    try {
      // Leave whatever session this browser has (a real account, or the other
      // demo side). Local scope only: the demo login is shared.
      if (current) await supabase.auth.signOut({ scope: 'local' });

      const res = await fetch('/api/demo/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ side }),
      });
      const body: unknown = await res.json().catch(() => ({}));
      const grant = body as { tokenHash?: unknown; home?: unknown; error?: unknown };
      if (!res.ok || typeof grant.tokenHash !== 'string' || typeof grant.home !== 'string') {
        throw new Error(typeof grant.error === 'string' ? grant.error : 'The demo could not be opened.');
      }

      const { error: otpError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: grant.tokenHash });
      if (otpError) throw new Error(otpError.message);

      // Full navigation so every page starts from the new session.
      window.location.assign(grant.home);
    } catch (e) {
      console.error('[demo] open failed', e);
      setError(`${e instanceof Error ? e.message : 'The demo could not be opened.'} Please try again in a moment.`);
      setBusy(null);
    }
  };

  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <link rel="canonical" href={`${SITE_ORIGIN}/demo`} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content={`${SITE_ORIGIN}/demo`} />
      </Head>

      <div className={styles.page}>
        <header className={styles.header}>
          <Link href="/" aria-label="Camel Ranch Booking home">
            <BrandLogo />
          </Link>
          <Link href="/login" className={styles.headerLink}>Log in</Link>
        </header>

        <main className={styles.main}>
          <p className={styles.eyebrow}>No sign-up. No credit card.</p>
          <h1 className={styles.title}>Click through a real booking office</h1>
          <p className={styles.lead}>
            Meet the <strong>Big Damn Example Band</strong>. The band, the venues and the people are made up, but
            every page works the way your account will. Open anything. Nothing you change is saved.
          </p>

          {current && !current.demo && (
            <p className={styles.signedIn} role="note">
              You&apos;re signed in{current.email ? ` as ${current.email}` : ''}. Opening the demo signs you out of
              your account in this browser. Your data isn&apos;t touched.
            </p>
          )}

          {error && <p className={styles.error} role="alert">{error}</p>}

          <div className={styles.doors}>
            {DOORS.map(d => (
              <section key={d.side} className={styles.door} aria-labelledby={`door-${d.side}`}>
                <h2 id={`door-${d.side}`} className={styles.doorTitle}>{d.title}</h2>
                <p className={styles.doorLead}>{d.lead}</p>
                <ul className={styles.doorList}>
                  {d.points.map(p => <li key={p}>{p}</li>)}
                </ul>
                <button
                  type="button"
                  className={styles.doorButton}
                  onClick={() => void open(d.side)}
                  disabled={busy !== null}
                  aria-busy={busy === d.side}
                >
                  {busy === d.side ? 'Opening the demo…' : d.side === 'leader' ? 'Open as band leader' : 'Open as band member'}
                </button>
              </section>
            ))}
          </div>

          <p className={styles.footerCta}>
            Ready to set up your own band? <Link href="/register">Start your free trial</Link>
          </p>
        </main>
      </div>
    </>
  );
}
