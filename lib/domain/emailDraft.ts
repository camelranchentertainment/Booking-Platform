// lib/domain/emailDraft.ts
//
// Pure rules for email addresses and saved drafts, shared by the browser
// (Drafts tab Send button) and the server (/api/email/send-draft), so both
// agree on when a draft is ready to go out.

/** The bare, lower-cased address out of a recipient such as `"Dan" <dan@venue.com>`; null when there isn't exactly one. */
export function plainAddress(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const angled = raw.match(/<([^<>\s]+@[^<>\s]+)>/);
  const bare = angled ? angled[1] : raw.trim();
  return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(bare) ? bare.toLowerCase() : null;
}

/** The fields of a saved draft that decide whether it can be sent. */
export interface DraftFields {
  recipient: string | null;
  subject: string | null;
  body: string | null;
}

/** What is missing before a draft can go out, in the user's words; null when it is ready. */
export function draftProblem(d: DraftFields): string | null {
  if (!plainAddress(d.recipient)) return 'Add the recipient’s email address first (Edit draft).';
  if (!d.subject?.trim()) return 'Add a subject first (Edit draft).';
  if (!d.body?.trim()) return 'The draft is empty. Write it first (Edit draft).';
  return null;
}
