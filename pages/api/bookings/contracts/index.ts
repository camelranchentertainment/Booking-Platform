import type { NextApiRequest, NextApiResponse } from 'next';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { getServiceClient } from '../../../../lib/supabase';
import { AppError, withHandler } from '../../../../lib/apiError';
import { requireBandAdmin, type BandAdminContext } from '../../../../lib/server/requireBandAdmin';
import { contractShowAct, isContractPath, sniffContractType } from '../../../../lib/server/bookingContracts';
import { CONTRACT_BUCKET, MAX_CONTRACT_BYTES, saveContractSchema } from '../../../../lib/bookingContracts';

/** storage_path is deliberately left out: the browser never needs it. */
const COLUMNS = 'id, kind, file_name, mime_type, size_bytes, created_at';

/** Removes a rejected upload. Best effort: a leftover private file is only storage. */
async function discard(service: SupabaseClient, path: string): Promise<void> {
  const { error } = await service.storage.from(CONTRACT_BUCKET).remove([path]);
  if (error) console.error('[contracts] could not remove rejected upload', { error: error.message });
}

async function list(req: NextApiRequest, res: NextApiResponse, service: SupabaseClient, caller: BandAdminContext) {
  const bookingId = z.string().uuid().safeParse(req.query.bookingId);
  if (!bookingId.success) throw new AppError(400, 'bookingId is required');
  const actId = await contractShowAct(service, caller, bookingId.data);

  const { data, error } = await service.from('booking_contracts').select(COLUMNS)
    .eq('booking_id', bookingId.data).eq('act_id', actId).is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`Contract list failed: ${error.message}`);
  res.status(200).json({ contracts: data ?? [] });
}

async function save(req: NextApiRequest, res: NextApiResponse, service: SupabaseClient, caller: BandAdminContext) {
  const body = saveContractSchema.safeParse(req.body);
  if (!body.success) throw new AppError(400, 'That contract could not be saved. Try uploading it again.');
  const { bookingId, path, fileName, kind } = body.data;
  const actId = await contractShowAct(service, caller, bookingId);
  if (!isContractPath(path, actId, bookingId)) throw new AppError(400, 'That upload does not belong to this show.');

  // A file that is already on record must never reach discard() below.
  const { data: existing, error: lookupError } = await service.from('booking_contracts')
    .select('id').eq('storage_path', path).maybeSingle();
  if (lookupError) throw new Error(`Contract lookup failed: ${lookupError.message}`);
  if (existing) throw new AppError(409, 'That contract is already on this show.');

  const { data: file, error: downloadError } = await service.storage.from(CONTRACT_BUCKET).download(path);
  if (downloadError || !file) throw new AppError(400, 'The upload did not finish. Try again.');

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffContractType(bytes);
  if (!mime || bytes.length > MAX_CONTRACT_BYTES) {
    await discard(service, path);
    throw new AppError(400, 'That file is not a readable PDF, JPG or PNG up to 10 MB.');
  }

  const { data, error } = await service.from('booking_contracts').insert({
    act_id: actId, booking_id: bookingId, kind, file_name: fileName, storage_path: path,
    mime_type: mime, size_bytes: bytes.length, uploaded_by: caller.userId,
  }).select(COLUMNS).single();
  // 23505: a double-submit saved it first. The file is in use, so keep it.
  if (error?.code === '23505') throw new AppError(409, 'That contract is already on this show.');
  if (error) {
    await discard(service, path);
    throw new Error(`Contract insert failed: ${error.message}`);
  }
  console.info('[contracts] added', { bookingId, contractId: data.id, userId: caller.userId });
  res.status(201).json({ contract: data });
}

/**
 * GET  /api/bookings/contracts?bookingId=…            → 200 { contracts }
 * POST /api/bookings/contracts { bookingId, path, fileName, kind } → 201 { contract }
 *
 * POST is step 2 of adding a contract: checks what was actually uploaded and
 * records it on the show. Band admins (own band) and superadmin only.
 *
 * @throws AppError 400 bad input/file, 401/403 auth, 404 show, 409 already saved
 */
export default withHandler(async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') throw new AppError(405, 'Method not allowed');
  const service = getServiceClient();
  const caller = await requireBandAdmin(req, service);
  await (req.method === 'GET' ? list : save)(req, res, service, caller);
});
