// lib/demo.ts — the read-only public demo (Big Damn Example Band).
//
// A demo session is an ordinary Supabase session whose user carries
// `app_metadata.is_demo = true`. app_metadata is inside the signed JWT and only
// the service role can set it.
//
// Enforcement is in layers:
//   1. Database: every public table refuses writes from a demo JWT
//      (supabase/migrations/20261203150000_demo_read_only_guard.sql). This is
//      the security boundary.
//   2. API: proxy.ts refuses every mutating /api request from a demo token, so
//      service-role routes (which bypass the database guard), AI calls, email
//      and Stripe never run for a demo visitor.
//   3. Browser: demoAwareFetch answers mutating Supabase requests locally with
//      the same error, so the visitor gets a friendly notice instead of a
//      round trip and a raw Postgres error.
//
// Layers 2 and 3 decode the JWT WITHOUT verifying its signature. That is safe
// here because they only ever DENY: a forged "demo" token can only block its
// own requests, and a real demo token with the claim stripped no longer
// matches its signature, so Supabase and every route reject it anyway.

/** Machine-readable code on every demo refusal (database, API and browser). */
export const DEMO_READ_ONLY_CODE = 'DEMO_READ_ONLY';

/** What a demo visitor is told when they try to change something. */
export const DEMO_READ_ONLY_MESSAGE =
  "This is a demo band, so changes aren't saved. Start your free trial to make it yours.";

/** Browser event fired when a demo write is refused, for the on-screen notice. */
export const DEMO_BLOCKED_EVENT = 'crb:demo-write-blocked';

/** HTTP methods that never change data. */
const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Tells whether an HTTP method can change data.
 * @param method request method, any case; missing means GET
 * @returns true for anything but GET / HEAD / OPTIONS
 */
export function isMutatingMethod(method: string | undefined | null): boolean {
  return !SAFE_METHODS.has((method ?? 'GET').toUpperCase());
}

/**
 * Decodes a JWT's payload without checking its signature. Use only to deny.
 * @param token the raw JWT (no "Bearer " prefix)
 * @returns the payload object, or null if the token is not a decodable JWT
 */
export function decodeJwtPayloadUnverified(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = decodeURIComponent(
      Array.from(atob(padded), c => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''),
    );
    const payload: unknown = JSON.parse(json);
    return payload !== null && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Tells whether a JWT payload belongs to a demo session.
 * Mirrors public.is_demo_session(): only the exact value true counts.
 * @param payload decoded JWT payload
 */
export function isDemoClaims(payload: Record<string, unknown> | null): boolean {
  const meta = payload?.app_metadata;
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) return false;
  const flag = (meta as Record<string, unknown>).is_demo;
  return flag === true || flag === 'true';
}

/**
 * Tells whether an Authorization header carries a demo session's token.
 * @param authorization header value, e.g. "Bearer eyJ…"; null/undefined allowed
 */
export function isDemoAuthorization(authorization: string | null | undefined): boolean {
  if (!authorization) return false;
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  if (!match) return false;
  return isDemoClaims(decodeJwtPayloadUnverified(match[1].trim()));
}

/**
 * GET routes a demo session must not reach even though they only read: they
 * start an OAuth connection whose callback would store a visitor's Google
 * tokens on the shared demo band. (The callbacks refuse demo users too; see
 * lib/server/demoUser.ts.) These routes accept the token as ?token=, so that
 * is checked as well as the Authorization header.
 */
export const DEMO_BLOCKED_READ_PATHS: ReadonlySet<string> = new Set([
  '/api/auth/google',
  '/api/auth/google/connect',
]);

/** Request facts the API-layer rule needs. */
export interface DemoApiRequestFacts {
  method: string | undefined | null;
  pathname: string;
  authorization: string | null | undefined;
  /** The `token` query parameter, which a few GET routes accept instead of the header. */
  queryToken?: string | null;
}

/**
 * API-layer rule (used by proxy.ts): refuse a demo session's request when it
 * can change data, or when it starts an OAuth connection.
 * @param facts method, path, Authorization header and ?token=
 */
export function isDemoBlockedApiRequest(facts: DemoApiRequestFacts): boolean {
  const pathname = facts.pathname.length > 1 ? facts.pathname.replace(/\/+$/, '') : facts.pathname;
  const demo =
    isDemoAuthorization(facts.authorization) ||
    (facts.queryToken ? isDemoClaims(decodeJwtPayloadUnverified(facts.queryToken)) : false);
  if (!demo) return false;
  return isMutatingMethod(facts.method) || DEMO_BLOCKED_READ_PATHS.has(pathname);
}

