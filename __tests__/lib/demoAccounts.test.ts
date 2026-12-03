// __tests__/lib/demoAccounts.test.ts — the shared logins behind the public demo.
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../../lib/apiError';
import {
  demoAccountSpec,
  issueDemoSession,
  parseDemoSide,
  provisionDemoAccounts,
} from '../../lib/server/demoAccounts';

const ACT = '280f06bf-011c-4806-abce-fff416627803';
const LEADER = demoAccountSpec('leader').email;
const MEMBER = demoAccountSpec('member').email;

type Row = Record<string, unknown>;
interface Op { table: string; op: 'select' | 'update'; values?: Row; filters: Array<[string, string, unknown]> }

/**
 * Minimal chainable stand-in for the service client. `rows` answers selects by
 * table and filters; every update is recorded in `updates`.
 */
function fakeService(opts: {
  profiles?: Row[];
  acts?: Row[];
  personnel?: Row[];
  users?: Record<string, Row>;
  generateLinkUser?: Row | null;
}) {
  const updates: Op[] = [];
  const created: Row[] = [];
  const users: Record<string, Row> = { ...(opts.users ?? {}) };
  const tables: Record<string, Row[]> = {
    profiles: opts.profiles ?? [],
    acts: opts.acts ?? [{ id: ACT, act_name: 'Big Damn Example Band', is_active: true }],
    act_personnel: opts.personnel ?? [],
  };

  const matches = (row: Row, filters: Op['filters']) =>
    filters.every(([kind, col, val]) =>
      kind === 'eq' ? row[col] === val : kind === 'is' ? (row[col] ?? null) === val : true);

  function query(table: string) {
    const state: Op = { table, op: 'select', filters: [] };
    const q = {
      select: () => q,
      update: (values: Row) => { state.op = 'update'; state.values = values; return q; },
      eq: (col: string, val: unknown) => { state.filters.push(['eq', col, val]); return q; },
      is: (col: string, val: unknown) => { state.filters.push(['is', col, val]); return q; },
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: tables[table].find(r => matches(r, state.filters)) ?? null, error: null }),
      then: (resolve: (v: unknown) => unknown) => {
        if (state.op === 'update') updates.push({ ...state });
        return Promise.resolve({ data: null, error: null }).then(resolve);
      },
    };
    return q;
  }

  const service = {
    from: jest.fn((t: string) => query(t)),
    auth: {
      admin: {
        getUserById: jest.fn(async (id: string) =>
          users[id] ? { data: { user: users[id] }, error: null } : { data: { user: null }, error: { message: 'nope' } }),
        createUser: jest.fn(async (attrs: Row) => {
          const user = { id: `new-${String(attrs.email)}`, email: attrs.email, app_metadata: attrs.app_metadata };
          created.push(attrs);
          users[user.id] = user;
          // handle_new_user creates the profile
          tables.profiles.push({ id: user.id, email: attrs.email, role: 'member', act_id: null });
          return { data: { user }, error: null };
        }),
        updateUserById: jest.fn(async () => ({ data: {}, error: null })),
        generateLink: jest.fn(async () =>
          opts.generateLinkUser === null
            ? { data: null, error: { message: 'boom' } }
            : { data: { user: opts.generateLinkUser, properties: { hashed_token: 'hash-123' } }, error: null }),
      },
    },
  };
  return { service: service as unknown as SupabaseClient, raw: service, updates, created };
}

describe('parseDemoSide', () => {
  it('accepts only leader and member', () => {
    expect(parseDemoSide('leader')).toBe('leader');
    expect(parseDemoSide('member')).toBe('member');
    expect(parseDemoSide('superadmin')).toBeNull();
    expect(parseDemoSide(undefined)).toBeNull();
  });
});

