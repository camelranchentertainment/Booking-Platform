// __tests__/api/demoRefreshCron.test.ts — GET /api/cron/demo-refresh
jest.mock('../../lib/supabase', () => ({ getServiceClient: jest.fn() }));

import type { NextApiRequest, NextApiResponse } from 'next';
import handler, { isAuthorizedCron } from '../../pages/api/cron/demo-refresh';
import { getServiceClient } from '../../lib/supabase';

function service(opts: {
  shift?: { data: unknown; error: unknown };
  ids?: string[];
  factors?: Record<string, Array<{ id: string }>>;
}) {
  const deleteFactor = jest.fn(async () => ({ error: null }));
  const svc = {
    rpc: jest.fn(async (name: string) =>
      name === 'refresh_all_demo_dates'
        ? opts.shift ?? { data: [{ act_id: 'a', shifted_days: 1 }], error: null }
        : { data: opts.ids ?? [], error: null }),
    auth: {
      admin: {
        mfa: {
          listFactors: jest.fn(async ({ userId }: { userId: string }) => ({
            data: { factors: opts.factors?.[userId] ?? [] },
            error: null,
          })),
          deleteFactor,
        },
      },
    },
  };
  (getServiceClient as jest.Mock).mockReturnValue(svc);
  return { svc, deleteFactor };
}

async function run(authorization?: string) {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    status(c: number) { this.statusCode = c; return this; },
    json(b: unknown) { this.body = b; return this; },
  };
  await handler({ method: 'GET', headers: { authorization } } as unknown as NextApiRequest, res as unknown as NextApiResponse);
  return res;
}

describe('isAuthorizedCron', () => {
  it('matches only the exact bearer secret, and never without a secret', () => {
    expect(isAuthorizedCron('Bearer s3cret', 's3cret')).toBe(true);
    expect(isAuthorizedCron('Bearer wrong', 's3cret')).toBe(false);
    expect(isAuthorizedCron('Bearer s3cret!', 's3cret')).toBe(false);
    expect(isAuthorizedCron(undefined, 's3cret')).toBe(false);
    expect(isAuthorizedCron('Bearer ', undefined)).toBe(false);
  });
});

describe('demo-refresh cron', () => {
  const OLD = process.env.CRON_SECRET;
  const log = jest.spyOn(console, 'info').mockImplementation(() => undefined);
  const err = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  beforeAll(() => { process.env.CRON_SECRET = 'cron-secret'; });
  afterAll(() => { process.env.CRON_SECRET = OLD; log.mockRestore(); err.mockRestore(); });
  afterEach(() => jest.clearAllMocks());

  it('401s without the secret and touches nothing', async () => {
    const { svc } = service({});
    expect((await run('Bearer nope')).statusCode).toBe(401);
    expect(svc.rpc).not.toHaveBeenCalled();
  });

  it('moves demo dates and removes any 2FA factor on demo logins', async () => {
    const { deleteFactor } = service({ ids: ['u1', 'u2'], factors: { u2: [{ id: 'f1' }] } });
    const res = await run('Bearer cron-secret');
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true, bands: [{ act_id: 'a', shifted_days: 1 }], factorsRemoved: 1 });
    expect(deleteFactor).toHaveBeenCalledWith({ id: 'f1', userId: 'u2' });
  });

  it('500s, without cleaning logins, when the date shift fails', async () => {
    const { svc } = service({ shift: { data: null, error: { message: 'boom' } } });
    const res = await run('Bearer cron-secret');
    expect(res.statusCode).toBe(500);
    expect(svc.auth.admin.mfa.listFactors).not.toHaveBeenCalled();
  });
});
