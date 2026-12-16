// pages/tours/[id]/one-pager.tsx
//
// Print / share view of a tour: the one-pager sheet plus a toolbar to print
// or save it as a PDF, download it as an image, and share or copy its link.
//
// Any signed-in member of the tour's band may open it (the server checks
// that). Pay and deal terms come only from the server, only for band admins,
// and only after the admin switches them on; the link that gets shared never
// carries that switch, so a member who opens it always gets the copy without
// pay.

import { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import PopoutShell from '../../../components/layout/PopoutShell';
import TourOnePagerSheet from '../../../components/tours/TourOnePagerSheet';
import { supabase } from '../../../lib/supabase';
import { localToday } from '../../../lib/formatDate';
import type { TourOnePager } from '../../../lib/tourOnePager';

interface OnePagerResponse {
  onePager: TourOnePager;
  canIncludeMoney: boolean;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: OnePagerResponse };

/** "high-lonesome-tour" from a tour name, for the downloaded file's name. */
function fileSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'tour';
}

/** Renders the sheet to a PNG blob at print resolution. */
async function sheetToPng(node: HTMLElement): Promise<Blob> {
  // Loaded on demand: only people who press Download or Share pay for it.
  const { toBlob } = await import('html-to-image');
  await document.fonts.ready;
  const blob = await toBlob(node, { pixelRatio: 3, cacheBust: true });
  if (!blob) throw new Error('html-to-image returned no image');
  return blob;
}

/**
 * Fetches the one-pager for a tour. Never throws: every failure comes back as
 * an error state with a message a person can act on.
 */
async function fetchOnePager(tourId: string, money: boolean): Promise<LoadState> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return { kind: 'error', message: 'Please sign in again.' };
    const params = new URLSearchParams({ tour_id: tourId, today: localToday() });
    if (money) params.set('money', '1');
    const res = await fetch(`/api/tours/one-pager?${params.toString()}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        kind: 'error',
        message: res.status === 404
          ? "This tour wasn't found, or it belongs to another band."
          : body.error || 'The one-pager could not be loaded. Try again in a moment.',
      };
    }
    return { kind: 'ready', data: (await res.json()) as OnePagerResponse };
  } catch (e: unknown) {
    console.error('[tour one-pager] load failed', e);
    return { kind: 'error', message: 'The one-pager could not be loaded. Check your connection and try again.' };
  }
}

function OnePagerView() {
  const router = useRouter();
  const tourId = typeof router.query.id === 'string' ? router.query.id : null;
  const sheetRef = useRef<HTMLElement>(null);

  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [includeMoney, setIncludeMoney] = useState(false);
  const [busy, setBusy] = useState<'image' | 'share' | null>(null);
  const [notice, setNotice] = useState<string>('');

  // Bumped by "Try again" to re-run the load effect.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!tourId) return;
    // Ignore a slow response that lands after the money switch changed again.
    let cancelled = false;
    void fetchOnePager(tourId, includeMoney).then(next => { if (!cancelled) setState(next); });
    return () => { cancelled = true; };
  }, [tourId, includeMoney, attempt]);

  const shareUrl = typeof window !== 'undefined' && tourId
    ? `${window.location.origin}/tours/${tourId}/one-pager`
    : '';

  const fileName = state.kind === 'ready'
    ? `${fileSlug(state.data.onePager.tourName)}-one-pager.png`
    : 'tour-one-pager.png';

  const downloadImage = async () => {
    if (!sheetRef.current) return;
    setBusy('image'); setNotice('');
    try {
      const blob = await sheetToPng(sheetRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNotice('Image saved.');
    } catch (e: unknown) {
      console.error('[tour one-pager] image export failed', e);
      setNotice("The image couldn't be made in this browser. Use Print / Save PDF instead.");
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setNotice('Link copied. Band members who open it see the copy without pay.');
    } catch {
      setNotice(`Copy this link: ${shareUrl}`);
    }
  };

  const share = async () => {
    if (!sheetRef.current) return;
    setBusy('share'); setNotice('');
    try {
      const blob = await sheetToPng(sheetRef.current);
      const file = new File([blob], fileName, { type: 'image/png' });
      const title = state.kind === 'ready' ? state.data.onePager.tourName : 'Tour one-pager';
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title });
      } else {
        await copyLink();
      }
    } catch (e: unknown) {
      // The user closing the share sheet is not an error.
      if (e instanceof DOMException && e.name === 'AbortError') return;
      console.error('[tour one-pager] share failed', e);
      setNotice("Sharing didn't work here. Download the image or copy the link instead.");
    } finally {
      setBusy(null);
    }
  };

  if (state.kind === 'loading') {
    return <div className="one-pager-status" role="status">Building the one-pager…</div>;
  }
  if (state.kind === 'error') {
    return (
      <div className="one-pager-status" role="alert">
        <p>{state.message}</p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => { setState({ kind: 'loading' }); setAttempt(n => n + 1); }}
        >
          Try again
        </button>
      </div>
    );
  }

  const { onePager, canIncludeMoney } = state.data;

  return (
    <div className="one-pager-page">
      <Head><title>{`${onePager.tourName} · One-pager`}</title></Head>

      <div className="one-pager-toolbar" role="toolbar" aria-label="One-pager actions">
        {canIncludeMoney && (
          <Link href={`/tours/${tourId}`} className="btn btn-ghost">← Back to tour</Link>
        )}
        <div className="one-pager-toolbar-actions">
          {canIncludeMoney && (
            <label className="one-pager-money-switch">
              <input
                type="checkbox"
                checked={includeMoney}
                onChange={e => setIncludeMoney(e.target.checked)}
              />
              Include pay &amp; deal terms
            </label>
          )}
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            Print / Save PDF
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void downloadImage()} disabled={busy !== null}>
            {busy === 'image' ? 'Making image…' : 'Download image'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void share()} disabled={busy !== null}>
            {busy === 'share' ? 'Preparing…' : 'Share'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void copyLink()}>Copy link</button>
        </div>
        {includeMoney && (
          <p className="one-pager-money-warning">
            Admin copy: this version shows pay. Print or send it only to other admins.
          </p>
        )}
        <p className="one-pager-notice" aria-live="polite">{notice}</p>
      </div>

      <div className="one-pager-scroll">
        <TourOnePagerSheet ref={sheetRef} onePager={onePager} />
      </div>
    </div>
  );
}

/** Page wrapper: any signed-in band member; the API decides what they may see. */
export default function TourOnePagerPage() {
  return (
    <PopoutShell>
      <OnePagerView />
    </PopoutShell>
  );
}
