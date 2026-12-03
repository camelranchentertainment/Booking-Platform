// __tests__/api/demoProxy.test.ts — proxy.ts refuses mutating /api requests
// from the read-only demo session before any route (or the network) runs.
import { NextRequest } from 'next/server';
import { config, proxy } from '../../proxy';
import { DEMO_READ_ONLY_CODE } from '../../lib/demo';

function token(payload: unknown): string {
  const b64url = (v: unknown) =>
    Buffer.from(JSON.stringify(v)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64url({ alg: 'HS256' })}.${b64url(payload)}.sig`;
}

const DEMO = `Bearer ${token({ sub: 'd', app_metadata: { is_demo: true } })}`;
const NORMAL = `Bearer ${token({ sub: 'n', app_metadata: {} })}`;

function req(path: string, method: string, authorization?: string): NextRequest {
  return new NextRequest(`https://camelranchbooking.com${path}`, {
    method,
    headers: authorization ? { authorization } : {},
  });
}

describe('proxy demo write guard', () => {
  const fetchSpy = jest.spyOn(global, 'fetch');
  afterEach(() => fetchSpy.mockReset());
  afterAll(() => fetchSpy.mockRestore());

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('refuses demo %s with 403 and no network call', async method => {
    const res = await proxy(req('/api/agent-stream', method, DEMO));
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toMatchObject({ code: DEMO_READ_ONLY_CODE });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses demo writes to /api/admin too, before the superadmin lookup', async () => {
    const res = await proxy(req('/api/admin/fix-role', 'POST', DEMO));
    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses a demo session starting a Google connection, token in header or ?token=', async () => {
    const t = DEMO.replace('Bearer ', '');
    expect((await proxy(req(`/api/auth/google/connect?actId=x&token=${t}`, 'GET'))).status).toBe(403);
    expect((await proxy(req('/api/auth/google', 'GET', DEMO))).status).toBe(403);
    const n = NORMAL.replace('Bearer ', '');
    expect((await proxy(req(`/api/auth/google/connect?actId=x&token=${n}`, 'GET'))).headers.get('x-middleware-next')).toBe('1');
  });

  it('lets demo reads through', async () => {
    const res = await proxy(req('/api/analytics?year=2026', 'GET', DEMO));
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });

  it('lets normal users and unauthenticated requests through', async () => {
    expect((await proxy(req('/api/tours/venues', 'POST', NORMAL))).headers.get('x-middleware-next')).toBe('1');
    expect((await proxy(req('/api/stripe/webhook', 'POST'))).headers.get('x-middleware-next')).toBe('1');
  });

  it('runs on every API route and still on /admin pages', () => {
    expect(config.matcher).toEqual(expect.arrayContaining(['/api/:path*', '/admin', '/admin/:path*']));
  });
});
