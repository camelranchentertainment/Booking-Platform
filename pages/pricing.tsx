import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../lib/supabase';
import SeoHead from '../components/seo/SeoHead';
import { BAND_ADMIN_MONTHLY_USD, TRIAL_DAYS } from '../lib/bandPlan';
import { softwareApplicationJsonLd } from '../lib/seo/structuredData';

type Plan = 'band_admin';

const GOLD = '#E07820';

const PLANS = [
  {
    id:       'band_admin' as Plan,
    name:     'Band Admin',
    price:    '$18',
    period:   '/ month',
    color:    GOLD,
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
    cta:      'Start 14-Day Free Trial',
    noBtn:    false,
    featured: true,
  },
  {
    id:       'member' as const,
    name:     'Band Member',
    price:    'Free',
    period:   '',
    color:    '#94a3b8',
    features: [
      'Tour Day View',
      'Show schedule and details',
      'Load-in and logistics info',
      'Band calendar access',
    ],
    cta:   'Join via invite',
    noBtn: true,
  },
];

export default function PricingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState<Plan | null>(null);
  const [isAuthed, setIsAuthed] = useState(false);
  const [trialMessage, setTrialMessage] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [signedInAs, setSignedInAs] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setIsAuthed(!!session?.user);
      setSignedInAs(session?.user?.email ?? null);
    });
    if (router.query.trial === 'expired') {
      setTrialMessage('Your 14-day trial has ended. Choose a plan to continue.');
    }
  }, [router.query.trial]);

  const subscribe = async (tier: Plan) => {
    setLoading(tier);
    setCheckoutError('');
    try {
      if (!isAuthed) {
        router.push(`/register?role=band_admin`);
        return;
      }
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      const res = await fetch('/api/stripe/checkout', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ tier }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) { window.location.href = data.url; return; }
      setCheckoutError(data.error || 'Checkout is unavailable right now. Please try again in a moment.');
    } catch {
      setCheckoutError('We couldn’t reach checkout. Check your connection and try again.');
    } finally {
      setLoading(null);
    }
  };

  // A lapsed account is sent here from every other page, so this page must
  // always offer a way out: without it the browser is stuck on this account.
  const signOut = async (): Promise<void> => {
    setSigningOut(true);
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('[pricing] sign out failed', { message: error.message });
      setSigningOut(false);
      setCheckoutError('Couldn’t sign out. Try again.');
      return;
    }
    router.replace('/login');
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '4rem 1rem' }}>
      <SeoHead
        title="Pricing for Band Booking Software"
        description={`Camel Ranch Booking pricing: $${BAND_ADMIN_MONTHLY_USD} a month for the whole band with a ${TRIAL_DAYS}-day free trial and no credit card to start. Band members and crew are free.`}
        path="/pricing"
        jsonLd={[softwareApplicationJsonLd()]}
      />

      {isAuthed && (
        <div style={{ width: '100%', maxWidth: 960, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginTop: '-2.5rem', marginBottom: '1.5rem' }}>
          {signedInAs && (
            <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-body)', fontSize: '0.8rem', fontWeight: 600 }}>
              Signed in as {signedInAs}
            </span>
          )}
          <button type="button" className="btn btn-secondary btn-sm" style={{ minHeight: 44 }} onClick={() => void signOut()}
            disabled={signingOut} aria-busy={signingOut}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      )}

      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', letterSpacing: '0.3em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: '0.75rem' }}>
          Camel Ranch Booking
        </div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '2.4rem', color: 'var(--text-primary)', margin: '0 0 0.75rem' }}>
          Simple, Transparent Pricing
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', maxWidth: 480, margin: '0 auto' }}>
          14-day free trial. No credit card required to start.
        </p>
        {checkoutError && (
          <div role="alert" style={{ marginTop: '1rem', padding: '0.65rem 1.25rem', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: '4px', color: '#f87171', fontFamily: 'var(--font-body)', fontSize: '0.85rem' }}>
            {checkoutError}
          </div>
        )}
        {trialMessage && (
          <div style={{ marginTop: '1rem', padding: '0.65rem 1.25rem', background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.25)', borderRadius: '4px', color: '#fbbf24', fontFamily: 'var(--font-body)', fontSize: '0.78rem' }}>
            ⚠ {trialMessage}
          </div>
        )}
      </div>

      {/* Plan cards */}
      <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', justifyContent: 'center', maxWidth: 640, width: '100%' }}>
        {PLANS.map(plan => (
          <div
            key={plan.id}
            style={{
              flex: '1 1 260px', maxWidth: 300,
              background: (plan as any).featured ? 'var(--bg-overlay)' : 'var(--bg-card)',
              border: `1px solid ${(plan as any).featured ? plan.color : 'var(--border)'}`,
              borderRadius: '6px',
              padding: '2rem 1.5rem',
              display: 'flex', flexDirection: 'column',
              boxShadow: (plan as any).featured ? `0 0 32px rgba(224,120,32,0.15)` : 'none',
              position: 'relative',
            }}
          >
            {(plan as any).featured && (
              <div style={{
                position: 'absolute', top: '-1px', left: '50%', transform: 'translateX(-50%)',
                background: plan.color, color: '#000',
                fontFamily: 'var(--font-body)', fontSize: '0.76rem', letterSpacing: '0.2em',
                textTransform: 'uppercase', padding: '0.2rem 0.85rem', borderRadius: '0 0 4px 4px',
              }}>
                Full Access
              </div>
            )}

            <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: plan.color, marginBottom: '0.5rem' }}>
              {plan.name}
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem', marginBottom: '1.5rem' }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: '2.6rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {plan.price}
              </span>
              {plan.period && (
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  {plan.period}
                </span>
              )}
            </div>

            <ul style={{ listStyle: 'none', margin: '0 0 2rem', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.55rem', flex: 1 }}>
              {plan.features.map(f => (
                <li key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  <span style={{ color: plan.color, flexShrink: 0, marginTop: '0.1rem' }}>✓</span>
                  {f}
                </li>
              ))}
            </ul>

            {plan.noBtn ? (
              <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)', textAlign: 'center', padding: '0.75rem', border: '1px solid var(--border)', borderRadius: '3px' }}>
                Invite-only — free forever
              </div>
            ) : (
              <button
                className={`btn ${(plan as any).featured ? 'btn-primary' : 'btn-secondary'}`}
                style={{ width: '100%', background: plan.color, borderColor: plan.color, color: '#000' }}
                disabled={loading === plan.id}
                onClick={() => subscribe(plan.id as Plan)}
              >
                {loading === plan.id ? 'Redirecting...' : plan.cta}
              </button>
            )}
          </div>
        ))}
      </div>

      <p style={{ marginTop: '2.5rem', fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', maxWidth: 480 }}>
        Subscriptions managed securely via Stripe. Cancel anytime from your billing settings.
      </p>
    </div>
  );
}
