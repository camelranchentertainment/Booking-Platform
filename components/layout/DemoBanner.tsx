// components/layout/DemoBanner.tsx — full-width strip on every signed-in page
// while a visitor is exploring the read-only demo band. Same slot and spacing
// as TrialBanner. Renders nothing for real accounts.
import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { isDemoClaims } from '../../lib/demo';
import styles from '../../styles/demo.module.css';

/** Leaves the demo (this browser only) and goes to `href`. */
async function leaveDemo(href: string): Promise<void> {
  try {
    // Local scope: the demo login is shared, so never end other visitors' sessions.
    await supabase.auth.signOut({ scope: 'local' });
  } catch (err) {
    console.error('[demo] sign-out failed; continuing to', href, err);
  }
  window.location.assign(href);
}

export default function DemoBanner() {
  const { user } = useAuth();
  const [leaving, setLeaving] = useState<null | 'signup' | 'exit'>(null);

  if (!user || !isDemoClaims({ app_metadata: user.app_metadata })) return null;

  const go = (which: 'signup' | 'exit', href: string) => {
    setLeaving(which);
    void leaveDemo(href);
  };

  return (
    <div className={styles.banner} role="region" aria-label="Demo band">
      <p className={styles.bannerText}>
        <strong>You&apos;re exploring a demo band.</strong> Click anything. Nothing you change is saved.
      </p>
      <div className={styles.bannerActions}>
        <button
          type="button"
          className={styles.bannerCta}
          onClick={() => go('signup', '/register')}
          disabled={leaving !== null}
          aria-busy={leaving === 'signup'}
        >
          {leaving === 'signup' ? 'One moment…' : 'Start your free trial'}
        </button>
        <button
          type="button"
          className={styles.bannerExit}
          onClick={() => go('exit', '/demo')}
          disabled={leaving !== null}
          aria-busy={leaving === 'exit'}
        >
          {leaving === 'exit' ? 'Leaving…' : 'Leave demo'}
        </button>
      </div>
    </div>
  );
}
