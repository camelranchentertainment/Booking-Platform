import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { supabase } from '../lib/supabase';
import ArtistSpotlight from '../components/public/ArtistSpotlight';
import BrandLogo from '../components/BrandLogo';
import SectionBackdrop from '../components/public/SectionBackdrop';
import { HOME_BACKDROPS } from '../lib/homeBackdrops';
import SeoHead from '../components/seo/SeoHead';
import { TRIAL_DAYS } from '../lib/bandPlan';
import { organizationJsonLd, softwareApplicationJsonLd, websiteJsonLd } from '../lib/seo/structuredData';

const GOLD   = '#E07820';
const CREAM  = '#EFE0BD';
const BG     = '#0D1B2A';
const DARK   = '#091725';
const BORDER = 'rgba(224,120,32,0.13)';

// Each label points at a real section id on this page. The old "How It Works"
// link targeted "#how it works", which matched no element.
const NAV_LINKS: { label: string; href: string }[] = [
  { label: 'AI Agent', href: '#ai-agent' },
  { label: 'Features', href: '#features' },
  { label: 'Pricing',  href: '#pricing' },
  { label: 'For Agents', href: '/booking-agents' },
  { label: 'Contact',  href: '#contact' },
];


/* ── Live demo button (nav) ───────────────────────────────── */
/* The no-sign-up demo is the strongest thing a visitor can do on this page,
   so it is a filled gold button with a "live" dot rather than a plain link,
   on desktop and on phones (where the other links hide behind the menu). */
function DemoNavButton({ compact = false, onClick }: { compact?: boolean; onClick?: () => void }) {
  return (
    <Link href="/demo" onClick={onClick} className="cr-demo-pill" style={{
      display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
      minHeight: 44, padding: compact ? '0 0.7rem' : '0 1.1rem',
      background: GOLD, color: BG, fontWeight: 800,
      fontSize: compact ? '0.64rem' : '0.72rem', letterSpacing: compact ? '0.12em' : '0.18em',
      textTransform: 'uppercase', textDecoration: 'none', whiteSpace: 'nowrap',
    }}>
      <span aria-hidden="true" className="cr-live-dot" />
      {compact ? 'Demo' : 'Live Demo'}
    </Link>
  );
}

/* ── Wordmark ─────────────────────────────────────────────── */
function Wordmark() {
  return <BrandLogo variant="banner" height={52} />;
}

/* ── Nav ──────────────────────────────────────────────────── */
function Nav() {
  const [open, setOpen] = useState(false);

  return (
    <nav className="cr-nav" style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '1.25rem 2rem',
      background: 'rgba(13,27,42,0.95)', backdropFilter: 'blur(8px)',
      borderBottom: `1px solid rgba(224,120,32,0.18)`,
    }}>
      <a href="#" style={{ textDecoration: 'none' }}><Wordmark /></a>

      {/* Desktop links */}
      <div className="cr-nav-desktop" style={{ display: 'flex', alignItems: 'center', gap: '2.5rem' }}>
        {NAV_LINKS.map(l => (
          <a key={l.href} href={l.href} style={{
            color: 'rgba(239,224,189,0.55)', fontSize: '0.72rem',
            letterSpacing: '0.22em', textTransform: 'uppercase',
            textDecoration: 'none', transition: 'color 0.2s',
          }}
            onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
            onMouseLeave={e => (e.currentTarget.style.color = 'rgba(239,224,189,0.55)')}
          >
            {l.label}
          </a>
        ))}
        <DemoNavButton />
        <Link href="/register" style={{
          color: GOLD, fontSize: '0.72rem', letterSpacing: '0.22em',
          textTransform: 'uppercase', textDecoration: 'none',
          padding: '0.45rem 1rem', border: `1px solid ${GOLD}`,
          transition: 'background 0.2s, color 0.2s',
        }}
          onMouseEnter={e => { e.currentTarget.style.background = GOLD; e.currentTarget.style.color = BG; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = GOLD; }}
        >
          Get Started
        </Link>
        <Link href="/login" style={{
          color: 'rgba(239,224,189,0.35)', fontSize: '0.68rem',
          letterSpacing: '0.2em', textTransform: 'uppercase', textDecoration: 'none',
        }}>
          Login
        </Link>
      </div>

      {/* Phones: the demo stays visible next to the menu button */}
      <div className="cr-hamburger" style={{ display: 'none', alignItems: 'center', gap: '0.5rem' }}>
        <DemoNavButton compact />
      <button
        onClick={() => setOpen(v => !v)}
        style={{ background: 'none', border: 'none', color: CREAM, cursor: 'pointer', padding: 0, minWidth: 44, minHeight: 44 }}
        aria-label="Toggle menu"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          {open
            ? <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>
            : <><line x1="3" y1="7" x2="21" y2="7" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="17" x2="21" y2="17" /></>
          }
        </svg>
      </button>
      </div>

      {/* Mobile dropdown */}
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0,
          background: BG, padding: '1.5rem 2rem',
          display: 'flex', flexDirection: 'column', gap: '1.5rem',
          borderTop: `1px solid rgba(224,120,32,0.15)`,
        }}>
          {NAV_LINKS.map(l => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} style={{
              color: 'rgba(239,224,189,0.55)', fontSize: '0.72rem',
              letterSpacing: '0.22em', textTransform: 'uppercase', textDecoration: 'none',
            }}>
              {l.label}
            </a>
          ))}
          <Link href="/login" onClick={() => setOpen(false)} style={{
            color: 'rgba(239,224,189,0.35)', fontSize: '0.68rem',
            letterSpacing: '0.2em', textTransform: 'uppercase', textDecoration: 'none',
          }}>
            Platform Login
          </Link>
        </div>
      )}
    </nav>
  );
}

