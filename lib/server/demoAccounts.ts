// lib/server/demoAccounts.ts — the two shared logins behind the public demo.
//
// The public demo (/demo) signs a visitor into one of two shared accounts on
// the demo band: the band leader (band_admin) or a band member. Both carry
// app_metadata.is_demo = true, which makes them read-only everywhere (database
// guard, proxy, browser; see lib/demo.ts). Visitors never see or type a
// password: the server issues a one-time sign-in token and the browser
// redeems it.
//
// Superadmin sets the accounts up once with provisionDemoAccounts() (from the
// Admin page). Running it again is safe and repairs anything that drifted.
import { randomBytes } from 'crypto';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { AppError } from '../apiError';
import { bandSideHome } from '../accountSide';
import { isDemoClaims } from '../demo';

/** Which door the visitor chose on /demo. */
export type DemoSide = 'leader' | 'member';

export const DEMO_SIDES: readonly DemoSide[] = ['leader', 'member'];

interface DemoAccountSpec {
  email: string;
  role: 'band_admin' | 'member';
  displayName: string;
}

/**
 * The two demo logins. Emails can be overridden by env; the defaults are on
 * the platform's own domain and never receive mail (sign-in tokens are issued
 * by the admin API, not emailed).
 */
export function demoAccountSpec(side: DemoSide): DemoAccountSpec {
  if (side === 'leader') {
    return {
      email: (process.env.DEMO_LEADER_EMAIL || 'demo-leader@camelranchbooking.com').toLowerCase(),
      role: 'band_admin',
      displayName: 'Demo Band Leader',
    };
  }
  return {
    email: (process.env.DEMO_MEMBER_EMAIL || 'demo-member@camelranchbooking.com').toLowerCase(),
    role: 'member',
    displayName: 'Demo Band Member',
  };
}

/** Narrows untrusted input to a demo side. */
export function parseDemoSide(value: unknown): DemoSide | null {
  return value === 'leader' || value === 'member' ? value : null;
}

/** Result of setting up one demo login. */
export interface ProvisionedAccount {
  side: DemoSide;
  email: string;
  userId: string;
  created: boolean;
  /** Member only: the roster entry the login was linked to, if any. */
  linkedPersonnel?: string | null;
}

/** Looks up an auth user by email through their profile (profiles.email mirrors auth). */
async function findUserByEmail(service: SupabaseClient, email: string): Promise<User | null> {
  const { data: profile, error } = await service
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();
  if (error) throw new AppError(500, `Could not look up ${email}: ${error.message}`, false);
  if (!profile) return null;
  const { data, error: userErr } = await service.auth.admin.getUserById(String(profile.id));
  if (userErr || !data?.user) throw new AppError(500, `Profile ${email} has no auth user`, false);
  return data.user;
}

/**
 * Creates or repairs one demo login on the demo band.
 * Refuses to touch an existing account that is a superadmin or belongs to a
 * different band, so a mistyped email can never turn a real account into a
 * read-only demo.
 */
async function provisionOne(
  service: SupabaseClient,
  actId: string,
  side: DemoSide,
): Promise<ProvisionedAccount> {
  const spec = demoAccountSpec(side);
  let user = await findUserByEmail(service, spec.email);
  let created = false;

  if (!user) {
    const { data, error } = await service.auth.admin.createUser({
      email: spec.email,
      email_confirm: true,
      // Never used or shown: sessions come from one-time tokens. Random so the
      // login cannot be guessed.
      password: randomBytes(32).toString('base64url'),
      app_metadata: { is_demo: true },
      user_metadata: { display_name: spec.displayName },
    });
    if (error || !data?.user) throw new AppError(500, `Could not create ${spec.email}: ${error?.message}`, false);
    user = data.user;
    created = true;
  } else {
    const { data: profile } = await service
      .from('profiles')
      .select('role, act_id')
      .eq('id', user.id)
      .maybeSingle();
    if (profile?.role === 'superadmin') {
      throw new AppError(409, `${spec.email} is a superadmin account; refusing to make it a demo login.`);
    }
    if (profile?.act_id && profile.act_id !== actId) {
      throw new AppError(409, `${spec.email} belongs to another band; refusing to make it a demo login.`);
    }
    if (!isDemoClaims({ app_metadata: user.app_metadata })) {
      const { error } = await service.auth.admin.updateUserById(user.id, {
        app_metadata: { ...user.app_metadata, is_demo: true },
      });
      if (error) throw new AppError(500, `Could not mark ${spec.email} as demo: ${error.message}`, false);
    }
  }

  // handle_new_user created the profile as a 14-day 'trialing' member; make it
  // the demo band's leader or member with no billing prompts.
  const { error: profileErr } = await service
    .from('profiles')
    .update({
      act_id: actId,
      role: spec.role,
      display_name: spec.displayName,
      full_name: spec.displayName,
      subscription_status: 'active',
      trial_ends_at: null,
    })
    .eq('id', user.id);
  if (profileErr) throw new AppError(500, `Could not set up the ${side} profile: ${profileErr.message}`, false);

  const result: ProvisionedAccount = { side, email: spec.email, userId: user.id, created };
  if (side === 'member') result.linkedPersonnel = await linkMemberToRoster(service, actId, user.id);
  return result;
}

