import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';
import { getServiceClient } from '../../../../lib/supabase';
import { AppError, withHandler } from '../../../../lib/apiError';
import { requireBandAdmin } from '../../../../lib/server/requireBandAdmin';
import { CONTRACT_BUCKET } from '../../../../lib/bookingContracts';

/** Long enough to open the file, short enough that a copied link is soon dead. */
const LINK_SECONDS = 60;

/**
 * GET    /api/bookings/contracts/:id → 200 { url }  short-lived link to the file
 * DELETE /api/bookings/contracts/:id → 200 { ok }   takes it off the show; row and file are kept
 *
 * Band admins (own band) and superadmin only.
 * @throws AppError 400 bad id, 401/403 auth, 404 not found or another band's
 */
export default withHandler(async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'DELETE') throw new AppError(405, 'Method not allowed');
  const service = getServiceClient();
  const caller = await requireBandAdmin(req, service);
  const id = z.string().uuid().safeParse(req.query.id);
  if (!id.success) throw new AppError(400, 'Contract id is required');

  let query = service.from('booking_contracts').select('id, storage_path').eq('id', id.data).is('deleted_at', null);
  if (caller.role !== 'superadmin') query = query.eq('act_id', caller.actId);
  const { data: contract, error: lookupError } = await query.maybeSingle();
  if (lookupError) throw new Error(`Contract lookup failed: ${lookupError.message}`);
  if (!contract) throw new AppError(404, 'Contract not found');

  if (req.method === 'GET') {
    const { data, error } = await service.storage.from(CONTRACT_BUCKET).createSignedUrl(contract.storage_path, LINK_SECONDS);
    if (error || !data) throw new Error(`Contract link failed: ${error?.message ?? 'no data'}`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ url: data.signedUrl });
    return;
  }

  const { error } = await service.from('booking_contracts')
    .update({ deleted_at: new Date().toISOString(), deleted_by: caller.userId }).eq('id', contract.id);
  if (error) throw new Error(`Contract remove failed: ${error.message}`);
  console.info('[contracts] removed', { contractId: contract.id, userId: caller.userId });
  res.status(200).json({ ok: true });
});