/** JSON body for an API refusal. `error` stays a string because pages display it as-is. */
export function demoApiErrorBody(): { error: string; code: string } {
  return { error: DEMO_READ_ONLY_MESSAGE, code: DEMO_READ_ONLY_CODE };
}

/**
 * Tells whether a Supabase request URL is a data or file write target that the
 * browser layer should refuse for a demo session. Auth endpoints (sign-in,
 * token refresh, sign-out) must keep working, and RPCs are left to the
 * database guard because many of them only read.
 * @param url absolute request URL
 */
export function isGuardedSupabasePath(url: string): boolean {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return false;
  }
  if (pathname.startsWith('/rest/v1/rpc/')) return false;
  return pathname.startsWith('/rest/v1/') || pathname.startsWith('/storage/v1/');
}

/** Auth endpoints that change the shared demo login itself (password, email, 2FA, linked identities). */
const GUARDED_AUTH_PREFIXES = ['/auth/v1/user', '/auth/v1/factors'];

/**
 * Tells whether a Supabase Auth request would change the account itself.
 * Reading the user (GET /auth/v1/user) is not a change.
 * @param url absolute request URL
 * @param method request method
 */
export function isGuardedAuthRequest(url: string, method: string | undefined | null): boolean {
  if (!isMutatingMethod(method)) return false;
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return false;
  }
  return GUARDED_AUTH_PREFIXES.some(p => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Supabase signs out globally by default, which for the shared demo login
 * would end every visitor's demo at once. Rewrites a logout request to sign
 * out this browser only.
 * @param url absolute request URL
 * @returns the URL to use: scope=local for a logout, otherwise unchanged
 */
export function localLogoutUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (parsed.pathname !== '/auth/v1/logout') return url;
  parsed.searchParams.set('scope', 'local');
  return parsed.toString();
}

/** Reads the Authorization header from whatever headers shape fetch was given. */
function authorizationOf(input: RequestInfo | URL, init?: RequestInit): string | null {
  const fromInit = init?.headers ? new Headers(init.headers).get('authorization') : null;
  if (fromInit) return fromInit;
  return typeof Request !== 'undefined' && input instanceof Request ? input.headers.get('authorization') : null;
}

/** Reads the method from whatever fetch was given. */
function methodOf(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method;
  return typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET';
}

/** Reads the URL from whatever fetch was given. */
function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

/**
 * Wraps fetch for the browser Supabase client. For a demo session only:
 * - a mutating REST or Storage request is answered locally with a 403 in
 *   PostgREST's error shape (the same code the database would return);
 * - a change to the login itself (password, email, 2FA) is answered locally
 *   with a 403 in Supabase Auth's error shape;
 * - sign-out is narrowed to this browser, so one visitor leaving does not end
 *   every other visitor's demo.
 * Refusals fire the notice event. Every other request, and every request from
 * a non-demo session, goes to the network unchanged.
 * @param baseFetch the fetch to delegate to
 * @param notify called when a write is refused (the browser fires DEMO_BLOCKED_EVENT)
 * @returns a fetch-compatible function
 */
export function createDemoAwareFetch(
  baseFetch: typeof fetch,
  notify: () => void,
): typeof fetch {
  return async (input, init) => {
    const method = methodOf(input, init);
    const url = urlOf(input);
    if (!isDemoAuthorization(authorizationOf(input, init))) return baseFetch(input, init);

    if (isMutatingMethod(method) && isGuardedSupabasePath(url)) {
      notify();
      return jsonResponse(403, {
        code: '42501',
        message: DEMO_READ_ONLY_CODE,
        details: DEMO_READ_ONLY_MESSAGE,
        hint: null,
      });
    }

    if (isGuardedAuthRequest(url, method)) {
      notify();
      // Supabase Auth's error shape, so supabase-js surfaces the message.
      return jsonResponse(403, { code: 403, error_code: 'demo_read_only', msg: DEMO_READ_ONLY_MESSAGE });
    }

    const logoutUrl = localLogoutUrl(url);
    if (logoutUrl !== url) {
      return typeof input === 'string' || input instanceof URL
        ? baseFetch(logoutUrl, init)
        : baseFetch(new Request(logoutUrl, input), init);
    }

    return baseFetch(input, init);
  };
}

/** A JSON response built locally, without a network call. */
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Fires DEMO_BLOCKED_EVENT in the browser; no-op on the server. */
export function notifyDemoBlocked(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(DEMO_BLOCKED_EVENT));
}
