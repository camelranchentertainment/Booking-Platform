// components/bookings/ContractsPanel.tsx
//
// Contract files on a show: add, open, remove. Admin-only, like the page it
// sits on; the API checks the role again on every call.

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { formatBytes } from '../../lib/emailAttachments';
import {
  CONTRACT_BUCKET, CONTRACT_KINDS, CONTRACT_KIND_LABELS, contractFileProblem,
  type BookingContract, type ContractKind,
} from '../../lib/bookingContracts';
import css from '../../styles/detail.module.css';

interface ContractsPanelProps {
  bookingId: string;
  /** Link pasted into the older "Contract link" field, if any. */
  contractUrl?: string | null;
}

/** Calls the contracts API as the signed-in admin. Throws an Error with a message fit to show. */
async function call<T>(path: string, init?: { method: string; body?: unknown }): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Your session ended. Sign in again.');
  const res = await fetch(`/api/bookings/contracts${path}`, {
    method: init?.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status < 500 && data.error ? data.error : 'Something went wrong. Try again.');
  return data as T;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');

export default function ContractsPanel({ bookingId, contractUrl }: ContractsPanelProps) {
  const uid = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [contracts, setContracts] = useState<BookingContract[] | null>(null);
  const [kind, setKind] = useState<ContractKind>('sent');
  const [uploading, setUploading] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const load = useCallback(async () => {
    try {
      const { contracts: rows } = await call<{ contracts: BookingContract[] }>(`?bookingId=${encodeURIComponent(bookingId)}`);
      setContracts(rows);
    } catch (e) {
      setContracts([]);
      setError(`Couldn’t load contracts. ${messageOf(e)}`);
    }
  }, [bookingId]);

  useEffect(() => { void load(); }, [load]);

  const upload = async (file: File | undefined) => {
    if (!file || uploading) return;
    setError('');
    setDone('');
    const problem = contractFileProblem(file);
    if (problem) { setError(problem); if (fileRef.current) fileRef.current.value = ''; return; }
    setUploading(true);
    try {
      const { path, token } = await call<{ path: string; token: string }>('/upload-url', {
        method: 'POST', body: { bookingId, mimeType: file.type, size: file.size },
      });
      const { error: upErr } = await supabase.storage.from(CONTRACT_BUCKET)
        .uploadToSignedUrl(path, token, file, { contentType: file.type });
      if (upErr) throw new Error(`Couldn’t upload “${file.name}”. Try again.`);
      const { contract } = await call<{ contract: BookingContract }>('', {
        method: 'POST', body: { bookingId, path, fileName: file.name, kind },
      });
      setContracts(prev => [contract, ...(prev ?? [])]);
      setDone(`Added “${contract.file_name}”.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const open = async (c: BookingContract) => {
    setError('');
    // Opened before the request so the browser doesn't block it as a pop-up.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    setBusyId(c.id);
    try {
      const { url } = await call<{ url: string }>(`/${c.id}`);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch (e) {
      tab?.close();
      setError(messageOf(e));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (c: BookingContract) => {
    setError('');
    setDone('');
    setBusyId(c.id);
    try {
      await call(`/${c.id}`, { method: 'DELETE' });
      setContracts(prev => (prev ?? []).filter(x => x.id !== c.id));
      setConfirmId(null);
      setDone(`Removed “${c.file_name}”.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className={css.panel} aria-labelledby={`${uid}-title`}>
      <div className={css.panelHead}>
        <h2 className={css.panelTitle} id={`${uid}-title`}>Contracts</h2>
        <span className={css.panelMeta}>Admins only</span>
      </div>

      {contracts === null && <p className={css.note} role="status">Loading contracts…</p>}
      {contracts?.length === 0 && !contractUrl && !error && (
        <p className={css.note}>No contract yet. Add the copy you sent, then the signed one when it comes back.</p>
      )}
      {(!!contracts?.length || contractUrl) && (
        <ul className={css.list}>
          {contracts?.map(c => (
            <li key={c.id} className={css.row} style={{ flexWrap: 'wrap' }}>
              <div className={css.rowText} style={{ flexBasis: '12rem' }}>
                <p className={css.rowMain} title={c.file_name}>{c.file_name}</p>
                <p className={css.rowSub}>
                  {CONTRACT_KIND_LABELS[c.kind]} · {new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · {formatBytes(c.size_bytes)}
                </p>
              </div>
              {confirmId === c.id ? (
                <div className={css.formActions} role="group" aria-label={`Remove ${c.file_name}?`}>
                  <button type="button" className="btn btn-ghost" style={{ color: 'var(--red)', minHeight: 44 }} disabled={busyId === c.id} onClick={() => void remove(c)}>Yes, remove</button>
                  <button type="button" className="btn btn-ghost" style={{ minHeight: 44 }} disabled={busyId === c.id} onClick={() => setConfirmId(null)}>Keep it</button>
                </div>
              ) : (
                <div className={css.formActions}>
                  <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} aria-label={`Open ${c.file_name}`} disabled={busyId === c.id} onClick={() => void open(c)}>Open</button>
                  <button type="button" className="btn btn-ghost" style={{ minHeight: 44 }} aria-label={`Remove ${c.file_name}`} onClick={() => setConfirmId(c.id)}>Remove</button>
                </div>
              )}
            </li>
          ))}
          {contractUrl && (
            <li className={css.row}>
              <div className={css.rowText}><p className={css.rowMain}>Contract link</p><p className={css.rowSub}>Change it under Edit show</p></div>
              <a className="btn btn-secondary" style={{ minHeight: 44 }} href={contractUrl} target="_blank" rel="noopener noreferrer">Open contract link</a>
            </li>
          )}
        </ul>
      )}

      <div className={css.formGrid}>
        <div className="field">
          <label className="field-label" htmlFor={`${uid}-kind`}>Which copy is this?</label>
          <select id={`${uid}-kind`} className="select" value={kind} disabled={uploading} onChange={e => setKind(e.target.value as ContractKind)}>
            {CONTRACT_KINDS.map(k => <option key={k} value={k}>{CONTRACT_KIND_LABELS[k]}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${uid}-file`}>{uploading ? 'Uploading…' : 'Upload contract'}</label>
          <input ref={fileRef} id={`${uid}-file`} className="input" type="file" accept="application/pdf,image/jpeg,image/png"
            disabled={uploading} aria-describedby={`${uid}-hint`} onChange={e => void upload(e.target.files?.[0])} />
        </div>
      </div>
      <p className={css.note} id={`${uid}-hint`}>PDF, JPG or PNG, up to 10 MB. Pick which copy it is first; it uploads as soon as you choose the file.</p>
      {error && <p className={css.error} role="alert">{error}</p>}
      <p className={css.ok} role="status">{uploading ? 'Uploading…' : done}</p>
    </section>
  );
}
