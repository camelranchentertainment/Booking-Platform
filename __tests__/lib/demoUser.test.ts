// __tests__/lib/demoUser.test.ts
import type { SupabaseClient } from '@supabase/supabase-js';
import { isDemoUser } from '../../lib/server/demoUser';

function serviceReturning(result: { data: unknown; error: unknown }): SupabaseClient {
  return {
    auth: { admin: { getUserById: jest.fn(async () => result) } },
  } as unknown as SupabaseClient;
}

describe('isDemoUser', () => {
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  afterAll(() => errorSpy.mockRestore());

  it('is true for a user with app_metadata.is_demo = true', async () => {
    const svc = serviceReturning({ data: { user: { app_metadata: { is_demo: true } } }, error: null });
    await expect(isDemoUser(svc, 'u')).resolves.toBe(true);
  });

  it('is false for an ordinary user', async () => {
    const svc = serviceReturning({ data: { user: { app_metadata: { provider: 'email' } } }, error: null });
    await expect(isDemoUser(svc, 'u')).resolves.toBe(false);
  });

  it('ignores user_metadata, which the user can edit', async () => {
    const svc = serviceReturning({
      data: { user: { app_metadata: {}, user_metadata: { is_demo: true } } },
      error: null,
    });
    await expect(isDemoUser(svc, 'u')).resolves.toBe(false);
  });

  it('fails closed when the user cannot be loaded', async () => {
    await expect(isDemoUser(serviceReturning({ data: { user: null }, error: { message: 'not found' } }), 'x')).resolves.toBe(true);
  });
});
