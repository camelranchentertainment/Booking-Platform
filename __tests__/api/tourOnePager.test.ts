// __tests__/api/tourOnePager.test.ts
//
// GET /api/tours/one-pager runs on the service role (bypasses RLS), so the
// route itself must keep members away from money and keep other bands out:
//   * a member never gets the pay/deal columns selected, even with money=1
//   * a band admin gets them only when they ask (money=1)
//   * a caller from another band gets a 404 and no rows are read

jest.mock('../../lib/supabase', () => ({ getServiceClient: jest.fn() }));
jest.mock('@sentry/nextjs', () => ({ captureException: jest.fn() }));

import type { NextApiRequest, NextApiResponse } from 'next';
import handler from '../../pages/api/tours/one-pager';
import { getServiceClient } from '../../lib/supabase';

const TOUR_ID = 'bf0a0867-4efe-405e-9e4f-8a05d9055fab';

type Result = { data: unknown; error: { message: string } | null };

/** PostgREST-style chain that records select strings and resolves to `result`. */
function chain(result: Result, selects: string[] = []) {
  const c: Record<string, unknown> = {};
  c.select = (cols: string) => { selects.push(cols); return c; };
  for (const m of ['eq', 'neq', 'in', 'order']) c[m] = () => c;
  c.maybeSingle = () => Promise.resolve(result);
  c.then = (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return c;
}

interface Setup {
  profile: { act_id: string | null; role: string } | null;
  ownsAct?: boolean;
}

function setup({ profile, ownsAct = false }: Setup) {
  const bookingSelects: string[] = [];
  const tables: string[] = [];
  (getServiceClient as jest.Mock).mockReturnValue({
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'u1' } }, error: null }) },
    from: jest.fn((table: string) => {
      tables.push(table);
      if (table === 'tours') {
        return chain({
          data: {
            id: TOUR_ID, act_id: 'act-1', name: 'High Lonesome', start_date: '2027-07-14', end_date: '2027-07-18',
            description: null, routing_notes: null, act: { act_name: 'Test Band' },
          },
          error: null,
        });
      }
      if (table === 'profiles') return chain({ data: profile, error: null });
      if (table === 'acts') return chain({ data: ownsAct ? { id: 'act-1' } : null, error: null });
      if (table === 'bookings') {
        return chain({
          data: [{
            status: 'confirmed', show_date: '2027-07-16', set_time: null, door_time: null, sound_system: 'house',
            hotel_booked: false, meals_provided: false, drinks_provided: false,
            venue: { name: 'Rustic Pine Tavern', city: 'Dubois', state: 'WY' },
            agreed_amount: 1000, deal_type: 'guarantee', fee: null,
          }],
          error: null,
        }, bookingSelects);
      }
      if (table === 'tour_venues') return chain({ data: [], error: null });
      throw new Error(`unexpected table ${table}`);
    }),
  });
  return { bookingSelects, tables };
}

function call(query: Record<string, string>, headers: Record<string, string> = { authorization: 'Bearer tok' }) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const setHeader = jest.fn();
  const req = { method: 'GET', query, headers } as unknown as NextApiRequest;
  const run = () => handler(req, { status, setHeader } as unknown as NextApiResponse);
  return { run, status, json, setHeader };
}

beforeEach(() => jest.clearAllMocks());

describe('GET /api/tours/one-pager', () => {
  it('never selects money columns for a member, even with money=1', async () => {
    const { bookingSelects } = setup({ profile: { act_id: 'act-1', role: 'member' } });
    const { run, status, json } = call({ tour_id: TOUR_ID, money: '1' });
    await run();
    expect(status).toHaveBeenCalledWith(200);
    expect(bookingSelects.join(' ')).not.toMatch(/agreed_amount|fee|deal_type/);
    const body = json.mock.calls[0][0];
    expect(body.canIncludeMoney).toBe(false);
    expect(body.onePager.includesMoney).toBe(false);
    expect(JSON.stringify(body)).not.toContain('$1,000');
  });

  it('leaves money out for a band admin who did not ask for it', async () => {
    const { bookingSelects } = setup({ profile: { act_id: 'act-1', role: 'band_admin' } });
    const { run, json } = call({ tour_id: TOUR_ID });
    await run();
    expect(bookingSelects.join(' ')).not.toMatch(/agreed_amount/);
    expect(json.mock.calls[0][0].canIncludeMoney).toBe(true);
    expect(json.mock.calls[0][0].onePager.includesMoney).toBe(false);
  });

  it('includes money for a band admin who asked for it', async () => {
    const { bookingSelects } = setup({ profile: { act_id: 'act-1', role: 'band_admin' } });
    const { run, json, setHeader } = call({ tour_id: TOUR_ID, money: '1' });
    await run();
    expect(bookingSelects.join(' ')).toMatch(/agreed_amount/);
    expect(JSON.stringify(json.mock.calls[0][0])).toContain('$1,000 guarantee');
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });

  it('lets the act owner include money', async () => {
    setup({ profile: { act_id: null, role: 'band_admin' }, ownsAct: true });
    const { run, json } = call({ tour_id: TOUR_ID, money: '1' });
    await run();
    expect(json.mock.calls[0][0].onePager.includesMoney).toBe(true);
  });

  it('returns 404 and reads no rows for a caller from another band', async () => {
    const { tables } = setup({ profile: { act_id: 'act-2', role: 'band_admin' } });
    const { run, status } = call({ tour_id: TOUR_ID, money: '1' });
    await run();
    expect(status).toHaveBeenCalledWith(404);
    expect(tables).not.toContain('bookings');
    expect(tables).not.toContain('tour_venues');
  });

  it('holds a superadmin to their own band', async () => {
    setup({ profile: { act_id: 'act-2', role: 'superadmin' } });
    const { run, status } = call({ tour_id: TOUR_ID });
    await run();
    expect(status).toHaveBeenCalledWith(404);
  });

  it('rejects a missing token and a malformed tour id', async () => {
    setup({ profile: { act_id: 'act-1', role: 'band_admin' } });
    const noToken = call({ tour_id: TOUR_ID }, {});
    await noToken.run();
    expect(noToken.status).toHaveBeenCalledWith(401);

    const badId = call({ tour_id: 'not-a-uuid' });
    await badId.run();
    expect(badId.status).toHaveBeenCalledWith(400);
  });
});
