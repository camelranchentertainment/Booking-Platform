// __tests__/lib/emailSendAddressMatch.test.ts
// sendActEmail: an email that names no venue, or a venue copy that isn't on a
// tour, still counts on the tour target with the recipient's address (Dec 16
// 2026: a Mint Bar reply and The Mishawaka showed in Sent only).

jest.mock('resend', () => {
  const send = jest.fn().mockResolvedValue({ data: { id: 'resend-1' }, error: null });
  return { Resend: jest.fn().mockImplementation(() => ({ emails: { send } })) };
});
jest.mock('../../lib/gmailSend', () => ({ sendViaGmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../lib/supabase', () => ({ getServiceClient: jest.fn() }));
jest.mock('../../lib/server/emailLinks', () => {
  const actual = jest.requireActual('../../lib/server/emailLinks');
  return { ...actual, resolveEmailLinks: jest.fn(), findVenueTargets: jest.fn(), findAddressTargets: jest.fn() };
});

import { sendActEmail } from '../../lib/emailSend';
import { getServiceClient } from '../../lib/supabase';
import { findAddressTargets, findVenueTargets, resolveEmailLinks } from '../../lib/server/emailLinks';

const TV = 'tv-mint';
const VENUE = 'venue-mint';

function setup() {
  const updates: Array<{ table: string; values: Record<string, unknown>; filters: Array<[string, unknown]> }> = [];
  const inserts: Array<{ table: string; row: Record<string, unknown> }> = [];
  const from = jest.fn((table: string) => {
    const filters: Array<[string, unknown]> = [];
    let update: Record<string, unknown> | null = null;
    const c: Record<string, any> = {};
    c.select = () => c;
    c.eq = (col: string, v: unknown) => (filters.push([col, v]), c);
    c.is = () => c;
    c.update = (v: Record<string, unknown>) => ((update = v), c);
    c.insert = (row: Record<string, unknown>) => {
      inserts.push({ table, row });
      const after: Record<string, any> = { select: () => after, single: () => Promise.resolve({ data: { id: 'log-1' }, error: null }) };
      after.then = (ok: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(ok);
      return after;
    };
    c.single = () => Promise.resolve({ data: table === 'acts' ? { act_name: 'Band', contact_email: null, gmail_address: null } : { tour_id: 't-1', venue: { name: 'The Mint Bar' }, name: 'The Mint Bar' }, error: null });
    c.maybeSingle = () => Promise.resolve({ data: null, error: null });
    c.then = (ok: (v: unknown) => unknown) => {
      if (update) updates.push({ table, values: update, filters });
      return Promise.resolve({ error: null }).then(ok);
    };
    return c;
  });
  (getServiceClient as jest.Mock).mockReturnValue({ from });
  return { updates, inserts };
}

const links = (over: Record<string, string | null> = {}) => ({
  links: { bookingId: null, venueId: null, tourVenueId: null, contactId: null, ...over }, dropped: [],
});

describe('sendActEmail address matching', () => {
  const OLD_ENV = process.env.RESEND_API_KEY;
  beforeAll(() => { process.env.RESEND_API_KEY = 'test-key'; });
  afterAll(() => { process.env.RESEND_API_KEY = OLD_ENV; });
  beforeEach(() => jest.clearAllMocks());

  it('files a reply with no venue against the one target with that address and its venue', async () => {
    const { updates, inserts } = setup();
    (resolveEmailLinks as jest.Mock).mockResolvedValue(links());
    (findAddressTargets as jest.Mock).mockResolvedValue({ targetIds: [TV], venueIds: [VENUE] });

    const r = await sendActEmail({ actId: 'act-1', sentBy: 'u-1', recipient: 'mint@mintbarwyo.com', subject: 'Re: July', body: 'Hi' });

    expect(findAddressTargets).toHaveBeenCalledWith(expect.anything(), 'act-1', 'mint@mintbarwyo.com');
    const log = inserts.find(i => i.table === 'email_log')!.row;
    expect(log.tour_venue_id).toBe(TV);
    expect(log.venue_id).toBe(VENUE);
    const tv = updates.filter(u => u.table === 'tour_venues');
    expect(tv.some(u => 'last_contacted_at' in u.values && u.filters.some(([k, v]) => k === 'id' && v === TV))).toBe(true);
    expect(tv.some(u => u.values.status === 'follow_up')).toBe(true);
    expect(r).toEqual({ email_log_id: 'log-1', venue_id: VENUE, on_tour: true });
  });

  it('falls back to the address when the named venue copy has no targets, keeping the named venue', async () => {
    const { inserts } = setup();
    (resolveEmailLinks as jest.Mock).mockResolvedValue(links({ venueId: 'venue-copy' }));
    (findVenueTargets as jest.Mock).mockResolvedValue([]);
    (findAddressTargets as jest.Mock).mockResolvedValue({ targetIds: [TV], venueIds: [VENUE, 'venue-copy'] });

    const r = await sendActEmail({ actId: 'act-1', sentBy: 'u-1', recipient: 'dmlad@themishawaka.com', subject: 'July', body: 'Hi', venueId: 'venue-copy' });

    const log = inserts.find(i => i.table === 'email_log')!.row;
    expect(log.venue_id).toBe('venue-copy');
    expect(log.tour_venue_id).toBe(TV);
    expect(r.on_tour).toBe(true);
  });

  it('reports a venue that is on no tour so the composer can offer to add it', async () => {
    const { updates } = setup();
    (resolveEmailLinks as jest.Mock).mockResolvedValue(links({ venueId: 'venue-copy' }));
    (findVenueTargets as jest.Mock).mockResolvedValue([]);
    (findAddressTargets as jest.Mock).mockResolvedValue({ targetIds: [], venueIds: ['venue-copy'] });

    const r = await sendActEmail({ actId: 'act-1', sentBy: 'u-1', recipient: 'dmlad@themishawaka.com', subject: 'July', body: 'Hi', venueId: 'venue-copy' });

    expect(r).toEqual({ email_log_id: 'log-1', venue_id: 'venue-copy', on_tour: false });
    expect(updates.filter(u => u.table === 'tour_venues')).toHaveLength(0);
  });

  it('does not look up the address when the venue already has its target', async () => {
    setup();
    (resolveEmailLinks as jest.Mock).mockResolvedValue(links({ venueId: VENUE }));
    (findVenueTargets as jest.Mock).mockResolvedValue([TV]);

    await sendActEmail({ actId: 'act-1', sentBy: 'u-1', recipient: 'mint@mintbarwyo.com', subject: 'July', body: 'Hi', venueId: VENUE });

    expect(findAddressTargets).not.toHaveBeenCalled();
  });

  it('leaves the venue unset when the address matches several venues', async () => {
    const { inserts } = setup();
    (resolveEmailLinks as jest.Mock).mockResolvedValue(links());
    (findAddressTargets as jest.Mock).mockResolvedValue({ targetIds: [], venueIds: ['a', 'b'] });

    const r = await sendActEmail({ actId: 'act-1', sentBy: 'u-1', recipient: 'booking@shared.com', subject: 'Hi', body: 'Hi' });

    expect(inserts.find(i => i.table === 'email_log')!.row.venue_id).toBeNull();
    expect(r).toEqual({ email_log_id: 'log-1', venue_id: null, on_tour: false });
  });
});
