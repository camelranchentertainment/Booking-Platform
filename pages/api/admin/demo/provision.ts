// pages/api/admin/demo/provision.ts
//
// POST { actId } — superadmin only. Creates or repairs the two read-only demo
// logins (band leader and band member) on the chosen band. Safe to run again.
// proxy.ts already restricts /api/admin to superadmins; the route checks again
// because a route must never rely on the proxy alone.
import type { NextApiRequest, NextApiResponse } from 'next';
import { AppError, withHandler } from '../../../../lib/apiError';
import { getServiceClient } from '../../../../lib/supabase';
import { requireSuperadmin } from '../../../../lib/server/requireSuperadmin';
import { provisionDemoAccounts } from '../../../../lib/server/demoAccounts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Sets up the demo logins.
 * @returns 200 { accounts: ProvisionedAccount[] }
 * @throws 400 invalid actId · 401/403 not a superadmin · 404 band not found ·
 *   409 an email already belongs to a real account
 */
async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    throw new AppError(405, 'Method not allowed');
  }

  const service = getServiceClient();
  const adminId = await requireSuperadmin(req, service);

  const actId: unknown = req.body?.actId;
  if (typeof actId !== 'string' || !UUID_RE.test(actId)) throw new AppError(400, 'actId must be a band id');

  const accounts = await provisionDemoAccounts(service, actId);
  console.info('[demo] provisioned demo logins', { adminId, actId, accounts: accounts.map(a => ({ side: a.side, created: a.created })) });
  res.status(200).json({ accounts });
}

export default withHandler(handler);
