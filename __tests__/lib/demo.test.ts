// __tests__/lib/demo.test.ts — the read-only public demo, app layer.
import {
  DEMO_READ_ONLY_CODE,
  createDemoAwareFetch,
  decodeJwtPayloadUnverified,
  demoApiErrorBody,
  isDemoAuthorization,
  isDemoClaims,
  isDemoWriteRequest,
  isGuardedSupabasePath,
  isMutatingMethod,
} from '../../lib/demo';

/** Builds an unsigned JWT-shaped token with the given payload. */
function token(payload: unknown): string {
  const b64url = (v: unknown) =>
    Buffer.from(JSON.stringify(v)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.signature`;
}

const DEMO = token({ sub: 'u1', role: 'authenticated', app_metadata: { provider: 'email', is_demo: true } });
const NORMAL = token({ sub: 'u2', role: 'authenticated', app_metadata: { provider: 'email' } });
const REST = 'https://proj.supabase.co/rest/v1/bookings?id=eq.1';

describe('isMutatingMethod', () => {
  it.each(['GET', 'get', 'HEAD', 'OPTIONS', undefined, null])('%s is safe', m => {
    expect(isMutatingMethod(m)).toBe(false);
  });
  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'delete'])('%s mutates', m => {
    expect(isMutatingMethod(m)).toBe(true);
  });
});

describe('decodeJwtPayloadUnverified', () => {
  it('decodes a base64url payload, including non-ASCII text', () => {
    expect(decodeJwtPayloadUnverified(token({ name: 'Señor Café' }))).toEqual({ name: 'Señor Café' });
  });
  it.each(['', 'abc', 'a.b', 'a.!!!.c', `x.${Buffer.from('[1,2]').toString('base64')}.y`, `x.${Buffer.from('null').toString('base64')}.y`])(
    'returns null for %p',
    t => {
      expect(decodeJwtPayloadUnverified(t)).toBeNull();
    },
  );
});

describe('isDemoClaims', () => {
  it('is true only for is_demo true (boolean or "true")', () => {
    expect(isDemoClaims({ app_metadata: { is_demo: true } })).toBe(true);
    expect(isDemoClaims({ app_metadata: { is_demo: 'true' } })).toBe(true);
    expect(isDemoClaims({ app_metadata: { is_demo: 'yes' } })).toBe(false);
    expect(isDemoClaims({ app_metadata: { is_demo: false } })).toBe(false);
    expect(isDemoClaims({ app_metadata: [] })).toBe(false);
    expect(isDemoClaims({ user_metadata: { is_demo: true } })).toBe(false);
    expect(isDemoClaims(null)).toBe(false);
  });
});

describe('isDemoAuthorization / isDemoWriteRequest', () => {
  it('recognises a demo bearer token, any case of "Bearer"', () => {
    expect(isDemoAuthorization(`Bearer ${DEMO}`)).toBe(true);
    expect(isDemoAuthorization(`bearer ${DEMO}`)).toBe(true);
    expect(isDemoAuthorization(`Bearer ${NORMAL}`)).toBe(false);
    expect(isDemoAuthorization(DEMO)).toBe(false);
    expect(isDemoAuthorization(undefined)).toBe(false);
  });
  it('refuses only mutating requests from demo sessions', () => {
    expect(isDemoWriteRequest('POST', `Bearer ${DEMO}`)).toBe(true);
    expect(isDemoWriteRequest('GET', `Bearer ${DEMO}`)).toBe(false);
    expect(isDemoWriteRequest('POST', `Bearer ${NORMAL}`)).toBe(false);
    expect(isDemoWriteRequest('POST', null)).toBe(false);
  });
  it('API error body keeps error as a displayable string', () => {
    const body = demoApiErrorBody();
    expect(typeof body.error).toBe('string');
    expect(body.code).toBe(DEMO_READ_ONLY_CODE);
  });
});

describe('isGuardedSupabasePath', () => {
  it('guards REST tables and Storage, not auth or RPC', () => {
    expect(isGuardedSupabasePath(REST)).toBe(true);
    expect(isGuardedSupabasePath('https://proj.supabase.co/storage/v1/object/media/a.png')).toBe(true);
    expect(isGuardedSupabasePath('https://proj.supabase.co/auth/v1/token?grant_type=refresh_token')).toBe(false);
    expect(isGuardedSupabasePath('https://proj.supabase.co/rest/v1/rpc/get_things')).toBe(false);
    expect(isGuardedSupabasePath('not a url')).toBe(false);
  });
});

describe('createDemoAwareFetch', () => {
  const ok = new Response('[]', { status: 200 });

  function setup() {
    const base = jest.fn<Promise<Response>, Parameters<typeof fetch>>(async () => ok.clone());
    const notify = jest.fn();
    return { base, notify, wrapped: createDemoAwareFetch(base as unknown as typeof fetch, notify) };
  }

  it('answers a demo write locally with a 403 in PostgREST shape and notifies', async () => {
    const { base, notify, wrapped } = setup();
    const res = await wrapped(REST, {
      method: 'PATCH',
      headers: new Headers({ Authorization: `Bearer ${DEMO}` }),
    });
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toMatchObject({ code: '42501', message: DEMO_READ_ONLY_CODE });
    expect(base).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('reads headers given as a plain object', async () => {
    const { base, wrapped } = setup();
    const res = await wrapped(REST, { method: 'POST', headers: { authorization: `Bearer ${DEMO}` } });
    expect(res.status).toBe(403);
    expect(base).not.toHaveBeenCalled();
  });

  it('passes demo reads, demo token refreshes and normal writes through unchanged', async () => {
    const { base, notify, wrapped } = setup();
    await wrapped(REST, { method: 'GET', headers: { Authorization: `Bearer ${DEMO}` } });
    await wrapped('https://proj.supabase.co/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { Authorization: `Bearer ${DEMO}` },
    });
    await wrapped(REST, { method: 'PATCH', headers: { Authorization: `Bearer ${NORMAL}` } });
    expect(base).toHaveBeenCalledTimes(3);
    expect(notify).not.toHaveBeenCalled();
  });
});
