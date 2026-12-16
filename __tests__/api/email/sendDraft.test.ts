// __tests__/api/email/sendDraft.test.ts
// POST /api/email/send-draft: sends a saved draft from the Drafts tab using
// only the saved row, claims it so two clicks can't send twice, keeps the
// draft when the send fails and removes it once sent.

jest.mock('../../../lib/supabase', () => ({ getServiceClient: jest.fn() }));
jest.mock('../../../lib/emailSend', () => ({ sendActEmail: jest.fn() }));
jest.mock('../../../lib/server/emailAttachments', () => ({ resolveAttachments: jest.fn().mockResolvedValue([]) }));

import type { NextApiRequest, NextApiResponse } from 'next';
import handler from '../../../pages/api/email/send-draft';
import { getServiceClient } from '../../../lib/supabase';
import { sendActEmail } from '../../../lib/emailSend';
import { GmailReconnectError } from '../../../lib/gmailAuthError';

const DRAFT = '0b0e2f4a-1111-4222-8333-444455556666';
const ACT = 'act-1';

const baseDraft = {
  id: DRAFT, recipient: 'info@jacksdenton.com', subject: 'April 2027 Texas Dates', body: 'Hello,\nOpen nights <Apr 7>',
  category: 'follow_up_2', attachments: [], venue_id: 'v-1', tour_venue_id: 'tv-1', booking_id: null, contact_id: null,
  updated_at: '2026-12-16T18:02:00.123456+00:00',
};

function setup(opts: { role?: string; draft?: Record<string, unknown> | null; claimRows?: number; deleteError?: boolean } = {}) {
  const ops: Array<{ op: string; filters: Array<[string, string, unknown]>; values?: unknown }> = [];
  const emailLog = () => {
    const rec = { op: 'select', filters: [] as Array<[string, string, unknown]>, values: undefined as unknown };
    ops.push(rec);
    const c: any = {
      select: () => {
        if (rec.op === 'update') {
          const n = opts.claimRows ?? 1;
          return Promise.resolve({ data: Array.from({ length: n }, () => ({ id: DRAFT })), error: null });
        }
        return c;
      },
      update: (v: unknown) => { rec.op = 'update'; rec.values = v; return c; },
      delete: () => { rec.op = 'delete'; return c; },
      eq: (col: string, v: unknown) => { rec.filters.push(['eq', col, v]); return c; },
      is: (col: string, v: unknown) => { rec.filters.push(['is', col, v]); return c; },
      maybeSingle: () => Promise.resolve({ data: opts.draft === undefined ? baseDraft : opts.draft, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ error: opts.deleteError ? { message: 'boom' } : null }).then(ok),
    };
    return c;
  };
  (getServiceClient as jest.Mock).mockReturnValue({
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'u-1' } } }) },
    from: jest.fn((table: string) => {
      if (table === 'profiles') {
        const p: any = { select: () => p, eq: () => p, single: () => Promise.resolve({ data: { act_id: ACT, role: opts.role ?? 'band_admin' } }) };
        return p;
      }
      if (table === 'email_log') return emailLog();
      throw new Error(`unexpected table ${table}`);
    }),
  });
  return { ops };
}

function call(body: Record<string, unknown> = { draftId: DRAFT }) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const req = { method: 'POST', body, headers: { authorization: 'Bearer tok' } } as unknown as NextApiRequest;
  return { run: () => handler(req, { status } as unknown as NextApiResponse), status, json };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  (sendActEmail as jest.Mock).mockResolvedValue({ email_log_id: 'log-9', venue_id: 'v-1', on_tour: true });
});
afterEach(() => jest.restoreAllMocks());

describe('POST /api/email/send-draft', () => {
  it("sends the saved draft as the band, from the saved row only, then removes the draft", async () => {
    const { ops } = setup();
    const { run, status, json } = call({ draftId: DRAFT, recipient: 'attacker@evil.com' });
    await run();
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ ok: true, email_log_id: 'log-9', draft_removed: true }));
    const args = (sendActEmail as jest.Mock).mock.calls[0][0];
    expect(args).toEqual(expect.objectContaining({
      actId: ACT, sentBy: 'u-1', recipient: 'info@jacksdenton.com', subject: 'April 2027 Texas Dates',
      venueId: 'v-1', tourVenueId: 'tv-1', category: 'follow_up_2',
    }));
    // Same HTML the composer sends: typed markup is escaped, lines kept.
    expect(args.bodyHtml).toContain('&lt;Apr 7&gt;');
    // The lookup is scoped to the caller's band and to drafts.
    expect(ops[0].filters).toEqual(expect.arrayContaining([['eq', 'act_id', ACT], ['eq', 'is_draft', true], ['eq', 'id', DRAFT]]));
    // Claimed with the updated_at it read, then deleted.
    const claim = ops.find(o => o.op === 'update')!;
    expect(claim.filters).toContainEqual(['eq', 'updated_at', baseDraft.updated_at]);
    expect(ops.some(o => o.op === 'delete' && o.filters.some(([, c, v]) => c === 'is_draft' && v === true))).toBe(true);
  });

  it('refuses a second send of the same draft (claim matched nothing)', async () => {
    const { ops } = setup({ claimRows: 0 });
    const { run, status } = call();
    await run();
    expect(status).toHaveBeenCalledWith(409);
    expect(sendActEmail).not.toHaveBeenCalled();
    expect(ops.some(o => o.op === 'delete')).toBe(false);
  });

  it('keeps the draft when the send fails', async () => {
    const { ops } = setup();
    (sendActEmail as jest.Mock).mockRejectedValue(new Error('Resend down'));
    const { run, status } = call();
    await run();
    expect(status).toHaveBeenCalledWith(500);
    expect(ops.some(o => o.op === 'delete')).toBe(false);
  });

  it('says Gmail needs reconnecting, keeping the draft', async () => {
    const { ops } = setup();
    (sendActEmail as jest.Mock).mockRejectedValue(new GmailReconnectError());
    const { run, status, json } = call();
    await run();
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 'GMAIL_RECONNECT' }));
    expect(ops.some(o => o.op === 'delete')).toBe(false);
  });

  it('refuses a draft with no address, without claiming or sending', async () => {
    const { ops } = setup({ draft: { ...baseDraft, recipient: null } });
    const { run, status } = call();
    await run();
    expect(status).toHaveBeenCalledWith(422);
    expect(sendActEmail).not.toHaveBeenCalled();
    expect(ops.some(o => o.op === 'update')).toBe(false);
  });

  it("404s a draft that isn't this band's (or is gone)", async () => {
    setup({ draft: null });
    const { run, status } = call();
    await run();
    expect(status).toHaveBeenCalledWith(404);
    expect(sendActEmail).not.toHaveBeenCalled();
  });

  it('is band admins only', async () => {
    setup({ role: 'member' });
    const { run, status } = call();
    await run();
    expect(status).toHaveBeenCalledWith(403);
    expect(sendActEmail).not.toHaveBeenCalled();
  });

  it('400s a malformed draft id', async () => {
    setup();
    const { run, status } = call({ draftId: 'nope' });
    await run();
    expect(status).toHaveBeenCalledWith(400);
  });

  it('still answers 200 when the email went out but the draft could not be removed', async () => {
    setup({ deleteError: true });
    const { run, status, json } = call();
    await run();
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ draft_removed: false }));
  });
});
