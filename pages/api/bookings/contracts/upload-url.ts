import type { NextApiRequest, NextApiResponse } from 'next';
import { getServiceClient } from '../../../../lib/supabase';
import { AppError, withHandler } from '../../../../lib/apiError';
import { requireBandAdmin } from '../../../../lib/server/requireBandAdmin';
import { contractShowAct, newContractPath } from '../../../../lib/server/bookingContracts';
import { CONTRACT_BUCKET, uploadUrlSchema } from '../../../../lib/bookingContracts';

/**
 * POST /api/bookings/contracts/upload-url  { bookingId, mimeType, size }
 *
 * Step 1 of adding a contract: a one-time link the browser uploads the file to.
 * Nothing shows on the show until step 2 (POST /api/bookings/contracts).
 *
 * @returns 200 { path, token }
 * @throws AppError 400 bad file, 401/403 auth, 404 show not in caller's band
 */
export default withHandler(async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') throw new AppError(405, 'Method not allowed');
  const service = getServiceClient();
  const caller = await requireBandAdmin(req, service);

  const body = uploadUrlSchema.safeParse(req.body);
  if (!body.success) throw new AppError(400, 'Contracts can be a PDF, JPG or PNG up to 10 MB.');
  const { bookingId, mimeType } = body.data;
  const actId = await contractShowAct(service, caller, bookingId);

  const path = newContractPath(actId, bookingId, mimeType);
  const { data, error } = await service.storage.from(CONTRACT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(`Contract upload link failed: ${error?.message ?? 'no data'}`);

  res.status(200).json({ path, token: data.token });
});
