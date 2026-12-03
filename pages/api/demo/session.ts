// pages/api/demo/session.ts
//
// POST { side: 'leader' | 'member' } — public. Hands the visitor's browser a
// one-time token for a read-only demo login; the browser redeems it with
// supabase.auth.verifyOtp and lands on that side's home page. No password is
// ever sent or shown. See lib/server/demoAccounts.ts.
//
// Abuse: the token only opens a read-only demo account (database guard,
// proxy and browser layers in lib/demo.ts), and redemption is rate-limited
// per visitor IP by Supabase Auth. For volume abuse add a Vercel Firewall
// rate-limit rule on this path.
import type { NextApiRequest, NextApiResponse } from 'next';
import { AppError, withHandler } from '../../../lib/apiError';
import { getServiceClient } from '../../../lib/supabase';
import { issueDemoSession, parseDemoSide } from '../../../lib/server/demoAccounts';

/**
 * Issues a demo sign-in token.
 * @returns 200 { tokenHash, home }
 * @throws 400 unknown side · 405 not POST · 503 demo not set up
 */
async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    throw new AppError(405, 'Method not allowed');
  }

  const side = parseDemoSide(req.body?.side);
  if (!side) throw new AppError(400, "side must be 'leader' or 'member'");

  const grant = await issueDemoSession(getServiceClient(), side);
  res.status(200).json(grant);
}

export default withHandler(handler);
