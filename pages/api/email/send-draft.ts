// pages/api/email/send-draft.ts
//
// POST { draftId } — sends a saved draft as it stands, straight from the
// Drafts tab, without opening the composer (Dec 16 2026: Scott had to click
// Edit draft and send from inside it).
//
// Everything comes from the saved row, never the request: recipient, subject,
// body, attachments and the venue / tour target / show it is filed against.
// The body is the composer's plain text, turned into HTML exactly as the
// composer does on Send, so both paths send the same email.
//
// Double sends: two clicks (or two tabs) must not send the email twice. The
// draft is claimed with an optimistic lock on updated_at; only the request
// whose update matches the value it read goes on to send. A failed send leaves
// the draft untouched; a successful one deletes it (the sent row replaces it).

import type { NextApiRequest, NextApiResponse } from 'next';
import { getServiceClient } from '../../../lib/supabase';
import { sendActEmail } from '../../../lib/emailSend';
import { isBandAdminRole } from '../../../lib/server/requireBandAdmin';
import { attachmentListSchema } from '../../../lib/emailAttachments';
import { resolveAttachments, type ResolvedAttachment } from '../../../lib/server/emailAttachments';
import { AppError } from '../../../lib/apiError';
import { GmailReconnectError } from '../../../lib/gmailAuthError';
import { composerTextToHtml } from '../../../lib/domain/emailReply';
import { draftProblem } from '../../../lib/domain/emailDraft';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface DraftRow {
  id: string;
  recipient: string | null;
  subject: string | null;
  body: string | null;
  category: string | null;
  attachments: unknown;
  venue_id: string | null;
  tour_venue_id: string | null;
  booking_id: string | null;
  contact_id: string | null;
  updated_at: string | null;
}

/**
 * Sends one of the caller's band's drafts.
 * 200 { ok, email_log_id, venue_id, on_tour } · 400 bad id · 401 · 403 not a band admin ·
 * 404 no such draft for this band · 409 already being sent, or Gmail needs reconnecting ·
 * 422 draft not ready (no address, subject or body) · 500 send failed (draft kept).
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const draftId: unknown = req.body?.draftId;
  if (typeof draftId !== 'string' || !UUID_RE.test(draftId)) return res.status(400).json({ error: 'draftId required' });

  const service = getServiceClient();
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  const { data: { user } } = await service.auth.getUser(token);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  // The band comes from the caller's profile. Sends as the band (service role) — admins only.
  const { data: profile } = await service.from('profiles').select('act_id, role').eq('id', user.id).single();
  if (!profile?.act_id || !isBandAdminRole(profile.role)) return res.status(403).json({ error: 'Forbidden' });
  const actId: string = profile.act_id;

  const { data: found, error: findErr } = await service.from('email_log')
    .select('id, recipient, subject, body, category, attachments, venue_id, tour_venue_id, booking_id, contact_id, updated_at')
    .eq('id', draftId).eq('act_id', actId).eq('is_draft', true).maybeSingle();
  if (findErr) {
    console.error('[email/send-draft] draft lookup failed', { draftId, message: findErr.message });
    return res.status(500).json({ error: 'Could not load the draft. Try again.' });
  }
  const draft = found as DraftRow | null;
  if (!draft) return res.status(404).json({ error: 'That draft is gone. It may have been sent or deleted already.' });

  const problem = draftProblem(draft);
  if (problem) return res.status(422).json({ error: problem });

  const refs = attachmentListSchema.safeParse(Array.isArray(draft.attachments) ? draft.attachments : []);
  if (!refs.success) return res.status(422).json({ error: 'The draft’s attachments are not valid. Open it, remove them and attach again.' });

  // Claim the draft: only the request whose update matches the updated_at it read goes on.
  const claimedAt = new Date().toISOString();
  let claim = service.from('email_log').update({ updated_at: claimedAt }).eq('id', draft.id).eq('is_draft', true);
  claim = draft.updated_at ? claim.eq('updated_at', draft.updated_at) : claim.is('updated_at', null);
  const { data: claimed, error: claimErr } = await claim.select('id');
  if (claimErr) {
    console.error('[email/send-draft] claim failed', { draftId, message: claimErr.message });
    return res.status(500).json({ error: 'Could not send right now. Try again.' });
  }
  if (!Array.isArray(claimed) || claimed.length === 0) {
    return res.status(409).json({ error: 'This draft changed or is already being sent. Refresh and check Sent.' });
  }

  let attachments: ResolvedAttachment[];
  try {
    attachments = await resolveAttachments(service, actId, refs.data);
  } catch (err) {
    if (err instanceof AppError) return res.status(err.statusCode).json({ error: err.message });
    console.error('[email/send-draft] attachment resolve failed', { draftId, err });
    return res.status(500).json({ error: 'Could not load the attachments. Try again.' });
  }

  const body = draft.body as string;
  let result: Awaited<ReturnType<typeof sendActEmail>>;
  try {
    result = await sendActEmail({
      actId,
      sentBy: user.id,
      recipient: draft.recipient as string,
      subject: draft.subject as string,
      body,
      bodyHtml: composerTextToHtml(body),
      bookingId: draft.booking_id || undefined,
      venueId: draft.venue_id || undefined,
      tourVenueId: draft.tour_venue_id || undefined,
      contactId: draft.contact_id || undefined,
      category: draft.category || undefined,
      attachments,
      attachmentRefs: refs.data,
    });
  } catch (err) {
    if (err instanceof GmailReconnectError) {
      console.warn('[email/send-draft] Gmail needs reconnecting', { actId });
      return res.status(409).json({ error: err.message, code: err.code });
    }
    console.error('[email/send-draft] send failed; draft kept', { draftId, err });
    return res.status(500).json({ error: err instanceof Error && err.message ? err.message : 'Email send failed. The draft is still saved.' });
  }

  // Sent: the new email_log row replaces the draft. A failed delete only logs;
  // the email has gone out and the user can delete the leftover draft.
  const { error: delErr } = await service.from('email_log').delete().eq('id', draft.id).eq('is_draft', true);
  if (delErr) console.error('[email/send-draft] sent, but the draft was not removed', { draftId, message: delErr.message });

  return res.status(200).json({ ok: true, ...result, draft_removed: !delErr });
}
