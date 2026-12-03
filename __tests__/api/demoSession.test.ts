// __tests__/api/demoSession.test.ts — POST /api/demo/session
jest.mock('../../lib/supabase', () => ({ getServiceClient: jest.fn(() => ({})) }));
jest.mock('../../lib/server/demoAccounts', () => {
  const actual = jest.requireActual('../../lib/server/demoAccounts');
  return { ...actual, issueDemoSession: jest.fn() };
});

import type { NextApiRequest, NextApiResponse } from 'next';
import handler from '../../pages/api/demo/session';
import { issueDemoSession } from '../../lib/server/demoAccounts';
import { AppError } from '../../lib/apiError';

function call(method: string, body?: unknown) {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    setHeader(k: string, v: string) { this.headers[k] = v; return this; },
    status(code: number) { this.statusCode = code; return this; },
    json(b: unknown) { this.body = b; return this; },
  };
  const req = { method, body, headers: {} } as unknown as NextApiRequest;
  return handler(req, res as unknown as NextApiResponse).then(() => res);
}

describe('POST /api/demo/session', () => {
  afterEach(() => jest.clearAllMocks());

  it('returns the grant for a valid side, never cached', async () => {
    (issueDemoSession as jest.Mock).mockResolvedValue({ tokenHash: 'h', home: '/band' });
    const res = await call('POST', { side: 'leader' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ tokenHash: 'h', home: '/band' });
    expect(res.headers['Cache-Control']).toBe('no-store');
  });

  it('rejects other methods and unknown sides without issuing anything', async () => {
    expect((await call('GET')).statusCode).toBe(405);
    expect((await call('POST', { side: 'superadmin' })).statusCode).toBe(400);
    expect((await call('POST', {})).statusCode).toBe(400);
    expect(issueDemoSession).not.toHaveBeenCalled();
  });

  it('passes a not-set-up demo through as 503 with a readable message', async () => {
    (issueDemoSession as jest.Mock).mockRejectedValue(new AppError(503, 'The demo is not set up yet.'));
    const res = await call('POST', { side: 'member' });
    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ error: 'The demo is not set up yet.' });
  });
});
