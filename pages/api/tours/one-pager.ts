// pages/api/tours/one-pager.ts
//
// GET /api/tours/one-pager?tour_id=<uuid>[&money=1][&today=YYYY-MM-DD]
//
// Returns the printable tour one-pager for a tour of the caller's band.
// Members get it without pay or deal terms, always; a band admin gets them
// only with money=1. Access and money rules live in
// lib/server/tourOnePagerData.ts.

import type { NextApiRequest, NextApiResponse } from 'next';
import { getServiceClient } from '../../../lib/supabase';
import { AppError, withHandler } from '../../../lib/apiError';
import { loadTourOnePager } from '../../../lib/server/tourOnePagerData';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

/** The caller's local date when it is a real YYYY-MM-DD, else today in UTC. */
function todayFrom(value: string): string {
  if (DAY.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))) return value;
  return new Date().toISOString().slice(0, 10);
}

async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    throw new AppError(405, 'Method not allowed');
  }

  const token = req.headers.authorization?.replace('Bearer ', '').trim();
  if (!token) throw new AppError(401, 'Unauthorized');

  const service = getServiceClient();
  const { data: { user }, error: authErr } = await service.auth.getUser(token);
  if (authErr || !user) throw new AppError(401, 'Unauthorized');

  const tourId = single(req.query.tour_id);
  if (!UUID.test(tourId)) throw new AppError(400, 'A valid tour_id is required');

  const result = await loadTourOnePager(
    service,
    tourId,
    user.id,
    single(req.query.money) === '1',
    todayFrom(single(req.query.today)),
  );

  // Per-user content that may hold pay terms: never cache it anywhere shared.
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json(result);
}

export default withHandler(handler);
