import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';
import AppShell from '../../components/layout/AppShell';
import { supabase } from '../../lib/supabase';
import { BOOKING_STATUS_LABELS, OutreachStatus } from '../../lib/types';
import { STATUS_LABELS } from '../../lib/statusSync';
import { formatShowDate } from '../../lib/formatDate';
import EmailComposer from '../../components/email/EmailComposer';
import VenueDrawer from '../../components/VenueDrawer';
import Link from 'next/link';
import { nearbyTag, searchSummary, townForSave } from '../../lib/placeLocality';


const STATUS_COLOR: Record<OutreachStatus, string> = {
  target:    'var(--text-muted)',
  follow_up: '#F5C842',
  confirmed: '#34d399',
  declined:  '#f87171',
  thank_you: '#6b7280',
};

const FILTER_TABS: (OutreachStatus | 'all')[] = [
  'all',
  'target',
  'follow_up',
  'confirmed',
  'declined',
  'thank_you',
];

export default function TourDetail() {
  const router = useRouter();
  const { id } = router.query;

  const [tour, setTour]         = useState<any>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [pool, setPool]         = useState<any[]>([]);
  const [edit, setEdit]         = useState(false);
  const [form, setForm]         = useState<any>({});
  const [saving, setSaving]     = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [drawerVenueId, setDrawerVenueId] = useState<string | null>(null);

  // Venue search modal
  const [showSearch, setShowSearch]       = useState(false);
  const [searchTab, setSearchTab]         = useState<'db' | 'discover'>('db');
  const [searchQuery, setSearchQuery]     = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching]         = useState(false);
  const [adding, setAdding]               = useState<string | null>(null);

  // Discover (Google Places) tab
  const [discoverCity, setDiscoverCity]       = useState('');
  const [discoverState, setDiscoverState]     = useState('');
  const [discovering, setDiscovering]         = useState(false);
  const [discoverResults, setDiscoverResults] = useState<any[]>([]);
  const [discoverErr, setDiscoverErr]         = useState('');
  const [discoverAdding, setDiscoverAdding]   = useState<string | null>(null);

  const [confirmSuccess, setConfirmSuccess]   = useState('');

  // Pool filter
  const [poolFilter, setPoolFilter] = useState<OutreachStatus | 'all'>('all');

  // Email composer for tour venues
  const [composerTourVenue, setComposerTourVenue] = useState<any>(null);
  const tvEmailCategory = (status: OutreachStatus): string => {
    if (status === 'target') return 'target';
    if (status === 'follow_up') return 'follow_up';
    return 'confirmation';
  };

  // Notes inline edit
  const [editingNotes, setEditingNotes] = useState<string | null>(null);
  const [notesDraft, setNotesDraft]     = useState('');

  // Expense state
  type TourExpense = {
    id: string;
    expense_date: string;
    category: string;
    amount: number;
    notes: string | null;
    tour_id: string | null;
    booking_id: string | null;
  };
  const [tourExpenses, setTourExpenses] = useState<TourExpense[]>([]);
  const [expModal, setExpModal] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    expense: Partial<TourExpense> | null;
    saving: boolean;
    error: string;
  }>({ open: false, mode: 'add', expense: null, saving: false, error: '' });

  const fmtMoney = (n: number) => '$' + Math.round(n).toLocaleString();

  useEffect(() => { if (id) loadAll(); }, [id]);

  const loadTourExpenses = async (tourId: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const res = await fetch(`/api/expenses?tour_id=${tourId}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const json = await res.json();
    setTourExpenses(json.expenses || []);
  };

  const loadAll = async () => {
    const [tourRes, bookingsRes] = await Promise.all([
      supabase.from('tours').select('*, act:acts(act_name)').eq('id', id).single(),
      supabase.from('bookings').select(`
        id, status, show_date, fee, agreed_amount,
        venue:venues(name, city, state)
      `).eq('tour_id', id).neq('status', 'cancelled').order('show_date', { ascending: true }),
    ]);
    if (tourRes.data) {
      setTour(tourRes.data);
      setForm(tourRes.data);
      loadTourExpenses(tourRes.data.id);
    } else setLoadError(true);
    setBookings(bookingsRes.data || []);
    loadPool();
  };

  const deleteTour = async () => {
    setDeleting(true);
    const { data: { session } } = await supabase.auth.getSession();
    await fetch('/api/tours/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ tourId: id }),
    });
    router.push('/tours');
  };

const loadPool = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const res = await fetch(`/api/tours/venues?tour_id=${id}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!res.ok) return;
    const poolData = await res.json();
    setPool(poolData);

    // Notify on follow-up venues with no reply after 7 days
const user = session.user ?? null;
if (!user) return;
const cutoff = new Date();
cutoff.setDate(cutoff.getDate() - 7);
const overdue = (poolData as any[]).filter((tv: any) =>
  tv.status === 'follow_up' && tv.updated_at && new Date(tv.updated_at) < cutoff,
);
    for (const tv of overdue) {
      const venueName = tv.venue?.name || 'venue';
      const { data: existing } = await supabase
        .from('notifications')
        .select('id')
        .eq('user_id', user.id)
        .eq('type', 'follow_up_due')
        .eq('read', false)
        .ilike('message', `%${venueName}%`)
        .limit(1);
      if (!existing?.length) {
        await supabase.from('notifications').insert({
          user_id:    user.id,
          type:       'follow_up_due',
          message: `Follow up with ${venueName}${tv.venue?.city ? ` (${tv.venue.city})` : ''} — no reply for 7+ days`,
          action_url: `/tours/${id}`,
          read:       false,
        });
      }
    }
  };

  const save = async () => {
    setSaving(true);
    await supabase.from('tours').update({
      name:          form.name,
      description:   form.description  || null,
      start_date:    form.start_date   || null,
      end_date:      form.end_date     || null,
      routing_notes: form.routing_notes || null,
      status:        form.status,
    }).eq('id', id);
    await loadAll();
    setEdit(false);
    setSaving(false);
  };

  const tourActId: string | null = tour?.act_id ?? null;

  const searchVenues = useCallback(async (q: string) => {
    if (q.length < 2 || !tourActId) { setSearchResults([]); return; }
    // Strip chars that break PostgREST or() filter parsing (commas, parens)
    const safe = q.replace(/[(),]/g, ' ').trim();
    if (safe.length < 2) { setSearchResults([]); return; }
    setSearching(true);
    // RLS already limits band users to their own venues; the explicit filter
    // keeps a superadmin working inside this band from picking another band's.
    const { data } = await supabase
      .from('venues')
      .select('id, name, city, state, capacity, venue_type')
      .eq('act_id', tourActId)
      .or(`name.ilike.%${safe}%,city.ilike.%${safe}%,state.ilike.%${safe}%`)
      .order('name')
      .limit(20);
    setSearchResults(data || []);
    setSearching(false);
  }, [tourActId]);

  useEffect(() => {
    const t = setTimeout(() => searchVenues(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery, searchVenues]);

  const addVenue = async (venue_id: string) => {
    setAdding(venue_id);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const res = await fetch('/api/tours/venues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ tour_id: id, venue_id }),
    });
    if (res.ok) {
      const item = await res.json();
      setPool(p => [...p, item]);
    }
    setAdding(null);
  };

  const discoverVenues = async () => {
    if (!discoverCity.trim() || !discoverState.trim()) return;
    setDiscovering(true);
    setDiscoverErr('');
    setDiscoverResults([]);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(
      `/api/venues/prospect?city=${encodeURIComponent(discoverCity.trim())}&state=${encodeURIComponent(discoverState.trim())}`,
      { headers: { Authorization: `Bearer ${session!.access_token}` } },
    );
    const json = await res.json();
    if (!res.ok) setDiscoverErr(json.error || 'Search failed');
    else setDiscoverResults(json);
    setDiscovering(false);
  };

  const addDiscoveredVenue = async (p: any) => {
    setDiscoverAdding(p.place_id);
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user ?? null;
    const { data: dp } = await supabase.from('profiles').select('act_id').eq('id', user!.id).single();

    let venueId: string | null = null;

    if (p.already_added) {
      // Look up this band's existing venue by place_id, fall back to name+city.
      // Scoped to the tour's band so a match can never be another band's venue.
      if (tourActId) {
        const { data: byPlaceId } = await supabase.from('venues').select('id')
          .eq('act_id', tourActId).eq('place_id', p.place_id).limit(1).maybeSingle();
        venueId = byPlaceId?.id ?? null;
        // Name fallback only with the venue's own town; a town-less result
        // cannot be matched safely by name alone.
        if (!venueId && p.city) {
          const { data: byName } = await supabase.from('venues').select('id')
            .eq('act_id', tourActId).ilike('name', p.name).ilike('city', p.city).limit(1).maybeSingle();
          venueId = byName?.id ?? null;
        }
      }
    } else {
      // Save under the venue's own town from Google's structured address,
      // falling back to the search result's; never the searched town.
      let city: string | null = p.city;
      let state: string | null = p.state;
      let street: string | null = p.address || null;
      try {
        const dr = await fetch(`/api/venues/place-details?place_id=${encodeURIComponent(p.place_id)}`, {
          headers: { Authorization: `Bearer ${session!.access_token}` },
        });
        if (dr.ok) {
          const d = await dr.json();
          city = d.city ?? city;
          state = d.state ?? state;
          street = d.street ?? street;
        }
      } catch { /* continue with the search result's address */ }
      // venues.city/state are required: fall back to the searched town only
      // when Google gave none for the venue itself.
      const town = townForSave({ city, state }, { city: p.searched_city, state: p.searched_state });
      const { data: inserted, error: insertError } = await supabase.from('venues').insert({
        act_id: dp?.act_id, name: p.name, city: town.city, state: town.state,
        address: street, place_id: p.place_id, google_maps_url: p.google_maps_url,
        created_by: user!.id,
      }).select('id').single();
      venueId = inserted?.id ?? null;
      if (insertError || !venueId) {
        console.error('[tours] add discovered venue failed', { placeId: p.place_id, code: insertError?.code });
        setDiscoverErr(`Couldn't save ${p.name}. Try again, or add it from Venues.`);
      }
    }

    if (venueId) {
      const res = await fetch('/api/tours/venues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session!.access_token}` },
        body: JSON.stringify({ tour_id: id, venue_id: venueId }),
      });
      if (res.ok) {
        const item = await res.json();
        setPool(prev => [...prev, item]);
        setDiscoverResults(prev => prev.map(r => r.place_id === p.place_id ? { ...r, in_pool: true } : r));
      }
    }
    setDiscoverAdding(null);
  };

  const updateStatus = async (tvId: string, status: OutreachStatus) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const res = await fetch('/api/tours/venues', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ id: tvId, status }),
    });
    if (res.ok) {
      const updated = await res.json();
      setPool(p => p.map(v => v.id === tvId ? updated : v));
    } else {
      console.error('[updateStatus] PATCH failed', { tvId, newStatus: status, httpStatus: res.status });
    }
  };

  const saveNotes = async (tvId: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const res = await fetch('/api/tours/venues', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ id: tvId, notes: notesDraft }),
    });
    if (res.ok) {
      const updated = await res.json();
      setPool(p => p.map(v => v.id === tvId ? updated : v));
    }
    setEditingNotes(null);
  };

  const removeVenue = async (tvId: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    await fetch(`/api/tours/venues?id=${tvId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    setPool(p => p.filter(v => v.id !== tvId));
  };


  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f: any) => ({ ...f, [k]: e.target.value }));

  const alreadyInPool = new Set(pool.map(v => v.venue_id));
  const filteredPool = poolFilter === 'all' ? pool : pool.filter(v => v.status === poolFilter);
  const pendingCount = pool.filter(v => !['confirmed', 'declined'].includes(v.status)).length;

  const confirmedBookings = bookings.filter((b: any) => ['confirmed', 'advancing', 'completed'].includes(b.status));
  const pendingBookings   = bookings.filter((b: any) => !['confirmed', 'advancing', 'completed'].includes(b.status));

  if (!tour) return (
    <AppShell requireRole="band_admin">
      {loadError
        ? <div style={{ color: '#f87171', fontFamily: 'var(--font-body)', fontSize: '0.84rem' }}>Tour not found or access denied. <Link href="/tours" style={{ color: 'var(--accent)' }}>← Back to Tours</Link></div>
        : <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-body)', fontSize: '0.84rem' }}>Loading...</div>
      }
    </AppShell>
  );

  return (
    <AppShell requireRole="band_admin">
      <div className="page-header page-header--classic">
        <div>
          <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--accent)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '0.2rem' }}>
            {tour.act?.act_name}
          </div>
          <h1 className="page-title">{tour.name}</h1>
          {(tour.start_date || tour.end_date) && (
            <div className="page-sub">
              {tour.start_date ? formatShowDate(tour.start_date, { month: 'short', day: 'numeric', year: 'numeric' }) : '?'}
              {' — '}
              {tour.end_date ? formatShowDate(tour.end_date, { month: 'short', day: 'numeric', year: 'numeric' }) : 'TBD'}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button className="btn btn-ghost" onClick={() => setShowDeleteConfirm(true)} disabled={deleting} style={{ color: '#f87171' }}>
            {deleting ? 'Deleting...' : 'Delete Tour'}
          </button>
          <button className="btn btn-secondary" onClick={() => setEdit(!edit)}>Edit</button>
          <Link href={`/tours/${tour.id}/one-pager`} className="btn btn-secondary">Share one-pager</Link>
          <Link href={`/bookings/new?tour=${tour.id}&act=${tour.act_id}`} className="btn btn-primary">+ Add Show</Link>
        </div>
      </div>

      {confirmSuccess && (
        <div style={{ background: 'rgba(52,211,153,0.12)', border: '1px solid #34d399', borderRadius: 'var(--radius)', padding: '0.7rem 1rem', fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: '#34d399', marginBottom: '1rem' }}>
          {confirmSuccess}
        </div>
      )}

      <div className="grid-2">
        {/* Tour Info */}
        <div className="card">
          {edit ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="field"><label className="field-label">Tour Name</label><input className="input" value={form.name || ''} onChange={set('name')} /></div>
              <div className="grid-2">
                <div className="field"><label className="field-label">Start Date</label><input className="input" type="date" value={form.start_date?.substring(0, 10) || ''} onChange={set('start_date')} /></div>
                <div className="field"><label className="field-label">End Date</label><input className="input" type="date" value={form.end_date?.substring(0, 10) || ''} onChange={set('end_date')} /></div>
              </div>
              <div className="field">
                <label className="field-label">Status</label>
                <select className="select" value={form.status || 'planning'} onChange={set('status')}>
                  <option value="planning">Planning</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div className="field"><label className="field-label">Description</label><textarea className="textarea" value={form.description || ''} onChange={set('description')} /></div>
              <div className="field"><label className="field-label">Routing Notes</label><textarea className="textarea" value={form.routing_notes || ''} onChange={set('routing_notes')} placeholder="Drive times, lodging, routing logic..." /></div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button className="btn btn-secondary" onClick={() => setEdit(false)}>Cancel</button>
                <button className="btn btn-primary" onClick={save} disabled={saving}>Save</button>
              </div>
            </div>
          ) : (
            <>
              <div className="card-header"><span className="card-title">TOUR INFO</span></div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.88rem' }}>
                {tour.description && <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '0.5rem' }}>{tour.description}</p>}
                {tour.routing_notes && (
                  <div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '0.25rem' }}>Routing Notes</div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{tour.routing_notes}</p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Confirmed Shows */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">CONFIRMED SHOWS ({confirmedBookings.length})</span>
          </div>
          {confirmedBookings.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-body)', fontSize: '0.84rem' }}>
              No shows yet. Use the outreach pool below to target venues, then confirm a show.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {confirmedBookings.map((b: any) => (
                <Link key={b.id} href={`/bookings/${b.id}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.6rem', background: 'var(--bg-overlay)', borderRadius: 'var(--radius-sm)', textDecoration: 'none' }}>
                  <div>
                    <div style={{ color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 500 }}>{b.venue?.name || 'TBD'}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', fontFamily: 'var(--font-body)' }}>
                      {b.show_date ? formatShowDate(b.show_date, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                      {b.venue?.city ? ` · ${b.venue.city}, ${b.venue.state}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                    <span className={`badge badge-${b.status}`}>{BOOKING_STATUS_LABELS[b.status as keyof typeof BOOKING_STATUS_LABELS]}</span>
                    {(b.agreed_amount ?? b.fee) != null && <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--accent)' }}>${Number(b.agreed_amount ?? b.fee).toLocaleString()}</span>}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pending Shows — bookings linked to this tour but not yet confirmed */}
      {pendingBookings.length > 0 && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <div className="card-header">
            <span className="card-title">PENDING ({pendingBookings.length})</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {pendingBookings.map((b: any) => (
              <Link key={b.id} href={`/bookings/${b.id}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.6rem', background: 'var(--bg-overlay)', borderRadius: 'var(--radius-sm)', textDecoration: 'none' }}>
                <div>
                  <div style={{ color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 500 }}>{b.venue?.name || 'TBD'}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', fontFamily: 'var(--font-body)' }}>
                    {b.show_date ? formatShowDate(b.show_date, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                    {b.venue?.city ? ` · ${b.venue.city}, ${b.venue.state}` : ''}
                  </div>
                </div>
                <span className={`badge badge-${b.status}`}>{BOOKING_STATUS_LABELS[b.status as keyof typeof BOOKING_STATUS_LABELS]}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Tour Expenses */}
        <div className="card" style={{ marginTop: '1rem' }}>
          <div className="card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="card-title">
              EXPENSES
              {tourExpenses.length > 0 && (
                <span style={{ color: 'var(--text-muted)', fontWeight: 400, marginLeft: '0.4rem' }}>
                  · {fmtMoney(tourExpenses.reduce((s, e) => s + Number(e.amount), 0))} total
                </span>
              )}
            </span>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setExpModal({
                open: true,
                mode: 'add',
                expense: {
                  expense_date: new Date().toISOString().split('T')[0],
                  tour_id: tour?.id ?? null,
                },
                saving: false,
                error: '',
              })}>
              + Add Expense
            </button>
          </div>

          {tourExpenses.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-body)', fontSize: '0.84rem' }}>
              No expenses recorded for this tour yet.
            </div>
          ) : (
            <>
              {/* Category summary pills */}
              {(() => {
                const byCat: Record<string, number> = {};
                for (const e of tourExpenses) byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount);
                return (
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
                    {Object.entries(byCat).map(([cat, total]) => (
                      <div key={cat} style={{ background: 'var(--bg-overlay)', borderRadius: 'var(--radius-sm)', padding: '0.25rem 0.6rem', display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-muted)' }}>{cat}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: '#f87171', fontWeight: 600 }}>{fmtMoney(total)}</span>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Expense rows */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                {tourExpenses.map(e => (
                  <div key={e.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.45rem 0.6rem', background: 'var(--bg-overlay)', borderRadius: 'var(--radius-sm)' }}>
                    <div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-primary)', fontWeight: 500 }}>{e.category}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'var(--font-body)' }}>
                        {formatShowDate(e.expense_date, { month: 'short', day: 'numeric' })}
                        {e.notes ? ` · ${e.notes}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: '#f87171', fontWeight: 600 }}>
                        {fmtMoney(Number(e.amount))}
                      </span>
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: '0.68rem', padding: '0.15rem 0.4rem' }}
                        onClick={() => setExpModal({ open: true, mode: 'edit', expense: e, saving: false, error: '' })}>
                        Edit
                      </button>
                      <button
                        className="btn btn-danger"
                        style={{ fontSize: '0.68rem', padding: '0.15rem 0.4rem' }}
                        onClick={async () => {
                          if (!confirm('Delete this expense?')) return;
                          const { data: { session } } = await supabase.auth.getSession();
                          await fetch(`/api/expenses/${e.id}`, {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${session!.access_token}` },
                          });
                          if (tour?.id) loadTourExpenses(tour.id);
                        }}>
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

      {/* Outreach Pool */}
      <div className="card" style={{ marginTop: '1.25rem' }}>
        <div className="card-header">
          <span className="card-title">OUTREACH POOL ({pool.length}){pendingCount > 0 && <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}> · {pendingCount} active</span>}</span>
          <button className="btn btn-primary btn-sm" onClick={() => { setShowSearch(true); setSearchTab('db'); setSearchQuery(''); setSearchResults([]); setDiscoverResults([]); setDiscoverErr(''); }}>
            + Add Venue
          </button>
        </div>

        {/* Filter tabs */}
        <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          {FILTER_TABS.map(tab => {
            const count = tab === 'all' ? pool.length : pool.filter(v => v.status === tab).length;
            return (
              <button
                key={tab}
                onClick={() => setPoolFilter(tab)}
                style={{
                  fontFamily: 'var(--font-body)', fontSize: '0.78rem', letterSpacing: '0.08em',
                  textTransform: 'uppercase', padding: '0.3rem 0.65rem',
                  border: `1px solid ${poolFilter === tab ? 'var(--accent)' : 'var(--border)'}`,
                  borderRadius: 'var(--radius-sm)',
                  background: poolFilter === tab ? 'rgba(196,154,60,0.12)' : 'transparent',
                  color: poolFilter === tab ? 'var(--accent)' : 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                {tab === 'all' ? 'All' : STATUS_LABELS[tab as OutreachStatus]} {count > 0 && `(${count})`}
              </button>
            );
          })}
        </div>

        {filteredPool.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-body)', fontSize: '0.84rem', padding: '1rem 0' }}>
            {pool.length === 0
              ? 'No venues in the outreach pool yet. Click "+ Add Venue" to start targeting venues for this tour.'
              : 'No venues matching this filter.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {filteredPool.map((tv: any) => {
              const isOverdue = tv.status === 'follow_up' && tv.updated_at &&
                  (Date.now() - new Date(tv.updated_at).getTime()) >= 7 * 24 * 60 * 60 * 1000;
              return (
              <div key={tv.id} style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto auto auto',
                gap: '0.75rem',
                alignItems: 'start',
                padding: '0.65rem 0.75rem',
                background: 'var(--bg-overlay)',
                borderRadius: 'var(--radius-sm)',
                borderLeft: `3px solid ${isOverdue ? '#ef4444' : STATUS_COLOR[tv.status as OutreachStatus] || 'var(--border)'}`,
              }}>
                {/* Venue info */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      onClick={() => setDrawerVenueId(tv.venue?.id || null)}
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-primary)', fontSize: '0.88rem', fontWeight: 600, textAlign: 'left' }}
                    >
                      {tv.venue?.name}
                    </button>
                    {isOverdue && (
                      <span style={{ background: '#ef4444', color: '#fff', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 700, padding: '0.1rem 0.45rem', fontFamily: 'var(--font-body)', letterSpacing: '0.04em', flexShrink: 0 }}>
                        7d+ no reply
                      </span>
                    )}
                    {tv.venue?.capacity && (
                      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.76rem', color: 'var(--text-muted)', background: 'var(--bg-surface)', padding: '0.1rem 0.35rem', borderRadius: '2px' }}>
                        cap {tv.venue.capacity.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                    {tv.venue?.city}, {tv.venue?.state}
                    {tv.venue?.email && <span> · {tv.venue.email}</span>}
                  </div>
                  {/* Notes */}
                  {editingNotes === tv.id ? (
                    <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.4rem' }}>
                      <input
                        className="input"
                        style={{ fontSize: '0.78rem', padding: '0.3rem 0.5rem', flex: 1 }}
                        value={notesDraft}
                        onChange={e => setNotesDraft(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') saveNotes(tv.id); if (e.key === 'Escape') setEditingNotes(null); }}
                        autoFocus
                        placeholder="Add notes..."
                      />
                      <button className="btn btn-primary btn-sm" onClick={() => saveNotes(tv.id)}>Save</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditingNotes(null)}>✕</button>
                    </div>
                  ) : (
                    <div
                      onClick={() => { setEditingNotes(tv.id); setNotesDraft(tv.notes || ''); }}
                      style={{ marginTop: '0.3rem', fontSize: '0.78rem', color: tv.notes ? 'var(--text-secondary)' : 'var(--text-muted)', cursor: 'pointer', fontStyle: tv.notes ? 'normal' : 'italic' }}
                    >
                      {tv.notes || 'Add notes...'}
                    </div>
                  )}
                  {tv.status !== 'declined' && (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setComposerTourVenue(tv)}
                      style={{ marginTop: '0.35rem', fontSize: '0.7rem', color: '#60a5fa', borderColor: 'rgba(96,165,250,0.35)', padding: '0.15rem 0.5rem' }}
                    >
                      ✉ Email
                    </button>
                  )}
                </div>

                {/* Status selector */}
                <select
                  className="select"
                  style={{ fontSize: '0.84rem', padding: '0.3rem 0.5rem', color: STATUS_COLOR[tv.status as OutreachStatus] }}
                  value={tv.status}
                  onChange={e => updateStatus(tv.id, e.target.value as OutreachStatus)}
                >
                  {(Object.keys(STATUS_LABELS) as OutreachStatus[]).map(s => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>

                {/* Confirm: only show when status is 'confirmed' or 'follow_up' — use booking directly */}
                {tv.status === 'follow_up' && (
                  <Link
                    href={`/bookings/new?venue=${tv.venue?.id || ''}&tour=${tour.id}&act=${tour.act_id}`}
                    className="btn btn-primary btn-sm"
                    style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}
                  >
                    + Book Show
                  </Link>
                )}

                {/* Remove */}
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}
                  onClick={() => removeVenue(tv.id)}
                  title="Remove from pool"
                >
                  ✕
                </button>
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Venue Modal */}
      {showSearch && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: 560, maxHeight: '85vh', display: 'flex', flexDirection: 'column', gap: 0 }}>
            <div className="card-header" style={{ marginBottom: '0.75rem' }}>
              <span className="card-title">ADD VENUE TO POOL</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowSearch(false)}>✕</button>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.85rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.6rem' }}>
              {(['db', 'discover'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setSearchTab(tab)}
                  style={{
                    fontFamily: 'var(--font-body)', fontSize: '0.8rem', letterSpacing: '0.08em',
                    textTransform: 'uppercase', padding: '0.35rem 0.8rem',
                    border: `1px solid ${searchTab === tab ? 'var(--accent)' : 'var(--border)'}`,
                    borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                    background: searchTab === tab ? 'var(--accent-glow)' : 'transparent',
                    color: searchTab === tab ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  {tab === 'db' ? 'My Database' : 'Discover (Google)'}
                </button>
              ))}
            </div>

            {/* DB tab */}
            {searchTab === 'db' && (
              <>
                <input
                  className="input"
                  placeholder="Search by name, city, or state..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  autoFocus
                  style={{ marginBottom: '0.75rem' }}
                />
                <div style={{ overflowY: 'auto', flex: 1 }}>
                  {searching && <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)', padding: '0.5rem' }}>Searching...</div>}
                  {!searching && searchQuery.length >= 2 && searchResults.length === 0 && (
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)', padding: '0.5rem' }}>
                      No venues found in your database.{' '}
                      <button
                        style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '0.82rem', padding: 0 }}
                        onClick={() => setSearchTab('discover')}
                      >
                        Try Discover tab →
                      </button>
                    </div>
                  )}
                  {searchQuery.length < 2 && (
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)', padding: '0.5rem' }}>
                      Type at least 2 characters to search your venue database.
                    </div>
                  )}
                  {searchResults.map(v => {
                    const inPool = alreadyInPool.has(v.id);
                    return (
                      <div key={v.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.55rem 0.6rem', borderRadius: 'var(--radius-sm)', borderBottom: '1px solid var(--border)' }}>
                        <div>
                          <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>{v.name}</div>
                          <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            {v.city}, {v.state}{v.capacity ? ` · cap ${v.capacity.toLocaleString()}` : ''}{v.venue_type ? ` · ${v.venue_type}` : ''}
                          </div>
                        </div>
                        {inPool ? (
                          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: '#34d399' }}>✓ In Pool</span>
                        ) : (
                          <button className="btn btn-secondary btn-sm" disabled={adding === v.id} onClick={() => addVenue(v.id)}>
                            {adding === v.id ? 'Adding...' : 'Add'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Discover tab */}
            {searchTab === 'discover' && (
              <>
                <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-end', marginBottom: '0.75rem' }}>
                  <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                    <label className="field-label">City</label>
                    <input
                      className="input"
                      placeholder="Austin"
                      value={discoverCity}
                      onChange={e => setDiscoverCity(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && discoverVenues()}
                      autoFocus
                    />
                  </div>
                  <div className="field" style={{ width: 80, marginBottom: 0 }}>
                    <label className="field-label">State</label>
                    <input
                      className="input"
                      placeholder="TX"
                      maxLength={2}
                      value={discoverState}
                      onChange={e => setDiscoverState(e.target.value.toUpperCase())}
                      onKeyDown={e => e.key === 'Enter' && discoverVenues()}
                    />
                  </div>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={discoverVenues}
                    disabled={discovering || !discoverCity.trim() || !discoverState.trim()}
                    style={{ flexShrink: 0 }}
                  >
                    {discovering ? 'Searching…' : 'Search'}
                  </button>
                </div>

                {discoverErr && (
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: '#f87171', marginBottom: '0.5rem', padding: '0.5rem', background: 'rgba(239,68,68,0.1)', borderRadius: 'var(--radius-sm)' }}>
                    {discoverErr}
                  </div>
                )}

                <div style={{ overflowY: 'auto', flex: 1 }}>
                  {!discovering && discoverResults.length === 0 && !discoverErr && (
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)', padding: '0.5rem' }}>
                      Enter a city and state to search Google for live music venues, bars, and clubs.
                      Selecting one saves it to your database and adds it to this tour's outreach pool.
                    </div>
                  )}
                  {discoverResults.length > 0 && (
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
                      {searchSummary(discoverResults, discoverResults[0]?.searched_city ?? discoverCity.trim())} — from Google
                    </div>
                  )}
                  {discoverResults.map(p => {
                    const inPool = p.in_pool || [...pool].some(tv => tv.venue?.name?.toLowerCase() === p.name.toLowerCase());
                    return (
                      <div key={p.place_id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', padding: '0.55rem 0.6rem', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            {p.name}
                            {p.already_added && !inPool && <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.76rem', color: 'var(--text-muted)' }}>in DB</span>}
                            {nearbyTag(p) && <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.74rem', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '0 0.4rem', whiteSpace: 'nowrap' }}>{nearbyTag(p)}</span>}
                          </div>
                          <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {p.formatted_address}
                            {p.rating ? ` · ★ ${p.rating}` : ''}
                          </div>
                        </div>
                        <div style={{ flexShrink: 0 }}>
                          {inPool ? (
                            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: '#34d399' }}>✓ In Pool</span>
                          ) : (
                            <button
                              className="btn btn-primary btn-sm"
                              disabled={discoverAdding === p.place_id}
                              onClick={() => addDiscoveredVenue(p)}
                              style={{ fontSize: '0.8rem' }}
                            >
                              {discoverAdding === p.place_id ? 'Adding…' : '+ Add to Pool'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Venue Drawer — only mount when a venue is selected */}
      {drawerVenueId && (
        <VenueDrawer
          venueId={drawerVenueId}
          isOpen={true}
          onClose={() => setDrawerVenueId(null)}
          onSaved={() => { void loadPool(); }}
        />
      )}

      {/* Expense Add/Edit Modal */}
      {expModal.open && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setExpModal(m => ({ ...m, open: false }))}>
          <div
            style={{ background: 'var(--surface)', borderRadius: 12, padding: '1.75rem', width: 400, maxWidth: '94vw' }}
            onClick={e => e.stopPropagation()}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', marginBottom: '1.25rem' }}>
              {expModal.mode === 'add' ? 'Add Expense' : 'Edit Expense'}
            </h2>

            <label style={{ display: 'block', marginBottom: '0.8rem' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>DATE</div>
              <input type="date" className="input" style={{ width: '100%' }}
                value={expModal.expense?.expense_date || ''}
                onChange={e => setExpModal(m => ({ ...m, expense: { ...m.expense, expense_date: e.target.value } }))} />
            </label>

            <label style={{ display: 'block', marginBottom: '0.8rem' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>CATEGORY <span style={{ color: '#f87171' }}>*</span></div>
              <select className="select" style={{ width: '100%' }}
                value={expModal.expense?.category || ''}
                onChange={e => setExpModal(m => ({ ...m, expense: { ...m.expense, category: e.target.value } }))}>
                <option value="">Select…</option>
                {['Gas / Mileage','Hotel / Lodging','Band Member Payments','Food / Meals','Equipment','Other'].map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            <label style={{ display: 'block', marginBottom: '0.8rem' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>AMOUNT <span style={{ color: '#f87171' }}>*</span></div>
              <input type="number" className="input" style={{ width: '100%' }} placeholder="0.00" min="0" step="0.01"
                value={expModal.expense?.amount ?? ''}
                onChange={e => setExpModal(m => ({ ...m, expense: { ...m.expense, amount: Number(e.target.value) } }))} />
            </label>

            <label style={{ display: 'block', marginBottom: '1.25rem' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>NOTES</div>
              <input type="text" className="input" style={{ width: '100%' }} placeholder="Optional"
                value={expModal.expense?.notes || ''}
                onChange={e => setExpModal(m => ({ ...m, expense: { ...m.expense, notes: e.target.value } }))} />
            </label>

            {expModal.error && (
              <div style={{ color: '#f87171', fontFamily: 'var(--font-mono)', fontSize: '0.78rem', marginBottom: '0.75rem' }}>{expModal.error}</div>
            )}

            <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setExpModal(m => ({ ...m, open: false }))}>Cancel</button>
              <button className="btn btn-primary" disabled={expModal.saving}
                onClick={async () => {
                  const exp = expModal.expense;
                  if (!exp?.category)     return setExpModal(m => ({ ...m, error: 'Category is required' }));
                  if (!exp?.amount)       return setExpModal(m => ({ ...m, error: 'Amount is required' }));
                  if (!exp?.expense_date) return setExpModal(m => ({ ...m, error: 'Date is required' }));

                  setExpModal(m => ({ ...m, saving: true, error: '' }));
                  const { data: { session } } = await supabase.auth.getSession();
                  const method = expModal.mode === 'add' ? 'POST' : 'PUT';
                  const url    = expModal.mode === 'add' ? '/api/expenses' : `/api/expenses/${exp.id}`;

                  const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session!.access_token}` },
                    body: JSON.stringify({ ...exp, tour_id: exp.tour_id ?? tour?.id }),
                  });

                  if (!res.ok) {
                    const err = await res.json();
                    return setExpModal(m => ({ ...m, saving: false, error: err.error || 'Save failed' }));
                  }
                  setExpModal(m => ({ ...m, open: false, saving: false }));
                  if (tour?.id) loadTourExpenses(tour.id);
                }}>
                {expModal.saving ? 'Saving…' : expModal.mode === 'add' ? 'Add Expense' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Email Composer for outreach pool venues */}
      {composerTourVenue && tour && (
        <EmailComposer
          tourVenueId={composerTourVenue.id}
          actId={tour.act_id || ''}
          venueId={composerTourVenue.venue?.id}
          contactEmail={composerTourVenue.venue?.email || ''}
          defaultCategory={tvEmailCategory(composerTourVenue.status)}
          onClose={async () => {
  setComposerTourVenue(null);
  loadPool();
}}
        />
      )}

      {/* Delete Tour Confirmation */}
      {showDeleteConfirm && (
        <div className="modal-backdrop">
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h3 className="modal-title">Delete Tour?</h3>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '1.25rem' }}>
              Delete <strong style={{ color: 'var(--text-primary)' }}>{tour?.name}</strong>? This cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowDeleteConfirm(false)} disabled={deleting}>Cancel</button>
              <button className="btn btn-primary" style={{ background: '#ef4444', borderColor: '#ef4444' }} onClick={deleteTour} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
