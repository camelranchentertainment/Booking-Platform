// __tests__/migrations/demoGuard.test.ts
//
// The public demo account is read-only because every public table carries the
// zz_block_demo_writes trigger (20261203150000_demo_read_only_guard.sql). A
// table created later without the trigger would let a demo visitor write to
// it. This test fails if any migration from that one on creates a public table
// and never calls public.attach_demo_guard() for it.
import fs from 'fs';
import path from 'path';

const MIGRATIONS = path.resolve(__dirname, '../../supabase/migrations');
/** The migration that introduced the guard; later ones must attach it. */
export const DEMO_GUARD_REQUIRED_FROM = '20261203150000';

/**
 * Public tables created in a migration's SQL. Same pattern as
 * explicitGrants.test.ts; not imported from there, because importing a test
 * file would register its tests a second time in this file.
 */
function createdTables(sql: string): string[] {
  const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?\s*\(/gi;
  return Array.from(sql.matchAll(re), m => m[1].toLowerCase());
}

/** True when the SQL attaches the demo guard to `table`. */
export function attachesDemoGuard(sql: string, table: string): boolean {
  const re = new RegExp(
    `attach_demo_guard\\s*\\(\\s*'(?:public\\.)?"?${table}"?'(?:::regclass)?\\s*\\)`,
    'i',
  );
  return re.test(sql);
}

describe('demo guard helper', () => {
  it('matches the call with and without schema and cast', () => {
    expect(attachesDemoGuard("select public.attach_demo_guard('public.things');", 'things')).toBe(true);
    expect(attachesDemoGuard("select attach_demo_guard('things'::regclass);", 'things')).toBe(true);
    expect(attachesDemoGuard("select public.attach_demo_guard('public.other');", 'things')).toBe(false);
  });
});

describe(`migrations from ${DEMO_GUARD_REQUIRED_FROM} guard every new table against demo writes`, () => {
  it('calls attach_demo_guard for each table it creates', () => {
    const missing: string[] = [];
    const files = fs
      .readdirSync(MIGRATIONS)
      .filter(f => f.endsWith('.sql') && f > DEMO_GUARD_REQUIRED_FROM);
    for (const file of files) {
      const sql = fs.readFileSync(path.join(MIGRATIONS, file), 'utf8');
      for (const table of createdTables(sql)) {
        if (!attachesDemoGuard(sql, table)) missing.push(`${file}: ${table}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
