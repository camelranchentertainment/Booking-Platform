// components/admin/DemoBandPanel.tsx — superadmin: choose the band behind the
// public /demo and create (or repair) its two read-only demo logins.
import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';

interface ActOption {
  id: string;
  act_name: string;
}

interface ProvisionedAccount {
  side: 'leader' | 'member';
  email: string;
  created: boolean;
  linkedPersonnel?: string | null;
}

/** The demo band if it exists, so the picker starts on it. */
const DEFAULT_DEMO_NAME = 'Big Damn Example Band';

/** One-tap setup of the public demo's leader and member logins. */
export default function DemoBandPanel({ acts }: { acts: ActOption[] }) {
  const sorted = [...acts].sort((a, b) => a.act_name.localeCompare(b.act_name));
  const [actId, setActId] = useState<string>(
    () => sorted.find(a => a.act_name === DEFAULT_DEMO_NAME)?.id ?? '',
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ProvisionedAccount[] | null>(null);
  const [error, setError] = useState('');

  const selectedId = actId || sorted.find(a => a.act_name === DEFAULT_DEMO_NAME)?.id || '';

  const provision = async () => {
    if (!selectedId) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/demo/provision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: JSON.stringify({ actId: selectedId }),
      });
      const json: unknown = await res.json().catch(() => ({}));
      const body = json as { accounts?: ProvisionedAccount[]; error?: unknown };
      if (!res.ok || !Array.isArray(body.accounts)) {
        throw new Error(typeof body.error === 'string' ? body.error : `Setup failed (${res.status})`);
      }
      setResult(body.accounts);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Setup failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ padding: '1rem 1.5rem', marginBottom: '2rem' }}>
      <p style={{ margin: '0 0 0.75rem', color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.5 }}>
        Visitors on <Link href="/demo">/demo</Link> click straight into this band as its leader or a member,
        with no sign-up. Both logins are read-only. Running setup again is safe; it repairs anything that drifted.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.8rem', fontWeight: 600 }}>
          Demo band
          <select
            className="input"
            value={selectedId}
            onChange={e => setActId(e.target.value)}
            disabled={busy}
            style={{ minHeight: 44, minWidth: 240 }}
          >
            <option value="" disabled>Choose a band…</option>
            {sorted.map(a => <option key={a.id} value={a.id}>{a.act_name}</option>)}
          </select>
        </label>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void provision()}
          disabled={busy || !selectedId}
          aria-busy={busy}
          style={{ minHeight: 44 }}
        >
          {busy ? 'Setting up…' : 'Set up demo logins'}
        </button>
      </div>

      {error && <p role="alert" style={{ margin: '0.75rem 0 0', color: 'var(--red, #f87171)' }}>{error}</p>}

      {result && (
        <ul role="status" style={{ margin: '0.75rem 0 0', paddingLeft: '1.1rem', fontSize: '0.88rem', lineHeight: 1.7 }}>
          {result.map(a => (
            <li key={a.side}>
              <strong>{a.side === 'leader' ? 'Band leader' : 'Band member'}</strong>: {a.email} ({a.created ? 'created' : 'updated'})
              {a.side === 'member' && (a.linkedPersonnel
                ? `, linked to roster entry ${a.linkedPersonnel}`
                : ', no free roster entry to link (My Pay will be empty)')}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