describe('issueDemoSession', () => {
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  afterAll(() => errorSpy.mockRestore());

  it('refuses before calling generateLink when the demo login does not exist', async () => {
    const { service, raw } = fakeService({});
    await expect(issueDemoSession(service, 'leader')).rejects.toMatchObject({ statusCode: 503 });
    expect(raw.auth.admin.generateLink).not.toHaveBeenCalled();
  });

  it('never hands out a token for an account that is not marked demo', async () => {
    const { service } = fakeService({
      profiles: [{ id: 'u1', email: LEADER }],
      users: { u1: { id: 'u1', app_metadata: {} } },
      generateLinkUser: { id: 'u1', app_metadata: {} },
    });
    await expect(issueDemoSession(service, 'leader')).rejects.toBeInstanceOf(AppError);
  });

  it('returns a one-time token and the right home for each side', async () => {
    const demoUser = { id: 'u1', app_metadata: { is_demo: true } };
    const leader = fakeService({ profiles: [{ id: 'u1', email: LEADER }], users: { u1: demoUser }, generateLinkUser: demoUser });
    await expect(issueDemoSession(leader.service, 'leader')).resolves.toEqual({ tokenHash: 'hash-123', home: '/band' });

    const member = fakeService({ profiles: [{ id: 'u1', email: MEMBER }], users: { u1: demoUser }, generateLinkUser: demoUser });
    await expect(issueDemoSession(member.service, 'member')).resolves.toEqual({ tokenHash: 'hash-123', home: '/member/calendar' });
  });

  it('answers 503 when Supabase cannot issue the link', async () => {
    const { service } = fakeService({
      profiles: [{ id: 'u1', email: LEADER }],
      users: { u1: { id: 'u1', app_metadata: { is_demo: true } } },
      generateLinkUser: null,
    });
    await expect(issueDemoSession(service, 'leader')).rejects.toMatchObject({ statusCode: 503 });
  });
});

describe('provisionDemoAccounts', () => {
  const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => undefined);
  afterAll(() => infoSpy.mockRestore());

  it('creates both logins as demo, sets their profiles, and links the member to a free roster entry', async () => {
    const { service, created, updates } = fakeService({
      personnel: [
        { id: 'p-linked', act_id: ACT, name: 'Tanner', is_active: true, linked_user_id: 'someone' },
        { id: 'p-free', act_id: ACT, name: 'Hoss', is_active: true, linked_user_id: null },
      ],
    });
    const result = await provisionDemoAccounts(service, ACT);

    expect(created.map(c => c.email)).toEqual([LEADER, MEMBER]);
    expect(created.every(c => (c.app_metadata as Row).is_demo === true)).toBe(true);

    const profileUpdates = updates.filter(u => u.table === 'profiles');
    expect(profileUpdates.map(u => u.values?.role)).toEqual(['band_admin', 'member']);
    expect(profileUpdates.every(u => u.values?.act_id === ACT && u.values?.subscription_status === 'active')).toBe(true);

    const link = updates.find(u => u.table === 'act_personnel');
    expect(link?.values).toEqual({ linked_user_id: `new-${MEMBER}` });
    expect(link?.filters).toEqual(expect.arrayContaining([['eq', 'id', 'p-free'], ['is', 'linked_user_id', null]]));
    expect(result.find(r => r.side === 'member')?.linkedPersonnel).toBe('Hoss');
  });

  it('refuses to turn a superadmin into a demo login', async () => {
    const { service, raw } = fakeService({
      profiles: [{ id: 'sa', email: LEADER, role: 'superadmin', act_id: null }],
      users: { sa: { id: 'sa', app_metadata: {} } },
    });
    await expect(provisionDemoAccounts(service, ACT)).rejects.toMatchObject({ statusCode: 409 });
    expect(raw.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it('refuses an email that belongs to another band', async () => {
    const { service, raw } = fakeService({
      profiles: [{ id: 'x', email: LEADER, role: 'band_admin', act_id: 'another-band' }],
      users: { x: { id: 'x', app_metadata: {} } },
    });
    await expect(provisionDemoAccounts(service, ACT)).rejects.toMatchObject({ statusCode: 409 });
    expect(raw.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it('marks an existing unattached login as demo instead of creating a new one', async () => {
    const { service, raw, created } = fakeService({
      profiles: [{ id: 'l', email: LEADER, role: 'member', act_id: null }],
      users: { l: { id: 'l', app_metadata: { provider: 'email' } } },
    });
    await provisionDemoAccounts(service, ACT);
    expect(created.map(c => c.email)).toEqual([MEMBER]);
    expect(raw.auth.admin.updateUserById).toHaveBeenCalledWith('l', { app_metadata: { provider: 'email', is_demo: true } });
  });

  it('404s for an unknown band and 409s for an inactive one', async () => {
    await expect(provisionDemoAccounts(fakeService({ acts: [] }).service, ACT)).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      provisionDemoAccounts(fakeService({ acts: [{ id: ACT, act_name: 'x', is_active: false }] }).service, ACT),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});
