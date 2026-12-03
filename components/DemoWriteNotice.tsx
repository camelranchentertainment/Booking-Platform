// components/DemoWriteNotice.tsx — the friendly answer when a demo visitor
// tries to change something.
//
// Renders nothing until lib/demo.ts fires DEMO_BLOCKED_EVENT (a refused write
// from the read-only demo session), then shows a short notice with a sign-up
// link. Announced politely to screen readers; it never takes focus, so it
// does not interrupt whatever the visitor was doing.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { DEMO_BLOCKED_EVENT, DEMO_READ_ONLY_MESSAGE } from '../lib/demo';
import styles from '../styles/demo.module.css';

/** How long the notice stays up after the last refused write. */
const VISIBLE_MS = 6000;

export default function DemoWriteNotice() {
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const show = () => {
      setVisible(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setVisible(false), VISIBLE_MS);
    };
    window.addEventListener(DEMO_BLOCKED_EVENT, show);
    return () => {
      window.removeEventListener(DEMO_BLOCKED_EVENT, show);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    // The live region stays mounted so screen readers pick up the change.
    <div className={styles.noticeRegion} role="status" aria-live="polite">
      {visible && (
        <div className={styles.notice}>
          <p className={styles.noticeText}>{DEMO_READ_ONLY_MESSAGE}</p>
          <div className={styles.noticeActions}>
            <Link href="/register" className={styles.noticeCta}>
              Start your free trial
            </Link>
            <button
              type="button"
              className={styles.noticeClose}
              onClick={() => setVisible(false)}
              aria-label="Dismiss demo notice"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