/* ── For Booking Agents strip ──────────────────────────────── */
function AgentStrip() {
  return (
    <section aria-labelledby="agents-strip-h" style={{ borderTop: BORDER, background: BG }}>
      <div className="cr-hero-content" style={{ paddingTop: '3.5rem', paddingBottom: '3.5rem' }}>
        <div style={{
          maxWidth: '68rem', margin: '0 auto', display: 'flex', flexWrap: 'wrap',
          alignItems: 'center', justifyContent: 'space-between', gap: '1.5rem',
          border: '1px solid rgba(51,201,176,0.35)', borderLeft: '3px solid #33c9b0',
          background: 'rgba(51,201,176,0.05)', padding: '1.75rem 2rem',
        }}>
          <div style={{ maxWidth: '40rem' }}>
            <div style={{ color: '#33c9b0', letterSpacing: '0.4em', fontSize: '0.68rem', textTransform: 'uppercase', marginBottom: '0.6rem' }}>For booking agents</div>
            <h2 id="agents-strip-h" style={{
              fontFamily: 'var(--font-display)', fontWeight: 900, lineHeight: 1,
              textTransform: 'uppercase', margin: '0 0 0.6rem',
              fontSize: 'clamp(1.6rem,3.5vw,2.6rem)', color: CREAM,
            }}>
              Book more than one band?
            </h2>
            <p style={{ color: 'rgba(239,224,189,0.55)', fontSize: '0.92rem', lineHeight: 1.65, margin: 0 }}>
              The Booking Agent workspace puts every act you carry in one place: shows and holds, your venue book and contacts, and the commission each band owes you.
            </p>
          </div>
          <Link href="/booking-agents" style={{
            display: 'inline-block', padding: '0.9rem 2rem', background: '#33c9b0', color: BG,
            fontWeight: 700, letterSpacing: '0.2em', fontSize: '0.75rem', textTransform: 'uppercase',
            textDecoration: 'none', whiteSpace: 'nowrap',
          }}>
            Agent Workspace →
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ── Demo callout (right under the hero) ─────────────────── */
const DEMO_LEADER_POINTS = ['Tours and the venues you are pitching', 'Shows, deals and the calendar', 'Money by year and who gets paid'];
const DEMO_MEMBER_POINTS = ['My Shows and the calendar', 'Day sheet: times, address, who to call', 'My pay, show by show'];

function DemoCallout() {
  return (
    <section id="demo" aria-labelledby="demo-callout-h" style={{ borderTop: BORDER, background: BG }}>
      <div className="cr-hero-content" style={{ paddingTop: '3rem', paddingBottom: '3.5rem' }}>
        <div className="cr-demo-card" style={{
          maxWidth: '68rem', margin: '0 auto', position: 'relative',
          border: `2px solid ${GOLD}`,
          background: 'linear-gradient(135deg, rgba(224,120,32,0.18) 0%, rgba(224,120,32,0.05) 55%, rgba(9,23,37,0.6) 100%)',
          boxShadow: '0 0 0 6px rgba(224,120,32,0.08), 0 24px 60px rgba(0,0,0,0.35)',
          padding: 'clamp(1.75rem, 4vw, 3rem)',
        }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            background: GOLD, color: BG, fontWeight: 800,
            fontSize: '0.66rem', letterSpacing: '0.3em', textTransform: 'uppercase',
            padding: '0.4rem 0.8rem', marginBottom: '1.1rem',
          }}>
            <span aria-hidden="true" className="cr-live-dot" />
            Live demo · No sign-up
          </div>

          <h2 id="demo-callout-h" style={{ ...SECTION_H2, fontSize: 'clamp(2rem,5.5vw,4.25rem)', margin: '0 0 1rem' }}>
            Don&apos;t take our word for it.<br />
            <span style={{ color: GOLD }}>Click through a real band.</span>
          </h2>
          <p style={{ color: 'rgba(239,224,189,0.8)', fontSize: '1.05rem', lineHeight: 1.65, maxWidth: '44rem', margin: '0 0 2rem' }}>
            Meet the <strong style={{ color: CREAM }}>Big Damn Example Band</strong>: a full booking office with tours,
            shows, venues, pay and day sheets already filled in. Open any page and poke around. Nothing you change is saved.
          </p>

          <div className="cr-demo-doors">
            {[
              { title: 'As the band leader', points: DEMO_LEADER_POINTS, cta: 'Open as band leader' },
              { title: 'As a band member', points: DEMO_MEMBER_POINTS, cta: 'Open as band member' },
            ].map(d => (
              <div key={d.title} style={{ background: 'rgba(9,23,37,0.75)', border: '1px solid rgba(224,120,32,0.3)', padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column' }}>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 900, textTransform: 'uppercase', fontSize: '1.35rem', color: CREAM, marginBottom: '0.6rem' }}>
                  {d.title}
                </div>
                <ul style={{ margin: '0 0 1.25rem', paddingLeft: '1.1rem', color: 'rgba(239,224,189,0.75)', fontSize: '0.9rem', lineHeight: 1.75, flex: 1 }}>
                  {d.points.map(p => <li key={p}>{p}</li>)}
                </ul>
                <Link href="/demo" style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 48,
                  background: GOLD, color: BG, fontWeight: 800, letterSpacing: '0.18em',
                  fontSize: '0.78rem', textTransform: 'uppercase', textDecoration: 'none',
                }}>
                  {d.cta} →
                </Link>
              </div>
            ))}
          </div>

          <p style={{ margin: '1.25rem 0 0', color: 'rgba(239,224,189,0.6)', fontSize: '0.82rem', letterSpacing: '0.08em' }}>
            No sign-up · No credit card · Takes 30 seconds
          </p>
        </div>
      </div>
    </section>
  );
}

/* ── Hero ─────────────────────────────────────────────────── */
function Hero() {
  return (
    <section className="cr-has-backdrop" style={{ position: 'relative', background: BG, overflow: 'hidden' }}>
      {/* Right-side amphitheater photo — fills the space between the headline and the ghost "CR" */}
      <SectionBackdrop photo={HOME_BACKDROPS.hero} side="right" opacity={0.42} blur={2} eager />
      {/* Background concert photo — faded to match color palette */}
      <img
        src="https://images.unsplash.com/photo-1501386761578-eee87e8fc6b7?w=1920&q=80"
        alt=""
        aria-hidden
        onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
        style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%',
          objectFit: 'cover', objectPosition: 'center',
          opacity: 0.12, pointerEvents: 'none',
          filter: 'sepia(60%) saturate(60%)',
        }}
      />
      {/* Ghost "CR" */}
      <div style={{
        position: 'absolute', inset: 0, display: 'flex',
        alignItems: 'center', justifyContent: 'flex-end',
        paddingRight: '4rem', pointerEvents: 'none', overflow: 'hidden', opacity: 0.07,
      }}>
        <span style={{
          fontFamily: 'var(--font-display)', fontWeight: 900, color: CREAM,
          textTransform: 'uppercase', fontSize: '22vw', lineHeight: 0.85,
          letterSpacing: '-0.04em', whiteSpace: 'nowrap', userSelect: 'none',
        }}>
          CR
        </span>
      </div>

      <div className="cr-hero-content" style={{ position: 'relative', zIndex: 10 }}>
        <div style={{ maxWidth: '68rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '2rem' }}>
            <div style={{ height: 1, width: 48, background: GOLD }} />
            <span style={{
              color: GOLD, letterSpacing: '0.4em', fontSize: '0.68rem', textTransform: 'uppercase',
            }}>
              Spend less time booking and more time playing.
            </span>
          </div>

          <h1 style={{
            fontFamily: 'var(--font-display)', fontWeight: 900, lineHeight: 0.88,
            color: CREAM, textTransform: 'uppercase', margin: '0 0 2.5rem',
            fontSize: 'clamp(3rem,11vw,8.5rem)', letterSpacing: '-0.02em',
          }}>
            The business side, handled.<br />
            <span style={{ color: 'transparent', WebkitTextStroke: `1px ${GOLD}` }}>The art stays yours.</span>
          </h1>

          <div className="cr-hero-bottom">
            <div style={{ maxWidth: '28rem' }}>
              <p style={{ color: 'rgba(239,224,189,0.62)', fontSize: '0.95rem', lineHeight: 1.65, margin: '0 0 1.25rem' }}>
                Built to manage the business, so you can make the music. Camel Ranch Booking uses AI where it belongs: on the business side. It tracks venue outreach and replies, lines up tour dates, keeps the calendar straight, and gets day sheets and show details to the whole band. The songs, the sound and the stage are still yours.
              </p>
              <p style={{
                color: 'rgba(239,224,189,0.42)', fontSize: '0.82rem', lineHeight: 1.6, margin: 0,
                paddingLeft: '0.9rem', borderLeft: `2px solid ${GOLD}`,
              }}>
                I booked bands for years off spreadsheets, text threads and memory. I built Camel Ranch Booking to be the organized system I wish I&rsquo;d had.
                <span style={{ display: 'block', marginTop: '0.35rem', color: GOLD, fontSize: '0.72rem', letterSpacing: '0.18em', textTransform: 'uppercase' }}>
                  — Scott, founder
                </span>
              </p>
            </div>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <Link href="/register" style={{
                padding: '0.75rem 2rem', background: GOLD, color: BG,
                fontWeight: 700, letterSpacing: '0.22em', fontSize: '0.72rem',
                textTransform: 'uppercase', textDecoration: 'none',
                transition: 'background 0.2s',
              }}
                onMouseEnter={e => (e.currentTarget.style.background = CREAM)}
                onMouseLeave={e => (e.currentTarget.style.background = GOLD)}
              >
                Get Started Free
              </Link>
              {/* Sign-in stays in the nav; the hero's second door is the no-sign-up demo. */}
              <Link href="/demo" style={{
                padding: '0.75rem 2rem', color: CREAM,
                letterSpacing: '0.22em', fontSize: '0.72rem',
                textTransform: 'uppercase', textDecoration: 'none',
                border: `1px solid rgba(239,224,189,0.22)`, transition: 'border-color 0.2s, color 0.2s',
              }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = GOLD; e.currentTarget.style.color = GOLD; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(239,224,189,0.22)'; e.currentTarget.style.color = CREAM; }}
              >
                Try the Demo Band
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0, height: 1,
        background: `linear-gradient(90deg, transparent, ${GOLD}, transparent)`, opacity: 0.22,
      }} />
    </section>
  );
}

