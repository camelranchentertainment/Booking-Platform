// lib/server/bookingContracts.ts
//
// Server-only helpers for /api/bookings/contracts*. The routes use the service
// role (RLS bypassed), so ownership is checked here on every call.

import { randomUUID } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../apiError';
import { CONTRACT_TYPES, type ContractMime } from '../bookingContracts';
import type { BandAdminContext } from './requireBandAdmin';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FILE_RE = new RegExp(`^${UUID}\\.(pdf|jpg|png)$`);

/**
 * The band a show belongs to, if the caller may manage it.
 * Band admins: their own band. Superadmin: any band (support work).
 * @throws AppError 404 when the show isn't the caller's
 */
export async function contractShowAct(
  service: SupabaseClient, caller: BandAdminContext, bookingId: string,
): Promise<string> {
  let query = service.from('bookings').select('id, act_id').eq('id', bookingId);
  if (caller.role !== 'superadmin') query = query.eq('act_id', caller.actId);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(`Contract show lookup failed: ${error.message}`);
  if (!data?.act_id) throw new AppError(404, 'Show not found');
  return String(data.act_id);
}

/** New random storage path: <act>/<show>/<uuid>.<ext>. The user's file name is never used. */
export function newContractPath(actId: string, bookingId: string, mime: ContractMime): string {
  return `${actId}/${bookingId}/${randomUUID()}.${CONTRACT_TYPES[mime]}`;
}

/** True when `path` is a path newContractPath() could have made for this show. */
export function isContractPath(path: string, actId: string, bookingId: string): boolean {
  const parts = path.split('/');
  return parts.length === 3 && parts[0] === actId && parts[1] === bookingId && FILE_RE.test(parts[2]);
}

/** Real file type from the leading bytes, or null. The browser's claim is not trusted. */
export function sniffContractType(bytes: Uint8Array): ContractMime | null {
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  return null;
}
