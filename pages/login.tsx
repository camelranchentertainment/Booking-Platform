import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '../lib/supabase';
import BrandLogo from '../components/BrandLogo';
import SeoHead from '../components/seo/SeoHead';
import { bandSideHome, fetchHasAgentWorkspace, isAgentShape } from '../lib/accountSide';

const BG    = '#091725';
const GOLD  = '#E07820';
const GOLD2 = '#F08830';
const MUTED = 'rgba(224,120,32,0.55)';


// Band-side accounts only. Booking Agents sign up and sign in on their own
// pages (/agent/signup, /agent/login) so the two sides never mix.
const TIERS = [
  { role: 'band_admin', label: 'Band Admin',  icon: '♪', color: '#a78bfa', desc: '$18/mo · 14-day trial', href: '/register?role=band_admin' },
  { role: 'member',     label: 'Band Member', icon: '◉', color: '#34d399', desc: 'Free via invite',       href: '/register?role=member' },
];

export default function Login() {
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [error, setError]         = useState('');
  const [loading, setLoading]     = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent]   = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const signInPromise = supabase.auth.signInWithPassword({ email, password });
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Login timed out. Please try again.')), 8000)
    );
    const { error: err } = await Promise.race([signInPromise, timeoutPromise]) as any;
    if (err) { setError(err.message); setLoading(false); return; }

    // getSession reads from localStorage — no network race with getUser()
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) { setError('Login failed. Please try again.'); setLoading(false); return; }

    let role = 'band_admin';
    let actId: string | null = null;
    // If the profile can't be read, the login is treated as band-side (the band
    // pages re-check on load), never as an agent.
    let profileLoaded = false;
    try {
      const profilePromise = supabase
        .from('profiles')
        .select('role, act_id')
        .eq('id', session.user.id)
        .maybeSingle();

      const timeoutPromise = new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), 5000)
      );

      const result = await Promise.race([profilePromise, timeoutPromise]);
      if (result && 'data' in result && result.data?.role) {
        role = result.data.role;
        actId = result.data.act_id ?? null;
        profileLoaded = true;
      }
    } catch {
      // use default role
    }

    // Each login belongs to one side. A ?next= value is never honoured here, so a
    // band login can't be sent into the agent workspace. An agent account that
    // used this page still goes to its own workspace, never to band pages.
    if (profileLoaded && isAgentShape(role, actId) && (await fetchHasAgentWorkspace(session.user.id))) {
      window.location.href = '/agent';
      return;
    }

    window.location.href = bandSideHome(role);
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotLoading(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setForgotLoading(false);
    if (err) { setError(err.message); return; }
    setForgotSent(true);
  };

  return (
    <div style={{
      minHeight: '100vh', background: BG, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', padding: '2rem 1.25rem',
    }}>
      <SeoHead
        title="Sign In"
        description="Sign in to Camel Ranch Booking to manage your band's shows, tours, venues and outreach."
        path="/login"
        noindex
      />

      {/* Back to home */}
      <div style={{ position: 'absolute', top: '1.25rem', left: '1.5rem' }}>
        <Link href="/" style={{
          fontFamily: 'var(--font-body)', fontSize: '0.78rem', letterSpacing: '0.1em',
          textTransform: 'uppercase', color: MUTED, textDecoration: 'none',
          display: 'flex', alignItems: 'center', gap: '0.4rem',
        }}>
          ← Home
        </Link>
      </div>

      {/* Logo */}
      <div style={{ textAlign: 'center', marginBottom: '2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
        <BrandLogo variant="banner" width={520} />
        <div style={{
          fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'rgba(224,120,32,0.7)',
          letterSpacing: '0.02em', lineHeight: 1.4,
        }}>
          From first outreach to final payment — all in one place.
        </div>
      </div>

      {/* Login / Forgot password card */}
      <div style={{
        width: '100%', maxWidth: 400,
        background: 'rgba(14,6,3,0.82)', backdropFilter: 'blur(20px)',
        border: `1px solid rgba(224,120,32,0.22)`,
        padding: '2rem',
      }}>

        {/* ── Forgot password view ── */}
        {showForgot ? (
          forgotSent ? (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ color: '#EFE0BD', fontFamily: 'var(--font-body)', fontSize: '0.95rem' }}>
                Check your email
              </div>
              <div style={{ color: MUTED, fontFamily: 'var(--font-body)', fontSize: '0.82rem', lineHeight: 1.6 }}>
                A password reset link was sent to <strong style={{ color: '#EFE0BD' }}>{forgotEmail}</strong>.
                Click the link in the email to set a new password.
              </div>
              <button onClick={() => { setShowForgot(false); setForgotSent(false); setError(''); }}
                style={{ background: 'none', border: 'none', color: GOLD, cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '0.82rem' }}>
                ← Back to sign in
              </button>
            </div>
          ) : (
            <form onSubmit={handleForgot} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ color: '#EFE0BD', fontFamily: 'var(--font-display)', fontSize: '1rem', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>
                Reset Password
              </div>
              <div style={{ color: MUTED, fontFamily: 'var(--font-body)', fontSize: '0.82rem', lineHeight: 1.5 }}>
                Enter your email and we'll send a reset link.
              </div>
              <div>
                <label style={{ display: 'block', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: MUTED, marginBottom: '0.4rem' }}>Email</label>
                <input type="email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)}
                  placeholder="you@example.com" required autoFocus
                  style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(224,120,32,0.2)', borderRadius: 0, padding: '0.65rem 0.85rem', color: '#EFE0BD', fontFamily: 'var(--font-body)', fontSize: '0.9rem', outline: 'none' }}
                />
              </div>
              {error && <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 0, padding: '0.6rem', color: '#f87171', fontSize: '0.85rem' }}>{error}</div>}
              <button type="submit" disabled={forgotLoading}
                style={{ padding: '0.8rem', background: forgotLoading ? 'rgba(224,120,32,0.5)' : GOLD, color: '#1A0800', border: 'none', borderRadius: 0, fontFamily: 'var(--font-body)', fontSize: '0.9rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: forgotLoading ? 'not-allowed' : 'pointer' }}>
                {forgotLoading ? 'Sending...' : 'Send Reset Link'}
              </button>
              <button type="button" onClick={() => { setShowForgot(false); setError(''); }}
                style={{ background: 'none', border: 'none', color: MUTED, cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '0.82rem' }}>
                ← Back to sign in
              </button>
            </form>
          )
        ) : (

        /* ── Sign in view ── */
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={{
              display: 'block', fontFamily: 'var(--font-body)', fontSize: '0.72rem',
              fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase',
              color: MUTED, marginBottom: '0.4rem',
            }}>Email</label>
            <input
              type="email" value={email} onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com" required autoFocus
              style={{
                width: '100%', boxSizing: 'border-box',
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(224,120,32,0.2)',
                borderRadius: 0, padding: '0.65rem 0.85rem',
                color: '#EFE0BD', fontFamily: 'var(--font-body)', fontSize: '0.9rem',
                outline: 'none',
              }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.4rem' }}>
              <label style={{
                fontFamily: 'var(--font-body)', fontSize: '0.72rem',
                fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: MUTED,
              }}>Password</label>
              <button type="button" onClick={() => { setShowForgot(true); setForgotEmail(email); setError(''); }}
                style={{ background: 'none', border: 'none', color: MUTED, cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '0.72rem', padding: 0 }}>
                Forgot password?
              </button>
            </div>
            <input
              type="password" value={password} onChange={e => setPassword(e.target.value)}
              placeholder="••••••••" required
              style={{
                width: '100%', boxSizing: 'border-box',
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(224,120,32,0.2)',
                borderRadius: 0, padding: '0.65rem 0.85rem',
                color: '#EFE0BD', fontFamily: 'var(--font-body)', fontSize: '0.9rem',
                outline: 'none',
              }}
            />
          </div>

          {error && (
            <div style={{
              background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.4)',
              borderRadius: 0, padding: '0.6rem 0.75rem', color: '#f87171', fontSize: '0.85rem',
            }}>
              {error}
            </div>
          )}

          <button
            type="submit" disabled={loading}
            style={{
              marginTop: '0.25rem', padding: '0.8rem',
              background: loading ? 'rgba(224,120,32,0.5)' : GOLD,
              color: '#1A0800', border: 'none', borderRadius: 0,
              fontFamily: 'var(--font-body)', fontSize: '0.9rem', fontWeight: 700,
              letterSpacing: '0.1em', textTransform: 'uppercase',
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        )}
      </div>

      {/* Account type tiles */}
      <div style={{ width: '100%', maxWidth: 400, marginTop: '2rem' }}>
        <div style={{
          fontFamily: 'var(--font-body)', fontSize: '0.7rem', letterSpacing: '0.2em',
          textTransform: 'uppercase', color: 'rgba(154,122,92,0.7)', textAlign: 'center',
          marginBottom: '0.85rem',
        }}>
          New here? Create an account
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.5rem' }}>
          {TIERS.map(t => (
            <Link key={t.role} href={t.href} style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem',
              padding: '0.9rem 0.5rem',
              background: 'rgba(14,6,3,0.75)',
              border: `1px solid rgba(224,120,32,0.15)`,
              borderRadius: 0, textDecoration: 'none',
              transition: 'border-color 0.15s, background 0.15s',
            }}
              onMouseEnter={e => {
                (e.currentTarget as HTMLAnchorElement).style.borderColor = t.color;
                (e.currentTarget as HTMLAnchorElement).style.background = `${t.color}14`;
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLAnchorElement).style.borderColor = 'rgba(224,120,32,0.15)';
                (e.currentTarget as HTMLAnchorElement).style.background = 'rgba(14,6,3,0.75)';
              }}
            >
              <span style={{ fontSize: '1.3rem', color: t.color }}>{t.icon}</span>
              <span style={{
                fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 700,
                letterSpacing: '0.08em', textTransform: 'uppercase', color: t.color,
              }}>{t.label}</span>
              <span style={{
                fontFamily: 'var(--font-body)', fontSize: '0.66rem',
                color: 'rgba(154,122,92,0.8)', textAlign: 'center',
              }}>{t.desc}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Booking Agents have their own, separate sign-in and sign-up */}
      <div style={{
        width: '100%', maxWidth: 400, marginTop: '1.25rem', padding: '0.85rem 1rem',
        border: '1px solid rgba(51,201,176,0.3)', background: 'rgba(14,6,3,0.75)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', textAlign: 'center',
      }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#33c9b0' }}>
          ◈ Booking Agent?
        </span>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'rgba(154,122,92,0.9)' }}>
          Agent accounts use their own pages.{' '}
          <Link href="/agent/login" style={{ color: '#33c9b0' }}>Agent sign in</Link>
          {' · '}
          <Link href="/agent/signup" style={{ color: '#33c9b0' }}>Agent sign up</Link>
        </span>
      </div>

      {/* Divider line at bottom */}
      <div style={{
        marginTop: '2.5rem', fontFamily: 'var(--font-body)', fontSize: '0.66rem',
        letterSpacing: '0.12em', color: 'rgba(154,122,92,0.45)', textTransform: 'uppercase',
      }}>
        Camel Ranch Entertainment · Booking Platform
      </div>
    </div>
  );
}
