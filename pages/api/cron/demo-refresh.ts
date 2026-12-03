// pages/api/cron/demo-refresh.ts — nightly upkeep for the public demo band.
//
// 1. Moves every date on each demo band forward to today
//    (public.refresh_all_demo_dates, supabase/migrations/20261203160000_*),
//    so its upcoming shows never slide into the past.
// 2. Removes any 2FA factor a visitor managed to add to a shared demo login.
//    The browser refuses that (lib/demo.ts), but someone calling Supabase Auth
//    directly could still do it, and a factor would get in the way of the
//    one-click entry.
//
// Scheduled just after midnight UTC (vercel.json). Hobby crons can fire up to
// an hour late, so this still runs long before the tour-status cron at 08:00,
// which must never see a demo show as past. Vercel calls it with
// Authorization: Bearer $CRON_SECRET.
import { timingSafeEqual } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getServiceClient } from '../../../lib/supabase';

interface ShiftRow {
  act_id: string;
  shifted_days: number;
}

/** Constant-time check of the cron secret. False when no secret is configured. */
export function isAuthorizedCron(authorization: string | undefined, secret: string | undefined): boolean {
  if (!secret || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(authorization);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/**
 * Deletes every MFA factor on the demo logins.
 * @returns how many factors were removed
 */
async function clearDemoFactors(service: SupabaseClient): Promise<number> {
  const { data: ids, error } = await service.rpc('demo_user_ids');
  if (error) throw new Error(`demo_user_ids: ${error.message}`);

  let removed = 0;
  for (const userId of (ids ?? []) as string[]) {
    const { data, error: listErr } = await service.auth.admin.mfa.listFactors({ userId });
    if (listErr) throw new Error(`listFactors ${userId}: ${listErr.message}`);
    for (const factor of data?.factors ?? []) {
      const { error: delErr } = await service.auth.admin.mfa.deleteFactor({ id: factor.id, userId });
      if (delErr) throw new Error(`deleteFactor ${factor.id}: ${delErr.message}`);
      removed += 1;
    }
  }
  return removed;
}

/**
 * Nightly demo upkeep.
 * @returns 200 { ok, bands: [{ act_id, shifted_days }], factorsRemoved }
 * @throws 401 without the cron secret · 500 if a step fails (logged; the date
 *   shift is one transaction, so a failure never leaves dates half-moved)
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (!isAuthorizedCron(req.headers.authorization, process.env.CRON_SECRET)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const service = getServiceClient();
  try {
    const { data, error } = await service.rpc('refresh_all_demo_dates');
    if (error) throw new Error(`refresh_all_demo_dates: ${error.message}`);
    const bands = (data ?? []) as ShiftRow[];

    const factorsRemoved = await clearDemoFactors(service);

    console.info('[demo-refresh cron]', { bands, factorsRemoved });
    res.status(200).json({ ok: true, bands, factorsRemoved, timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('[demo-refresh cron] failed', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Demo refresh failed' });
  }
}
