// lib/server/demoUser.ts — server-side check for the read-only demo account.
//
// For routes that act for a user named in untrusted input rather than by the
// caller's own token (the Google OAuth callbacks take the user from the
// `state` parameter), so neither the proxy nor the database guard sees a demo
// JWT. They must refuse a demo user themselves.
import type { SupabaseClient } from '@supabase/supabase-js';
import { isDemoClaims } from '../demo';

/**
 * Tells whether an auth user is a read-only demo account
 * (`app_metadata.is_demo = true`, which only the service role can set).
 * @param service service-role client
 * @param userId auth user id
 * @returns true for a demo account. Fails closed: if the user cannot be
 *   loaded, it returns true so the caller refuses rather than writes.
 */
export async function isDemoUser(service: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await service.auth.admin.getUserById(userId);
  if (error || !data?.user) {
    console.error('[demoUser] could not load user; refusing', { userId, error: error?.message });
    return true;
  }
  return isDemoClaims({ app_metadata: data.user.app_metadata });
}
