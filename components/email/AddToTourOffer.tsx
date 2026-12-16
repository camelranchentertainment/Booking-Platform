// components/email/AddToTourOffer.tsx
//
// Shown in the composer after a send when the venue emailed isn't a target on
// any live tour. Pipeline and Outreach list tour targets only, so without this
// the email showed up in Sent and nowhere else (Dec 16 2026, The Mishawaka).
// Adding it here files the venue on the chosen tour as already contacted
// (Follow up), the same stage a first email moves a target to.
//
// The insert goes through /api/tours/venues, which checks the caller manages
// the tour and that the venue belongs to the tour's band.

import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { supabase } from '../../lib/supabase';

interface TourOption { id: string; name: string | null }

export interface AddToTourOfferProps {
  actId: string;
  venueId: string;
  /** Composer button and field styles, so the offer matches the dialog it sits in. */
  buttonStyle: CSSProperties;
  selectStyle: CSSProperties;
}

type State =
  | { kind: 'loading' }
  | { kind: 'none' }
  | { kind: 'ready'; tours: TourOption[] }
  | { kind: 'error'; message: string };

/** Offers to add the emailed venue to one of the band's planning or active tours. */
export default function AddToTourOffer({ actId, venueId, buttonStyle, selectStyle }: AddToTourOfferProps) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [tourId, setTourId] = useState('');
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase.from('tours').select('id, name')
        .eq('act_id', actId).in('status', ['planning', 'active'])
        .order('start_date', { ascending: true, nullsFirst: false });
      if (cancelled) return;
      if (error) {
        console.error('[AddToTourOffer] tours load failed', { message: error.message });
        setState({ kind: 'error', message: 'Your tours didn’t load, so this venue can’t be added from here. Add it from the tour page.' });
        return;
      }
      const tours = (data ?? []) as TourOption[];
      setState(tours.length ? { kind: 'ready', tours } : { kind: 'none' });
      if (tours.length === 1) setTourId(tours[0].id);
    })();
    return () => { cancelled = true; };
  }, [actId]);

  const add = async (): Promise<void> => {
    if (!tourId || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/tours/venues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: JSON.stringify({ tour_id: tourId, venue_id: venueId, contacted: true }),
      });
      if (res.ok || res.status === 409) {
        const name = state.kind === 'ready' ? state.tours.find(t => t.id === tourId)?.name : null;
        setAdded(name || 'the tour');
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      console.error('[AddToTourOffer] add failed', { status: res.status, error: body.error });
      setSaveError(body.error || 'Couldn’t add it. Try again.');
    } catch (err) {
      console.error('[AddToTourOffer] add threw', err);
      setSaveError('Couldn’t reach the server. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const box: CSSProperties = {
    margin: '0 auto 1.5rem', maxWidth: 420, padding: '0.85rem 1rem', textAlign: 'left',
    border: '1px solid #e2d6c2', borderRadius: 6, background: '#faf6ee',
    fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: '#333',
  };

  if (state.kind === 'loading' || state.kind === 'none') return null;
  if (state.kind === 'error') return <p style={box} role="alert">{state.message}</p>;
  if (added) return <p style={box} role="status">Added to <strong>{added}</strong> as Follow up. It now shows in Pipeline and Outreach.</p>;

  return (
    <div style={box}>
      <p style={{ margin: '0 0 0.6rem' }}>
        This venue isn’t on a tour yet, so the email only shows in Sent. Add it to a tour to track it in Pipeline and Outreach.
      </p>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <label htmlFor="add-to-tour" className="sr-only">Tour</label>
        <select id="add-to-tour" value={tourId} onChange={e => setTourId(e.target.value)} style={{ ...selectStyle, width: 'auto', flex: 1, minWidth: 160 }}>
          <option value="">Choose a tour…</option>
          {state.tours.map(t => <option key={t.id} value={t.id}>{t.name || 'Untitled tour'}</option>)}
        </select>
        <button type="button" style={!tourId || saving ? { ...buttonStyle, opacity: 0.45, cursor: 'not-allowed' } : buttonStyle}
          disabled={!tourId || saving} onClick={() => void add()}>
          {saving ? 'Adding…' : 'Add to tour'}
        </button>
      </div>
      {saveError && <p style={{ margin: '0.5rem 0 0', color: '#b42318' }} role="alert">{saveError}</p>}
    </div>
  );
}
