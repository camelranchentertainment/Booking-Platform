// lib/server/tourOnePagerData.ts
//
// Loads a tour's one-pager for the signed-in caller through the service role
// (which bypasses RLS), so every access rule is enforced here:
//
//   * The caller must belong to the tour's band: their profile's act_id is the
//     tour's act_id, or they own the act. A superadmin is held to their own
//     band, as in lib/server/tourAccess.ts. Anyone else gets a 404, so a tour
//     id from another band reveals nothing.
//   * Pay and deal terms are for band admins only. For a member the money
//     columns are never selected, so they cannot leak whatever the request
//     asks for. An admin gets them only when they ask (`wantMoney`).

import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../apiError';
import { isBandAdminRole } from './requireBandAdmin';
import {
  buildTourOnePager,
  type OnePagerBookingInput,
  type OnePagerTargetInput,
  type OnePagerTourInput,
  type TourOnePager,
} from '../tourOnePager';

/** Booking columns every band member may see on the sheet. */
export const ONE_PAGER_BASE_BOOKING_COLUMNS =
  'status, show_date, set_time, door_time, sound_system, hotel_booked, meals_provided, drinks_provided, venue:venues(name, city, state)';
/** Pay and deal columns, selected only for a band admin who asked for them. */
export const ONE_PAGER_MONEY_BOOKING_COLUMNS = 'agreed_amount, fee, deal_type';

export interface TourOnePagerResult {
  onePager: TourOnePager;
  /** True when the caller may switch pay and deal terms on (band admins). */
  canIncludeMoney: boolean;
}

interface CallerAccess {
  canIncludeMoney: boolean;
}

/**
 * Decides whether `userId` may see the tour's one-pager, and whether they may
 * include money on it.
 *
 * @returns null when the caller is not part of the tour's band
 * @throws AppError 500 when a lookup fails
 */
async function callerAccess(
  service: SupabaseClient,
  actId: string,
  userId: string,
): Promise<CallerAccess | null> {
  const { data: profile, error: profileErr } = await service
    .from('profiles')
    .select('act_id, role')
    .eq('id', userId)
    .maybeSingle();
  if (profileErr) {
    console.error('[tour one-pager] profile lookup failed', { userId, error: profileErr.message });
    throw new AppError(500, 'Could not check access to this tour');
  }
  const p = profile as { act_id: string | null; role: string | null } | null;
  if (p && p.act_id === actId) return { canIncludeMoney: isBandAdminRole(p.role) };

  const { data: owned, error: ownerErr } = await service
    .from('acts')
    .select('id')
    .eq('id', actId)
    .eq('owner_id', userId)
    .maybeSingle();
  if (ownerErr) {
    console.error('[tour one-pager] act owner lookup failed', { userId, error: ownerErr.message });
    throw new AppError(500, 'Could not check access to this tour');
  }
  return owned ? { canIncludeMoney: true } : null;
}

/**
 * Builds the one-pager for a tour.
 *
 * @param service   service-role client
 * @param tourId    tour id from the request (checked here, never trusted)
 * @param userId    the signed-in caller, from the verified token
 * @param wantMoney the caller asked to include pay and deal terms
 * @param today     YYYY-MM-DD shown as "Tour plan as of"
 * @throws AppError 404 when the tour does not exist or is not the caller's band's
 * @throws AppError 500 when a lookup fails
 */
export async function loadTourOnePager(
  service: SupabaseClient,
  tourId: string,
  userId: string,
  wantMoney: boolean,
  today: string,
): Promise<TourOnePagerResult> {
  const { data: tourRow, error: tourErr } = await service
    .from('tours')
    .select('id, act_id, name, start_date, end_date, description, routing_notes, act:acts(act_name)')
    .eq('id', tourId)
    .maybeSingle();
  if (tourErr) {
    console.error('[tour one-pager] tour lookup failed', { tourId, error: tourErr.message });
    throw new AppError(500, 'Could not load the tour');
  }
  const tour = tourRow as (OnePagerTourInput & {
    act_id: string | null;
    act: { act_name: string | null } | null;
  }) | null;
  if (!tour?.act_id) throw new AppError(404, 'Tour not found');

  const access = await callerAccess(service, tour.act_id, userId);
  if (!access) throw new AppError(404, 'Tour not found');

  const includeMoney = access.canIncludeMoney && wantMoney;
  const bookingColumns = includeMoney
    ? `${ONE_PAGER_BASE_BOOKING_COLUMNS}, ${ONE_PAGER_MONEY_BOOKING_COLUMNS}`
    : ONE_PAGER_BASE_BOOKING_COLUMNS;

  const [bookingsRes, targetsRes] = await Promise.all([
    service
      .from('bookings')
      .select(bookingColumns)
      .eq('tour_id', tourId)
      .eq('act_id', tour.act_id)
      .neq('status', 'cancelled')
      .order('show_date', { ascending: true }),
    service
      .from('tour_venues')
      .select('status, venue:venues(name, city, state)')
      .eq('tour_id', tourId)
      .in('status', ['target', 'follow_up'])
      .order('created_at', { ascending: true }),
  ]);
  if (bookingsRes.error || targetsRes.error) {
    console.error('[tour one-pager] row lookup failed', {
      tourId,
      bookings: bookingsRes.error?.message,
      targets: targetsRes.error?.message,
    });
    throw new AppError(500, 'Could not load the tour');
  }

  // The select strings are built at runtime, so supabase-js can't infer row
  // types; the casts name the columns selected above (money ones optional).
  const onePager = buildTourOnePager({
    tour,
    bandName: tour.act?.act_name ?? null,
    bookings: (bookingsRes.data ?? []) as unknown as OnePagerBookingInput[],
    targets: (targetsRes.data ?? []) as unknown as OnePagerTargetInput[],
    includeMoney,
    today,
  });
  return { onePager, canIncludeMoney: access.canIncludeMoney };
}
