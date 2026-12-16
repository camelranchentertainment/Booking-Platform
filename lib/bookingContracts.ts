// lib/bookingContracts.ts
//
// Shared (client + server) shape and limits for contract files on a show.
// The browser uploads straight to the private bucket with a one-time signed
// link, because Vercel caps request bodies at 4.5 MB.

import { z } from 'zod';

/** Private bucket with no storage policies; only the service role reaches it. */
export const CONTRACT_BUCKET = 'show-contracts';
export const MAX_CONTRACT_BYTES = 10 * 1024 * 1024;

/** Accepted types and the extension each is stored under. */
export const CONTRACT_TYPES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
} as const;
export type ContractMime = keyof typeof CONTRACT_TYPES;

export const CONTRACT_KINDS = ['sent', 'signed', 'other'] as const;
export type ContractKind = (typeof CONTRACT_KINDS)[number];
export const CONTRACT_KIND_LABELS: Record<ContractKind, string> = {
  sent: 'Sent to venue',
  signed: 'Fully signed',
  other: 'Other',
};

export interface BookingContract {
  id: string;
  kind: ContractKind;
  file_name: string;
  mime_type: ContractMime;
  size_bytes: number;
  created_at: string;
}

const fileName = z.string().trim().min(1).max(200);

export const uploadUrlSchema = z.object({
  bookingId: z.string().uuid(),
  mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png']),
  size: z.number().int().positive().max(MAX_CONTRACT_BYTES),
});

export const saveContractSchema = z.object({
  bookingId: z.string().uuid(),
  path: z.string().min(1).max(200),
  fileName,
  kind: z.enum(CONTRACT_KINDS),
});

/** True for a type the contracts panel accepts. */
export function isContractMime(mime: string): mime is ContractMime {
  return Object.prototype.hasOwnProperty.call(CONTRACT_TYPES, mime);
}

/**
 * Checks a picked file before uploading.
 * @returns a message for the user, or null when the file is fine
 */
export function contractFileProblem(file: { name: string; size: number; type: string }): string | null {
  if (!isContractMime(file.type)) return 'Contracts can be a PDF, JPG or PNG.';
  if (file.size <= 0) return 'That file is empty.';
  if (file.size > MAX_CONTRACT_BYTES) return 'That file is larger than 10 MB.';
  if (file.name.trim().length > 200) return 'That file name is too long. Rename it and try again.';
  return null;
}