/**
 * Links the demo member login to one roster entry so My Shows, Pay and the
 * day sheet have their data. Keeps an existing link; otherwise takes the
 * earliest active roster entry no login is linked to. Never moves a roster
 * entry that already belongs to someone else.
 * @returns the roster name linked, or null if none was free
 */
async function linkMemberToRoster(service: SupabaseClient, actId: string, userId: string): Promise<string | null> {
  const { data: existing } = await service
    .from('act_personnel')
    .select('name')
    .eq('act_id', actId)
    .eq('linked_user_id', userId)
    .maybeSingle();
  if (existing) return String(existing.name);

  const { data: free, error } = await service
    .from('act_personnel')
    .select('id, name')
    .eq('act_id', actId)
    .eq('is_active', true)
    .is('linked_user_id', null)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new AppError(500, `Could not read the roster: ${error.message}`, false);
  if (!free) return null;

  const { error: linkErr } = await service
    .from('act_personnel')
    .update({ linked_user_id: userId })
    .eq('id', free.id)
    .is('linked_user_id', null);
  if (linkErr) throw new AppError(500, `Could not link the demo member: ${linkErr.message}`, false);
  return String(free.name);
}

/**
 * Sets up (or repairs) both demo logins on a band. Superadmin only.
 * @param service service-role client
 * @param actId the band to use as the public demo
 */
export async function provisionDemoAccounts(service: SupabaseClient, actId: string): Promise<ProvisionedAccount[]> {
  const { data: act, error } = await service
    .from('acts')
    .select('id, act_name, is_active')
    .eq('id', actId)
    .maybeSingle();
  if (error) throw new AppError(500, `Could not read the band: ${error.message}`, false);
  if (!act) throw new AppError(404, 'Band not found');
  if (!act.is_active) throw new AppError(409, 'That band is not active');

  const results: ProvisionedAccount[] = [];
  for (const side of DEMO_SIDES) results.push(await provisionOne(service, actId, side));
  return results;
}

/** What the browser needs to enter the demo. */
export interface DemoSessionGrant {
  /** One-time token for supabase.auth.verifyOtp({ type: 'magiclink', token_hash }). */
  tokenHash: string;
  /** Where to land after signing in. */
  home: string;
}

/**
 * Issues a one-time sign-in token for a demo login. The token is returned to
 * the visitor's browser, which redeems it itself (so Supabase's per-IP limits
 * apply per visitor, not to our server). Nothing is emailed.
 *
 * Fails closed: if the account is missing or is not marked demo, no token
 * leaves the server, so a misconfigured email can never hand out a real
 * account.
 * @throws AppError 503 when the demo is not set up
 */
export async function issueDemoSession(service: SupabaseClient, side: DemoSide): Promise<DemoSessionGrant> {
  const spec = demoAccountSpec(side);

  // Check first: generateLink can create a missing user, which must not happen here.
  const existing = await findUserByEmail(service, spec.email);
  if (!existing) throw new AppError(503, 'The demo is not set up yet.');

  const { data, error } = await service.auth.admin.generateLink({ type: 'magiclink', email: spec.email });
  if (error || !data?.properties?.hashed_token || !data.user) {
    console.error('[demo] could not issue a sign-in token', { side, error: error?.message });
    throw new AppError(503, 'The demo is not available right now.');
  }
  if (!isDemoClaims({ app_metadata: data.user.app_metadata })) {
    console.error('[demo] refusing to issue a session for a non-demo account', { email: spec.email });
    throw new AppError(503, 'The demo is not available right now.');
  }

  return { tokenHash: data.properties.hashed_token, home: bandSideHome(spec.role) };
}
