import { NextApiRequest, NextApiResponse } from 'next';
import { getServiceClient } from '../../../lib/supabase';
import { sendActEmail, stripHtml } from '../../../lib/emailSend';
import { isBandAdminRole } from '../../../lib/server/requireBandAdmin';
import { attachmentListSchema, type AttachmentRef } from '../../../lib/emailAttachments';
import { resolveAttachments, type ResolvedAttachment } from '../../../lib/server/emailAttachments';
import { AppError } from '../../../lib/apiError';
import { ownedVenueId, ownedContactId } from '../../../lib/server/actOwnership';
import { GmailReconnectError } from '../../../lib/gmailAuthError';


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const {
    to,
    subject,
    html,
    bookingId,
    tourVenueId,
    venueId,
    contactId,
    actId,
    templateId,
    category,
    bodyPreview,
    attachments: rawAttachments,
    replyToEmailId,
  } = req.body;

  if (!to || !subject || !html) {
    return res.status(400).json({ error: 'to, subject, html required' });
  }

  const service = getServiceClient();

  // Authenticate sender
  let userId: string | null = null;
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (token) {
      const { data: { user } } = await service.auth.getUser(token);
      userId = user?.id || null;
    }
  } catch {}

  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  // Resolve caller's act and validate body-supplied actId before any write.
  const { data: callerProfile } = await service
    .from('profiles')
    .select('act_id, role')
    .eq('id', userId)
    .single();

  if (!callerProfile?.act_id) return res.status(403).json({ error: 'Forbidden' });
  // Sends email as the band (service role bypasses RLS) — admins only.
  if (!isBandAdminRole(callerProfile.role)) return res.status(403).json({ error: 'Forbidden' });

  const parsedAttachments = attachmentListSchema.safeParse(rawAttachments ?? []);
  if (!parsedAttachments.success) {
    return res.status(400).json({ error: 'Attachments are not valid. Remove them and attach again.' });
  }
  const attachmentRefs: AttachmentRef[] = parsedAttachments.data;
  if (actId && actId !== callerProfile.act_id) return res.status(403).json({ error: 'Forbidden' });

  const effectiveActId = callerProfile.act_id;

  // Validate tourVenueId ownership before delegating to sendActEmail
  if (tourVenueId) {
    const { data: tvLookup } = await service
      .from('tour_venues')
      .select('tour_id')
      .eq('id', tourVenueId)
      .single();
    if (!tvLookup) return res.status(403).json({ error: 'Forbidden' });
    const { data: tourCheck } = await service
      .from('tours')
      .select('id')
      .eq('id', tvLookup.tour_id)
      .eq('act_id', effectiveActId)
      .single();
    if (!tourCheck) return res.status(403).json({ error: 'Forbidden' });
  }

  // Only link the email to a venue/contact this band owns. A foreign id is
  // dropped (the email still sends) rather than refused, so a stale picker
  // can't block a send — but it can no longer attach another band's record.
  let safeVenueId: string | null;
  let safeContactId: string | null;
  try {
    [safeVenueId, safeContactId] = await Promise.all([
      ownedVenueId(service, effectiveActId, venueId),
      ownedContactId(service, effectiveActId, contactId),
    ]);
  } catch (err) {
    console.error('[email/send] ownership check failed:', err);
    return res.status(500).json({ error: 'Could not send right now. Try again.' });
  }
  if (venueId && !safeVenueId) console.warn('[email/send] dropped venueId not owned by caller act');

  // Replying to a received email: thread the reply onto it in Gmail. Only an email this band
  // received counts; anything else is ignored (the email still sends, unthreaded).
  let replyToGmailMessageId: string | undefined;
  if (typeof replyToEmailId === 'string' && UUID_RE.test(replyToEmailId)) {
    const { data: original, error: originalErr } = await service.from('email_log')
      .select('message_id').eq('id', replyToEmailId).eq('act_id', effectiveActId).eq('direction', 'received').maybeSingle();
    if (originalErr) console.error('[email/send] reply lookup failed:', originalErr.message);
    else if (original?.message_id) replyToGmailMessageId = original.message_id as string;
    else console.warn('[email/send] replyToEmailId is not a received email of this band; sending unthreaded');
  }

  let attachments: ResolvedAttachment[] = [];
  try {
    attachments = await resolveAttachments(service, effectiveActId, attachmentRefs);
  } catch (err) {
    if (err instanceof AppError) return res.status(err.statusCode).json({ error: err.message });
    console.error('[email/send] attachment resolve failed:', err);
    return res.status(500).json({ error: 'Could not load the attachments. Try again.' });
  }

  try {
    const { email_log_id, venue_id, on_tour } = await sendActEmail({
      actId: effectiveActId,
      sentBy: userId,
      recipient: to,
      subject,
      body: bodyPreview || stripHtml(html),
      bodyHtml: html,
      bookingId: bookingId || undefined,
      venueId: safeVenueId || undefined,
      tourVenueId: tourVenueId || undefined,
      contactId: safeContactId || undefined,
      templateId: templateId || undefined,
      category: category || undefined,
      attachments,
      attachmentRefs,
      replyToGmailMessageId,
    });

    // venue_id + on_tour let the composer offer "Add to a tour" for a venue
    // that isn't a tour target yet.
    return res.status(200).json({ ok: true, email_log_id, venue_id, on_tour });
  } catch (err: any) {
    if (err instanceof GmailReconnectError) {
      console.warn('[email/send] Gmail needs reconnecting', { actId: effectiveActId });
      return res.status(409).json({ error: err.message, code: err.code });
    }
    console.error('[email/send] send failed:', err);
    return res.status(500).json({ error: err?.message || 'Email send failed' });
  }
}
