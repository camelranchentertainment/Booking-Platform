import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { createDemoAwareFetch, notifyDemoBlocked } from './demo';

// Fallbacks prevent createClient from throwing during Next.js build-time
// page data collection when env vars aren't injected. At runtime on Vercel
// the real values are always present.
const supabaseUrl     = process.env.NEXT_PUBLIC_SUPABASE_URL      ?? 'https://placeholder.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'placeholder-anon-key';

// Singleton guard: in Next.js Pages Router the module can be re-evaluated
// (HMR, fast refresh, certain import patterns). Without this guard each
// re-evaluation creates a new SupabaseClient with its own autoRefreshToken
// timer. Two timers racing to refresh the same token trips Supabase's
// token-reuse detection and revokes the session, logging the user out.
const globalForSupabase = global as typeof global & {
  _supabaseClient?: SupabaseClient;
};

// The read-only public demo: writes from a demo session are answered in the
// browser with the database's own DEMO_READ_ONLY error plus an on-screen
// notice (lib/demo.ts). The database guard is still the real boundary.
// fetch is wrapped in an arrow so it is always called with the global `this`.
const demoAwareFetch = createDemoAwareFetch((input, init) => fetch(input, init), notifyDemoBlocked);

export const supabase: SupabaseClient =
  globalForSupabase._supabaseClient ??
  (globalForSupabase._supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: demoAwareFetch },
  }));

export function getServiceClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL    ?? 'https://placeholder.supabase.co',
    process.env.SUPABASE_SERVICE_ROLE_KEY   ?? 'placeholder-service-key',
  );
}