/* ── Section eyebrow (shared) ─────────────────────────────── */
function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
      <div style={{ height: 1, width: 48, background: GOLD }} />
      <span style={{ color: GOLD, letterSpacing: '0.4em', fontSize: '0.68rem', textTransform: 'uppercase' }}>
        {children}
      </span>
    </div>
  );
}

const SECTION_H2: React.CSSProperties = {
  fontFamily: 'var(--font-display)', fontWeight: 900,
  lineHeight: 1, textTransform: 'uppercase', margin: '0 0 0.75rem',
  fontSize: 'clamp(2rem,5vw,4rem)', letterSpacing: '-0.01em', color: CREAM,
};

/* ── The Problem ──────────────────────────────────────────── */
const PROBLEMS = [
  { title: 'The missed reply',          desc: 'A venue writes back, nobody sees it for a week, and the date goes to another act.' },
  { title: 'The double-booked weekend', desc: 'Two people work the same dates from different lists.' },
  { title: 'The show-day scramble',     desc: 'Everybody texts one person for the address and load-in time.' },
  { title: 'The tax-time shrug',        desc: 'Nobody can say what was agreed, what got paid, or what the tour cost.' },
];

function Problem() {
  return (
    <section id="problem" className="cr-has-backdrop" style={{ borderTop: BORDER, background: BG }}>
      <SectionBackdrop photo={HOME_BACKDROPS.problem} side="right" opacity={0.32} />
      <div className="cr-hero-content" style={{ paddingTop: '5rem', paddingBottom: '5rem' }}>
        <div style={{ maxWidth: '68rem', margin: '0 auto' }}>
          <Eyebrow>Sound Familiar?</Eyebrow>
          <h2 style={SECTION_H2}>Disorganization<br />Costs You Shows.</h2>
          <p style={{ color: 'rgba(239,224,189,0.45)', fontSize: '0.95rem', lineHeight: 1.7, maxWidth: '38rem', margin: '0 0 2.5rem' }}>
            Venue lists in a spreadsheet. Pitches buried in Gmail. Holds in a notes app. Set times in a group text. Payments in somebody&rsquo;s head. It works until it doesn&rsquo;t.
          </p>
          <div className="cr-features-grid">
            {PROBLEMS.map(p => (
              <div key={p.title} style={{ borderLeft: `2px solid ${GOLD}`, padding: '0.25rem 0 0.25rem 1.1rem' }}>
                <div style={{
                  fontFamily: 'var(--font-display)', fontSize: '1.3rem', letterSpacing: '0.03em',
                  color: CREAM, lineHeight: 1.05, marginBottom: '0.5rem',
                }}>
                  {p.title}
                </div>
                <p style={{ fontSize: '0.86rem', color: 'rgba(239,224,189,0.5)', lineHeight: 1.6, margin: 0 }}>{p.desc}</p>
              </div>
            ))}
          </div>
          <p style={{ color: CREAM, fontSize: '1rem', lineHeight: 1.6, margin: '2.75rem 0 0', maxWidth: '38rem' }}>
            Camel Ranch Booking puts all of it in one shared system your whole band works from.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ── AI Booking Agent ─────────────────────────────────────── */
const AGENT_EXAMPLES = [
  { say: 'What came in from venues this week?',                                  does: 'Sums up your replies and flags what needs an answer.' },
  { say: 'Find venues in Tulsa for mid-July.',                                   does: 'Pulls live-music venues in that city for you to add.' },
  { say: 'Add Omaha on the 10th and Des Moines on the 11th, load-in 5, set at 9.', does: 'Stages both shows on the tour with their times.' },
  { say: 'Email the Rusty Nail and confirm the 14th.',                           does: 'Writes the confirmation to the right contact.' },
  { say: 'Midtown paid us $800 tonight.',                                        does: 'Logs the payment as received on that show.' },
];

const AGENT_POINTS = [
  'Reads venue replies and proposes the calendar or payment update they call for.',
  'Catches duplicate shows and flags date conflicts.',
  'Won’t act on instructions hidden in an email, and warns you about anything that looks like phishing.',
  'Tells you when it doesn’t know something instead of guessing.',
];

function AgentSection() {
  return (
    <section id="ai-agent" className="cr-has-backdrop" style={{ borderTop: BORDER, background: DARK }}>
      <SectionBackdrop photo={HOME_BACKDROPS.agent} side="left" opacity={0.26} />
      <div className="cr-hero-content" style={{ paddingTop: '5rem', paddingBottom: '5rem' }}>
        <div style={{ maxWidth: '68rem', margin: '0 auto' }}>
          <Eyebrow>Your AI Booking Agent</Eyebrow>
          <h2 style={SECTION_H2}>
            Tell It What You Need.<br />
            <span style={{ color: 'transparent', WebkitTextStroke: `1px ${GOLD}` }}>Approve It. Done.</span>
          </h2>
          <p style={{ color: 'rgba(239,224,189,0.45)', fontSize: '0.95rem', lineHeight: 1.7, maxWidth: '38rem', margin: '0 0 2.5rem' }}>
            Every band admin gets an AI booking agent built into the dashboard. It knows your tours, shows, venues, inbox and money — and it does the work, not just the talking.
          </p>

          <div className="cr-agent-grid">
            {/* Example conversation */}
            <ul aria-label="Example requests to the AI booking agent" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {AGENT_EXAMPLES.map(ex => (
                <li key={ex.say} style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <div style={{
                    alignSelf: 'flex-start', maxWidth: '90%',
                    background: 'rgba(239,224,189,0.07)', border: '1px solid rgba(239,224,189,0.12)',
                    color: CREAM, fontSize: '0.88rem', lineHeight: 1.5,
                    padding: '0.6rem 0.9rem', borderRadius: '12px 12px 12px 2px',
                  }}>
                    &ldquo;{ex.say}&rdquo;
                  </div>
                  <div style={{
                    alignSelf: 'flex-end', maxWidth: '90%',
                    background: 'rgba(224,120,32,0.1)', border: `1px solid rgba(224,120,32,0.35)`,
                    color: 'rgba(239,224,189,0.78)', fontSize: '0.84rem', lineHeight: 1.5,
                    padding: '0.6rem 0.9rem', borderRadius: '12px 12px 2px 12px',
                  }}>
                    {ex.does}
                  </div>
                </li>
              ))}
            </ul>

            {/* Trust + supporting points */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
              <div style={{ border: `1px solid ${GOLD}`, borderTopWidth: 3, background: 'rgba(224,120,32,0.06)', padding: '1.5rem' }}>
                <div style={{
                  fontFamily: 'var(--font-display)', fontSize: '1.6rem', letterSpacing: '0.03em',
                  color: CREAM, lineHeight: 1, marginBottom: '0.6rem',
                }}>
                  Nothing happens until you approve it.
                </div>
                <p style={{ fontSize: '0.88rem', color: 'rgba(239,224,189,0.6)', lineHeight: 1.65, margin: 0 }}>
                  Every show, email and payment the agent proposes comes to you as a card — one click to approve, or change it first.
                </p>
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {AGENT_POINTS.map(pt => (
                  <li key={pt} style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
                    <span aria-hidden style={{ color: GOLD, fontSize: '0.75rem', marginTop: '0.2rem', flexShrink: 0 }}>✓</span>
                    <span style={{ fontSize: '0.88rem', color: 'rgba(239,224,189,0.6)', lineHeight: 1.55 }}>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Features ─────────────────────────────────────────────── */
const FEATURES = [
  {
    icon: '◈',
    title: 'Track Every Booking',
    sub: '9 pipeline stages',
    desc: 'From first pitch to final settlement, every show moves through a clear pipeline so nothing falls through the cracks.',
  },
  {
    icon: '♪',
    title: 'Keep Your Band in Sync',
    sub: 'Free member access',
    desc: 'Members see their load-in, set time, venue details and their own pay. No more group texts, no more "what time are we there?"',
  },
  {
    icon: '⟴',
    title: 'Build Your Tours',
    sub: 'Multi-city routing',
    desc: 'Plan whole runs with show dates, travel days, notes and a projected budget, all in one view.',
  },
  {
    icon: '✉',
    title: 'Advance Like a Pro',
    sub: 'Show-day ready',
    desc: 'Venue contacts, deal notes, hospitality and stage details, stored and ready when show day arrives.',
  },
  {
    icon: '⌖',
    title: 'Find Your Next Room',
    sub: 'Venue discovery',
    desc: 'Search any city for live-music venues and build a database of contacts and history with every room.',
  },
  {
    icon: '➚',
    title: 'Pitch at Scale',
    sub: 'Gmail outreach',
    desc: 'Send from your own Gmail with AI-drafted pitches, follow-up templates and bulk sends to a whole tour. Replies sync back in.',
  },
  {
    icon: '▦',
    title: 'Your Schedule, Everywhere',
    sub: 'Calendar sync',
    desc: 'Shows sync to Google Calendar, and a subscribe link works in Apple, Outlook or any calendar app.',
  },
  {
    icon: '$',
    title: 'Know Your Numbers',
    sub: 'Financials',
    desc: 'Agreed fees, money received and road expenses by show, tour and year, ready for tax season.',
  },
];

function Features() {
  return (
    <section id="features" className="cr-has-backdrop" style={{ borderTop: BORDER, background: DARK }}>
      <SectionBackdrop photo={HOME_BACKDROPS.features} side="right" opacity={0.32} />
      <div className="cr-hero-content" style={{ paddingBottom: '1rem', paddingTop: '5rem' }}>
        <div style={{ maxWidth: '68rem', margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
            <div style={{ height: 1, width: 48, background: GOLD }} />
            <span style={{ color: GOLD, letterSpacing: '0.4em', fontSize: '0.68rem', textTransform: 'uppercase' }}>
              The Platform
            </span>
          </div>
          <h2 style={{
            fontFamily: 'var(--font-display)', fontWeight: 900,
            lineHeight: 1, textTransform: 'uppercase', margin: '0 0 0.75rem',
            fontSize: 'clamp(2rem,5vw,4rem)', letterSpacing: '-0.01em', color: CREAM,
          }}>
            Everything You Need<br />To Run Your Career.
          </h2>
          <p style={{ color: 'rgba(239,224,189,0.38)', fontSize: '0.88rem', lineHeight: 1.65, maxWidth: '32rem', margin: 0 }}>
            Built for working musicians — not spreadsheets, not email chains, not sticky notes.
          </p>
        </div>
      </div>

      <div className="cr-hero-content" style={{ paddingTop: '2.5rem', paddingBottom: '5rem' }}>
        <div className="cr-features-grid" style={{ maxWidth: '68rem', margin: '0 auto' }}>
          {FEATURES.map(f => (
            <div key={f.title} style={{
              borderTop: `2px solid ${GOLD}`,
              border: `1px solid rgba(224,120,32,0.15)`,
              borderTopWidth: 2,
              borderTopColor: GOLD,
              padding: '2rem',
              background: BG,
            }}>
              <div style={{
                fontFamily: 'var(--font-display)', fontSize: '1.75rem',
                color: GOLD, marginBottom: '1rem', lineHeight: 1,
              }}>
                {f.icon}
              </div>
              <div style={{
                fontFamily: 'var(--font-display)', fontSize: '1.4rem',
                letterSpacing: '0.03em', color: CREAM, lineHeight: 1, marginBottom: '0.3rem',
              }}>
                {f.title}
              </div>
              <div style={{
                fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.14em',
                textTransform: 'uppercase', color: GOLD, marginBottom: '0.85rem',
              }}>
                {f.sub}
              </div>
              <p style={{ fontSize: '0.88rem', color: 'rgba(239,224,189,0.55)', lineHeight: 1.65, margin: 0 }}>
                {f.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Pricing ──────────────────────────────────────────────── */
type PricingTier = {
  id: string; label: string; price: string; period: string;
  desc: string; color: string; role: string; recommended: boolean;
  features: string[]; note?: string;
  /** Overrides the default /register?role=… sign-up link */
  href?: string;
  /** Overrides the default button label */
  cta?: string;
};
const PRICING_TIERS: PricingTier[] = [
  {
    id: 'band_admin',
    label: 'Band Admin',
    price: '$18',
    period: '/month',
    desc: 'For independent bands and touring artists of any genre',
    color: GOLD,
    role: 'band_admin',
    recommended: true,
    features: [
      'AI booking agent',
      'Tour planning and management',
      'Venue discovery and database',
      'AI email outreach campaigns',
      'Booking pipeline management',
      'Calendar sync and iCal subscribe link',
      'Financial tracking and history',
      'Band member management',
      'Social posts and show posters',
      'Import your past shows',
      'Show Day View for your crew',
    ],
  },
  {
    id: 'member',
    label: 'Member',
    price: 'Free',
    period: 'forever',
    desc: 'For band members and crew',
    color: '#94a3b8',
    role: 'member',
    recommended: false,
    features: [
      'Tour Day View',
      'Show schedule and details',
      'Load-in and logistics info',
      'Band calendar access',
    ],
    note: 'Invited by your band manager',
  },
  {
    id: 'booking_agent',
    label: 'Booking Agent',
    price: '$35',
    period: '/month',
    desc: 'For independent agents who book several bands',
    color: '#33c9b0',
    role: 'booking_agent',
    recommended: false,
    features: [
      'Every band you carry in one workspace',
      'This weekend across all your acts',
      'Your own venue book and private contacts',
      'Commission tracking per band',
      'Bands don\'t need their own account',
    ],
    note: '20+ bands $45/mo · 50+ custom',
    href: '/booking-agents',
    cta: 'See Agent Workspace',
  },
];

function Pricing() {
  return (
    <section id="pricing" className="cr-has-backdrop" style={{ borderTop: BORDER, background: DARK }}>
      <SectionBackdrop photo={HOME_BACKDROPS.pricing} side="right" opacity={0.34} />
      <div className="cr-hero-content" style={{ paddingTop: '5rem', paddingBottom: '1.5rem' }}>
        <div style={{ maxWidth: '68rem', margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
            <div style={{ height: 1, width: 48, background: GOLD }} />
            <span style={{ color: GOLD, letterSpacing: '0.4em', fontSize: '0.68rem', textTransform: 'uppercase' }}>Pricing</span>
          </div>
          <h2 style={{
            fontFamily: 'var(--font-display)', fontWeight: 900,
            lineHeight: 1, textTransform: 'uppercase', margin: '0 0 0.75rem',
            fontSize: 'clamp(2rem,5vw,4rem)', letterSpacing: '-0.01em', color: CREAM,
          }}>
            Simple, Honest Pricing.
          </h2>
          <p style={{ color: 'rgba(239,224,189,0.38)', fontSize: '0.88rem', lineHeight: 1.65, maxWidth: '32rem', margin: '0 0 0.5rem' }}>
            14-day free trial on paid plans. No credit card required to start.
          </p>
        </div>
      </div>

      <div className="cr-hero-content" style={{ paddingTop: '2rem', paddingBottom: '5rem' }}>
        <div style={{ maxWidth: '68rem', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '1rem' }}>
          {PRICING_TIERS.map(tier => (
            <div key={tier.id} style={{
              border: `1px solid ${tier.recommended ? tier.color : 'rgba(224,120,32,0.15)'}`,
              borderTop: `3px solid ${tier.color}`,
              background: tier.recommended ? `${tier.color}0a` : BG,
              padding: '1.75rem 1.5rem',
              position: 'relative',
              display: 'flex', flexDirection: 'column',
            }}>
              {tier.recommended && (
                <div style={{
                  position: 'absolute', top: -1, right: '1rem',
                  background: tier.color, color: BG,
                  fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 700,
                  letterSpacing: '0.18em', textTransform: 'uppercase',
                  padding: '0.2rem 0.6rem',
                }}>
                  Most Popular
                </div>
              )}
              <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.22em', textTransform: 'uppercase', color: tier.color, marginBottom: '0.5rem' }}>
                {tier.label}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem', marginBottom: '0.35rem' }}>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: '2.8rem', color: CREAM, lineHeight: 1 }}>{tier.price}</span>
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'rgba(239,224,189,0.4)' }}>{tier.period}</span>
              </div>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'rgba(239,224,189,0.45)', marginBottom: '1.25rem', lineHeight: 1.5 }}>
                {tier.desc}
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
                {tier.features.map(f => (
                  <div key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <span style={{ color: tier.color, fontSize: '0.7rem', marginTop: '0.1rem', flexShrink: 0 }}>✓</span>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'rgba(239,224,189,0.6)', lineHeight: 1.45 }}>{f}</span>
                  </div>
                ))}
              </div>
              {tier.note && (
                <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'rgba(239,224,189,0.35)', textAlign: 'center', marginBottom: '0.75rem', fontStyle: 'italic' }}>
                  {tier.note}
                </div>
              )}
              <Link href={tier.href ?? `/register?role=${tier.role}`} style={{
                display: 'block', textAlign: 'center',
                padding: '0.75rem 1rem',
                background: tier.recommended ? tier.color : 'transparent',
                color: tier.recommended ? BG : tier.color,
                border: `1px solid ${tier.color}`,
                fontFamily: 'var(--font-body)', fontWeight: 700,
                fontSize: '0.72rem', letterSpacing: '0.18em', textTransform: 'uppercase',
                textDecoration: 'none', transition: 'background 0.2s, color 0.2s',
              }}
                onMouseEnter={e => { (e.currentTarget as HTMLAnchorElement).style.background = tier.color; (e.currentTarget as HTMLAnchorElement).style.color = BG; }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLAnchorElement).style.background = tier.recommended ? tier.color : 'transparent';
                  (e.currentTarget as HTMLAnchorElement).style.color = tier.recommended ? BG : tier.color;
                }}
              >
                {tier.cta ?? (tier.price === 'Free' ? 'Join Your Band' : 'Start Free Trial')}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Sign-Up CTA ──────────────────────────────────────────── */
function SignUpCTA() {
  return (
    <section className="cr-has-backdrop" style={{
      position: 'relative', background: DARK,
      borderTop: BORDER, overflow: 'hidden',
    }}>
      <SectionBackdrop photo={HOME_BACKDROPS.signup} side="center" opacity={0.38} />
      <div className="cr-hero-content" style={{ paddingTop: '6rem', paddingBottom: '6rem' }}>
        <div style={{ maxWidth: '52rem', margin: '0 auto', textAlign: 'center', position: 'relative', zIndex: 1 }}>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', marginBottom: '2rem' }}>
            <div style={{ height: 1, width: 48, background: GOLD }} />
            <span style={{ color: GOLD, letterSpacing: '0.4em', fontSize: '0.68rem', textTransform: 'uppercase' }}>
              Get Started
            </span>
            <div style={{ height: 1, width: 48, background: GOLD }} />
          </div>

          <h2 style={{
            fontFamily: 'var(--font-display)', fontWeight: 900, lineHeight: 0.9,
            textTransform: 'uppercase', margin: '0 0 1.5rem',
            fontSize: 'clamp(2.5rem,7vw,5.5rem)', letterSpacing: '-0.02em',
          }}>
            <span style={{ color: CREAM }}>Stop Losing Gigs<br />To </span>
            <span style={{ color: 'transparent', WebkitTextStroke: `1px ${GOLD}` }}>Disorganization.</span>
          </h2>

          <p style={{
            color: 'rgba(239,224,189,0.45)', fontSize: '1rem',
            lineHeight: 1.7, maxWidth: '34rem', margin: '0 auto 2.5rem',
          }}>
            Set up your band in minutes: connect Gmail and your calendar, bring in your past shows, and invite the band. Free to start — no credit card.
          </p>

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href="/register" style={{
              display: 'inline-block', padding: '0.9rem 2.5rem',
              background: GOLD, color: BG, fontWeight: 700,
              letterSpacing: '0.22em', fontSize: '0.78rem', textTransform: 'uppercase',
              textDecoration: 'none', transition: 'background 0.2s',
            }}
              onMouseEnter={e => (e.currentTarget.style.background = CREAM)}
              onMouseLeave={e => (e.currentTarget.style.background = GOLD)}
            >
              Create Free Account
            </Link>
            <Link href="/login" style={{
              display: 'inline-block', padding: '0.9rem 2.5rem',
              color: CREAM, letterSpacing: '0.22em', fontSize: '0.78rem',
              textTransform: 'uppercase', textDecoration: 'none',
              border: `1px solid rgba(239,224,189,0.22)`, transition: 'border-color 0.2s, color 0.2s',
            }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = GOLD; e.currentTarget.style.color = GOLD; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(239,224,189,0.22)'; e.currentTarget.style.color = CREAM; }}
            >
              Already Have an Account
            </Link>
          </div>

          <p style={{
            marginTop: '2rem', color: 'rgba(239,224,189,0.22)',
            fontSize: '0.72rem', letterSpacing: '0.1em',
          }}>
            No credit card required · Free forever for band members
          </p>

        </div>
      </div>
    </section>
  );
}

/* ── Booking Form ─────────────────────────────────────────── */
type FormState = { name: string; email: string; venue: string; date: string; artist: string; notes: string };

function BookingForm() {
  const [form, setForm]     = useState<FormState>({ name: '', email: '', venue: '', date: '', artist: '', notes: '' });
  const [sent, setSent]     = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr]       = useState('');

  const handle = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSending(true);
    try {
      const res = await fetch('/api/public/booking-inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error || 'Failed to send. Please try again.'); return; }
      setSent(true);
    } catch {
      setErr('Network error. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%', background: 'transparent', color: CREAM,
    fontSize: '0.88rem', padding: '0.75rem 0',
    border: 'none', borderBottom: `1px solid rgba(239,224,189,0.14)`,
    outline: 'none', fontFamily: 'var(--font-body)',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block', color: 'rgba(239,224,189,0.28)',
    fontSize: '0.68rem', letterSpacing: '0.3em', textTransform: 'uppercase', marginBottom: '0.5rem',
  };

  const focusGold  = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    (e.currentTarget.style.borderBottomColor = GOLD);
  const blurNormal = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    (e.currentTarget.style.borderBottomColor = 'rgba(239,224,189,0.14)');

  const INFO_ROWS = [
    ['Response',    'Within 48 hours'],
    ['Availability','Year-round booking'],
    ['Formats',     'Full band · Duo/Trio · Acoustic'],
  ];

  return (
    <section id="booking" style={{
      background: DARK, padding: '3.5rem 2rem',
      borderTop: BORDER,
    }}>
      <div style={{ maxWidth: '72rem', margin: '0 auto' }}>
        <div className="cr-booking-grid">

          {/* Left — copy */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '2rem' }}>
              <div style={{ height: 1, width: 48, background: GOLD }} />
              <span style={{ color: GOLD, letterSpacing: '0.4em', fontSize: '0.68rem', textTransform: 'uppercase' }}>
                Book an Act
              </span>
            </div>

            <h2 style={{
              fontFamily: 'var(--font-display)', fontWeight: 900,
              lineHeight: 0.92, textTransform: 'uppercase', margin: '0 0 1.25rem',
              fontSize: 'clamp(1.75rem,4vw,3rem)', letterSpacing: '-0.01em',
            }}>
              <span style={{ color: CREAM }}>Let&rsquo;s Talk </span>
              <span style={{ color: 'transparent', WebkitTextStroke: `1px ${GOLD}` }}>Business</span>
            </h2>

            <p style={{ color: 'rgba(239,224,189,0.4)', fontSize: '0.88rem', lineHeight: 1.65, maxWidth: '20rem', marginBottom: '2.5rem' }}>
              All inquiries are reviewed within 48 hours. We work to find the right fit for both artist and venue.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {INFO_ROWS.map(([k, v]) => (
                <div key={k} style={{
                  display: 'flex', gap: '1.5rem', alignItems: 'baseline',
                  paddingBottom: '1rem', borderBottom: `1px solid rgba(239,224,189,0.07)`,
                }}>
                  <span style={{ color: 'rgba(239,224,189,0.25)', letterSpacing: '0.3em', fontSize: '0.68rem', textTransform: 'uppercase', width: '6rem', flexShrink: 0 }}>{k}</span>
                  <span style={{ color: 'rgba(239,224,189,0.55)', fontSize: '0.88rem' }}>{v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right — form */}
          <div>
            {sent ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', paddingTop: '1rem' }}>
                <div style={{ width: 48, height: 1, background: GOLD }} />
                <h3 style={{
                  fontFamily: 'var(--font-display)', fontWeight: 900,
                  color: CREAM, fontSize: '2rem', textTransform: 'uppercase', letterSpacing: '-0.01em',
                }}>
                  Inquiry Received
                </h3>
                <p style={{ color: 'rgba(239,224,189,0.42)', fontSize: '0.88rem', lineHeight: 1.65 }}>
                  We&rsquo;ll be in touch within 48 hours. Thanks for reaching out to Camel Ranch Booking.
                </p>
                <button onClick={() => setSent(false)} style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: GOLD, letterSpacing: '0.25em', fontSize: '0.72rem',
                  textTransform: 'uppercase', padding: 0, textAlign: 'left',
                }}>
                  Submit Another →
                </button>
              </div>
            ) : (
              <form onSubmit={submit}>
                {([
                  { name: 'name',  label: 'Your Name',      type: 'text',  ph: 'Full Name' },
                  { name: 'email', label: 'Email Address',  type: 'email', ph: 'email@venue.com' },
                  { name: 'venue', label: 'Venue / Event',  type: 'text',  ph: 'Venue name & location' },
                  { name: 'date',  label: 'Proposed Date',  type: 'text',  ph: 'MM/DD/YYYY or flexible' },
                ] as const).map(f => (
                  <div key={f.name} style={{ marginBottom: '1.75rem' }}>
                    <label style={labelStyle}>{f.label}</label>
                    <input
                      name={f.name} type={f.type} placeholder={f.ph}
                      value={form[f.name]} onChange={handle} required
                      style={{ ...inputStyle }}
                      onFocus={focusGold} onBlur={blurNormal}
                    />
                  </div>
                ))}

                <div style={{ marginBottom: '1.75rem' }}>
                  <label style={labelStyle}>Artist</label>
                  <select name="artist" value={form.artist} onChange={handle} required
                    style={{ ...inputStyle, background: BG, cursor: 'pointer' } as React.CSSProperties}
                    onFocus={focusGold} onBlur={blurNormal}
                  >
                    <option value="" disabled>Select an artist…</option>
                    <option value="open">Open to Discussion</option>
                  </select>
                </div>

                <div style={{ marginBottom: '1.75rem' }}>
                  <label style={labelStyle}>Additional Notes</label>
                  <textarea name="notes" value={form.notes} onChange={handle} rows={3}
                    placeholder="Capacity, event type, any other details…"
                    style={{ ...inputStyle } as React.CSSProperties}
                    onFocus={focusGold} onBlur={blurNormal}
                  />
                </div>

                {err && <div style={{ color: '#f87171', fontSize: '0.82rem', marginBottom: '1rem' }}>{err}</div>}

                <button type="submit" disabled={sending} style={{
                  width: '100%', padding: '1rem', background: sending ? 'rgba(224,120,32,0.5)' : GOLD,
                  color: BG, fontSize: '0.72rem', fontWeight: 700,
                  letterSpacing: '0.3em', textTransform: 'uppercase',
                  border: 'none', cursor: sending ? 'wait' : 'pointer',
                  fontFamily: 'var(--font-body)', transition: 'background 0.2s',
                }}>
                  {sending ? 'Sending…' : 'Submit Inquiry'}
                </button>
              </form>
            )}
          </div>

        </div>
      </div>
    </section>
  );
}

/* ── Footer ───────────────────────────────────────────────── */
function Footer() {
  return (
    <footer id="contact" style={{
      background: '#060F1A', padding: '2.5rem 2rem',
      borderTop: BORDER,
    }}>
      <div style={{ maxWidth: '72rem', margin: '0 auto' }}>
        <div className="cr-footer-grid" style={{ marginBottom: '2rem' }}>
          <div>
            <div style={{ color: 'rgba(239,224,189,0.22)', fontSize: '0.68rem', letterSpacing: '0.3em', textTransform: 'uppercase', marginBottom: '1rem' }}>Agency</div>
            <Wordmark />
          </div>
          <div>
            <div style={{ color: 'rgba(239,224,189,0.22)', fontSize: '0.68rem', letterSpacing: '0.3em', textTransform: 'uppercase', marginBottom: '1rem' }}>Contact</div>
            <a href="mailto:scott@camelranchbooking.com" style={{
              color: 'rgba(239,224,189,0.52)', fontSize: '0.88rem',
              textDecoration: 'none', display: 'block', marginBottom: '0.5rem',
              transition: 'color 0.2s',
            }}
              onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(239,224,189,0.52)')}
            >
              scott@camelranchbooking.com
            </a>
          </div>
          <div>
            <div style={{ color: 'rgba(239,224,189,0.22)', fontSize: '0.68rem', letterSpacing: '0.3em', textTransform: 'uppercase', marginBottom: '1rem' }}>Platform</div>
            <Link href="/register" style={{
              color: GOLD, fontSize: '0.88rem', textDecoration: 'none',
              display: 'block', marginBottom: '0.5rem', transition: 'color 0.2s',
            }}
              onMouseEnter={e => (e.currentTarget.style.color = CREAM)}
              onMouseLeave={e => (e.currentTarget.style.color = GOLD)}
            >
              Create Free Account →
            </Link>
            <Link href="/booking-agents" style={{
              color: 'rgba(239,224,189,0.52)', fontSize: '0.82rem',
              textDecoration: 'none', display: 'block', marginBottom: '0.5rem', transition: 'color 0.2s',
            }}
              onMouseEnter={e => (e.currentTarget.style.color = CREAM)}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(239,224,189,0.52)')}
            >
              For Booking Agents
            </Link>
            <Link href="/faq" style={{
              color: 'rgba(239,224,189,0.52)', fontSize: '0.82rem',
              textDecoration: 'none', display: 'block', marginBottom: '0.5rem', transition: 'color 0.2s',
            }}
              onMouseEnter={e => (e.currentTarget.style.color = CREAM)}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(239,224,189,0.52)')}
            >
              FAQ
            </Link>
            <Link href="/login" style={{
              color: 'rgba(239,224,189,0.35)', fontSize: '0.82rem',
              textDecoration: 'none', transition: 'color 0.2s',
            }}
              onMouseEnter={e => (e.currentTarget.style.color = CREAM)}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(239,224,189,0.35)')}
            >
              Sign In
            </Link>
          </div>
        </div>

        <div style={{ height: 1, background: 'rgba(239,224,189,0.06)', marginBottom: '2rem' }} />

        <div className="cr-footer-bottom">
          <div style={{ color: 'rgba(239,224,189,0.18)', fontSize: '0.68rem', letterSpacing: '0.3em', textTransform: 'uppercase' }}>
            © {new Date().getFullYear()} Camel Ranch Entertainment · All Rights Reserved
          </div>
          <div style={{ color: 'rgba(239,224,189,0.18)', fontSize: '0.68rem', letterSpacing: '0.3em', textTransform: 'uppercase' }}>
            {/* Legal links: required by the app stores; text colour meets 4.5:1 on the footer background */}
            <Link href="/privacy" style={{ color: 'rgba(239,224,189,0.6)', textDecoration: 'none', display: 'inline-block', padding: '0.75rem 0' }}>
              Privacy
            </Link>
            {' · '}
            <Link href="/delete-account" style={{ color: 'rgba(239,224,189,0.6)', textDecoration: 'none', display: 'inline-block', padding: '0.75rem 0' }}>
              Delete Account
            </Link>
            {' · '}camelranchbooking.com
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ── Page ─────────────────────────────────────────────────── */
export default function Home() {
  const router = useRouter();

  // Redirect logged-in users — runs after render, never blocks the page
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const user = session?.user;
      if (!user) return;
      supabase.from('profiles').select('role').eq('id', user.id).maybeSingle().then(({ data }) => {
        const role = data?.role || 'band_admin';
        if (role === 'superadmin') router.replace('/admin');
        else if (role === 'band_admin') router.replace('/band');
        else router.replace('/member');
      });
    }).catch(() => {});
  }, []); // eslint-disable-line

  return (
    <>
      <SeoHead
        title="Band Booking Software for Independent Artists"
        description={`The business side, handled. The art stays yours. Booking and tour management software for independent bands, with AI that handles the busywork. ${TRIAL_DAYS}-day free trial.`}
        path="/"
        jsonLd={[organizationJsonLd(), websiteJsonLd(), softwareApplicationJsonLd()]}
      />
      <style>{`
        /* Live demo: pulsing dot, two-door grid, focus rings */
        .cr-live-dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: ${BG}; position: relative; flex: none;
        }
        .cr-live-dot::after {
          content: ''; position: absolute; inset: 0; border-radius: 50%;
          background: inherit; animation: cr-live-pulse 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
        }
        @keyframes cr-live-pulse {
          0%   { transform: scale(1);   opacity: 0.7; }
          100% { transform: scale(2.6); opacity: 0; }
        }
        .cr-demo-doors { display: grid; grid-template-columns: 1fr; gap: 1rem; }
        @media (min-width: 768px) { .cr-demo-doors { grid-template-columns: 1fr 1fr; gap: 1.25rem; } }
        .cr-demo-pill:focus-visible, .cr-demo-card a:focus-visible { outline: 3px solid ${CREAM}; outline-offset: 3px; }
        .cr-demo-pill:hover { filter: brightness(1.08); }
        @media (prefers-reduced-motion: reduce) { .cr-live-dot::after { animation: none; } }
        /* Small phones: room for logo + Demo + menu button in the fixed nav */
        @media (max-width: 400px) {
          .cr-nav { padding: 1rem 0.75rem !important; }
          .cr-nav > a img { height: 40px !important; width: auto !important; }
        }

        /* Responsive helpers */
        .cr-nav-desktop { display: none !important; }
        .cr-hamburger   { display: flex !important; }

        .cr-hero-content {
          padding: 5rem 1.5rem 3rem;
        }
        .cr-hero-bottom {
          display: flex;
          flex-direction: column;
          gap: 2rem;
        }
        .cr-features-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 1rem;
        }
        .cr-booking-grid {
          display: grid;
          gap: 4rem;
        }
        .cr-agent-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 2.5rem;
        }
        /* Section background photos (components/public/SectionBackdrop.tsx).
           The photo sits under everything else in the section. */
        .cr-has-backdrop { position: relative; overflow: hidden; isolation: isolate; }
        .cr-has-backdrop > :not(.cr-backdrop) { position: relative; z-index: 1; }
        .cr-backdrop {
          position: absolute; inset: 0; z-index: 0; pointer-events: none;
          /* Phones: text runs full-width over the photo, so fade it further. */
          opacity: calc(var(--cr-bd-opacity, 0.2) * 0.7);
        }
        .cr-backdrop-img {
          position: absolute; inset: 0; width: 100%; height: 100%;
          object-fit: cover;
          /* Warm, muted treatment so every photo sits in the navy/orange palette. */
          filter: grayscale(30%) sepia(35%) saturate(90%) contrast(1.05);
        }
        @media (prefers-contrast: more) {
          .cr-backdrop { display: none; }
        }
        html { scroll-padding-top: 6rem; } /* keep anchored sections clear of the fixed nav */
        .cr-footer-grid {
          display: grid;
          gap: 2.5rem;
        }
        .cr-footer-bottom {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        @media (min-width: 768px) {
          .cr-nav-desktop { display: flex !important; }
          .cr-hamburger   { display: none !important; }

          .cr-hero-content { padding: 5.5rem 4rem 3rem; }
          .cr-hero-bottom  { flex-direction: row; align-items: flex-end; justify-content: space-between; }

          .cr-features-grid { grid-template-columns: repeat(2, 1fr); }
          .cr-backdrop     { opacity: var(--cr-bd-opacity, 0.2); }
          .cr-agent-grid   { grid-template-columns: 1.15fr 1fr; gap: 3.5rem; align-items: start; }
          .cr-booking-grid { grid-template-columns: 1fr 1fr; gap: 5rem; }
          .cr-footer-grid  { grid-template-columns: repeat(3, 1fr); }
          .cr-footer-bottom { flex-direction: row; justify-content: space-between; align-items: center; }
        }

        @media (min-width: 1024px) {
          .cr-hero-content { padding: 2rem 6rem 5rem; padding-top: 7rem; }
          .cr-features-grid { grid-template-columns: repeat(4, 1fr); }
        }
      `}</style>

      <div style={{ minHeight: '100vh', background: BG, color: CREAM, fontFamily: 'var(--font-body)' }}>
        <Nav />
        <Hero />
        <DemoCallout />
        <Problem />
        <AgentSection />
        <Features />

        {/* Artist success stories */}
        <section id="artists" className="cr-has-backdrop" style={{ borderTop: BORDER, background: BG }}>
          <SectionBackdrop photo={HOME_BACKDROPS.artists} side="right" opacity={0.34} />
          <div className="cr-hero-content" style={{ paddingBottom: '1.5rem', paddingTop: '3.5rem' }}>
            <div style={{ maxWidth: '68rem', margin: '0 auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
                <div style={{ height: 1, width: 48, background: GOLD }} />
                <span style={{ color: GOLD, letterSpacing: '0.4em', fontSize: '0.68rem', textTransform: 'uppercase' }}>Real Results</span>
              </div>
              <h2 style={{
                fontFamily: 'var(--font-display)', fontWeight: 900,
                lineHeight: 1, textTransform: 'uppercase', margin: '0 0 0.75rem',
                fontSize: 'clamp(2rem,5vw,4rem)', letterSpacing: '-0.01em', color: CREAM,
              }}>
                Artists Growing<br />With This Platform
              </h2>
              <p style={{ color: 'rgba(239,224,189,0.38)', fontSize: '0.88rem', lineHeight: 1.65, maxWidth: '32rem', margin: 0 }}>
                These acts use Camel Ranch Booking to track every show, keep their band informed, and build their careers — one confirmed date at a time.
              </p>
            </div>
          </div>
          <ArtistSpotlight />
        </section>

        <AgentStrip />
        <Pricing />
        <SignUpCTA />
        <Footer />
      </div>
    </>
  );
}
