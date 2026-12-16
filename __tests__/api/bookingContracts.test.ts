// __tests__/api/bookingContracts.test.ts
//
// /api/bookings/contracts* run with the service role, and contracts state the
// pay. These drive the real handlers: Members are refused before any contract
// work, a show or contract in another band is a 404, and only a genuine PDF,
// JPG or PNG uploaded for that show is recorded.

const mockGetUser = jest.fn();
const mockFrom = jest.fn();
const storage = {
  createSignedUploadUrl: jest.fn(), createSignedUrl: jest.fn(), download: jest.fn(), remove: jest.fn(),
};
const mockBucket = jest.fn((_name: string) => storage);

jest.mock('../../lib/supabase', () => ({
  getServiceClient: () => ({ from: mockFrom, auth: { getUser: mockGetUser }, storage: { from: mockBucket } }),
}));
jest.mock('@sentry/nextjs', () => ({ captureException: jest.fn() }));

import type { NextApiRequest, NextApiResponse } from 'next';
import indexHandler from '../../pages/api/bookings/contracts/index';
import uploadHandler from '../../pages/api/bookings/contracts/upload-url';
import idHandler from '../../pages/api/bookings/contracts/[id]';
import { contractFileProblem, MAX_CONTRACT_BYTES } from '../../lib/bookingContracts';
import { isContractPath, newContractPath, sniffContractType } from '../../lib/server/bookingContracts';

const ACT = '11111111-1111-4111-8111-111111111111';
const SHOW = '22222222-2222-4222-8222-222222222222';
const CONTRACT = '33333333-3333-4333-8333-333333333333';
const PATH = `${ACT}/${SHOW}/44444444-4444-4444-8444-444444444444.pdf`;
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);

type Call = { table: string; filters: Array<[string, unknown]>; insert?: Record<string, unknown>; update?: Record<string, unknown> };
let calls: Call[];
let role: string;
let showAct: string;
let existing: { id: string } | null;
let contractAct: string;
let insertError: { code: string; message: string } | null;

function query(table: string) {
  const call: Call = { table, filters: [] };
  calls.push(call);
  const actFilterMisses = (act: string) => call.filters.some(([k, v]) => k === 'act_id' && v !== act);
  const one = () => {
    if (table === 'profiles') return { data: { act_id: ACT, role }, error: null };
    if (table === 'bookings') return { data: actFilterMisses(showAct) ? null : { id: SHOW, act_id: showAct }, error: null };
    if (call.insert) return insertError ? { data: null, error: insertError } : { data: { id: CONTRACT, ...call.insert }, error: null };
    if (call.filters.some(([k]) => k === 'storage_path')) return { data: existing, error: null };
    return { data: actFilterMisses(contractAct) ? null : { id: CONTRACT, storage_path: PATH }, error: null };
  };
  const c: Record<string, unknown> = {};
  for (const m of ['select', 'order']) c[m] = () => c;
  for (const m of ['eq', 'is']) c[m] = (k: string, v: unknown) => { call.filters.push([k, v]); return c; };
  c.insert = (v: Record<string, unknown>) => { call.insert = v; return c; };
  c.update = (v: Record<string, unknown>) => { call.update = v; return c; };
  c.single = async () => one();
  c.maybeSingle = async () => one();
  c.then = (f: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(f);
  return c;
}

async function run(handler: (q: NextApiRequest, s: NextApiResponse) => unknown, req: Record<string, unknown>) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  await handler(
    { headers: { authorization: 'Bearer tok' }, query: {}, ...req } as unknown as NextApiRequest,
    { status, json, setHeader: jest.fn() } as unknown as NextApiResponse,
  );
  return { status: status.mock.calls[0][0] as number, body: json.mock.calls[0][0] };
}

const saveReq = (over: Record<string, unknown> = {}) =>
  ({ method: 'POST', body: { bookingId: SHOW, path: PATH, fileName: 'Contract.pdf', kind: 'sent', ...over } });
const uploadReq = { method: 'POST', body: { bookingId: SHOW, mimeType: 'application/pdf', size: 1000 } };

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  calls = []; role = 'band_admin'; showAct = ACT; contractAct = ACT; existing = null; insertError = null;
  mockGetUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
  mockFrom.mockImplementation(query);
  storage.createSignedUploadUrl.mockResolvedValue({ data: { token: 't' }, error: null });
  storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed' }, error: null });
  storage.download.mockResolvedValue({ data: { arrayBuffer: async () => PDF.buffer }, error: null });
  storage.remove.mockResolvedValue({ error: null });
});

describe('who can reach contracts', () => {
  it.each([
    ['list', indexHandler, { method: 'GET', query: { bookingId: SHOW } }],
    ['save', indexHandler, saveReq()],
    ['upload link', uploadHandler, uploadReq],
    ['open', idHandler, { method: 'GET', query: { id: CONTRACT } }],
    ['remove', idHandler, { method: 'DELETE', query: { id: CONTRACT } }],
  ])('refuses a Member: %s', async (_n, handler, req) => {
    role = 'member';
    expect((await run(handler, req)).status).toBe(403);
    expect(calls.map(c => c.table)).toEqual(['profiles']);
    expect(mockBucket).not.toHaveBeenCalled();
  });

  it('404s a show in another band, and lets superadmin through', async () => {
    showAct = 'another-act';
    expect((await run(uploadHandler, uploadReq)).status).toBe(404);
    expect((await run(indexHandler, saveReq())).status).toBe(404);
    role = 'superadmin';
    expect((await run(uploadHandler, uploadReq)).status).toBe(200);
  });

  it.each(['GET', 'DELETE'])('404s a contract in another band on %s', async method => {
    contractAct = 'another-act';
    expect((await run(idHandler, { method, query: { id: CONTRACT } })).status).toBe(404);
    expect(storage.createSignedUrl).not.toHaveBeenCalled();
    expect(calls.some(c => c.update)).toBe(false);
  });
});

describe('adding a contract', () => {
  it('gives an upload link under the show’s own folder', async () => {
    const { status, body } = await run(uploadHandler, uploadReq);
    expect(status).toBe(200);
    expect(isContractPath(body.path, ACT, SHOW)).toBe(true);
  });

  it('refuses a wrong type or an oversized file before making a link', async () => {
    for (const bad of [{ mimeType: 'text/html' }, { size: MAX_CONTRACT_BYTES + 1 }]) {
      expect((await run(uploadHandler, { method: 'POST', body: { ...uploadReq.body, ...bad } })).status).toBe(400);
    }
    expect(storage.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('records the band, show and checked type', async () => {
    expect((await run(indexHandler, saveReq())).status).toBe(201);
    expect(calls.find(c => c.insert)?.insert).toMatchObject({
      act_id: ACT, booking_id: SHOW, mime_type: 'application/pdf', size_bytes: PDF.length, uploaded_by: 'u1',
    });
  });

  it('deletes a file that only claims to be a PDF', async () => {
    storage.download.mockResolvedValue({ data: { arrayBuffer: async () => new TextEncoder().encode('<html>').buffer }, error: null });
    expect((await run(indexHandler, saveReq())).status).toBe(400);
    expect(storage.remove).toHaveBeenCalledWith([PATH]);
    expect(calls.some(c => c.insert)).toBe(false);
  });

  it('refuses a path from another show without touching storage', async () => {
    expect((await run(indexHandler, saveReq({ path: PATH.replace(SHOW, CONTRACT) }))).status).toBe(400);
    expect(mockBucket).not.toHaveBeenCalled();
  });

  it('never deletes the file of a contract already on record', async () => {
    existing = { id: CONTRACT };
    expect((await run(indexHandler, saveReq())).status).toBe(409);
    existing = null;
    insertError = { code: '23505', message: 'duplicate' };
    expect((await run(indexHandler, saveReq())).status).toBe(409);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('cleans up the file when the record cannot be saved', async () => {
    insertError = { code: '23514', message: 'check' };
    expect((await run(indexHandler, saveReq())).status).toBe(500);
    expect(storage.remove).toHaveBeenCalledWith([PATH]);
  });
});

describe('opening and removing', () => {
  it('opens with a 60-second link', async () => {
    const { status, body } = await run(idHandler, { method: 'GET', query: { id: CONTRACT } });
    expect([status, body.url]).toEqual([200, 'https://signed']);
    expect(storage.createSignedUrl).toHaveBeenCalledWith(PATH, 60);
  });

  it('keeps the file and the row when removed', async () => {
    expect((await run(idHandler, { method: 'DELETE', query: { id: CONTRACT } })).status).toBe(200);
    expect(calls.find(c => c.update)?.update).toMatchObject({ deleted_by: 'u1', deleted_at: expect.any(String) });
    expect(storage.remove).not.toHaveBeenCalled();
  });
});

describe('file rules', () => {
  it('reads the type from the bytes', () => {
    expect(sniffContractType(PDF)).toBe('application/pdf');
    expect(sniffContractType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffContractType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffContractType(new Uint8Array())).toBeNull();
  });

  it('rejects traversal and foreign paths', () => {
    expect(isContractPath(newContractPath(ACT, SHOW, 'image/png'), ACT, SHOW)).toBe(true);
    for (const p of [`${ACT}/${SHOW}/../x.pdf`, `${ACT}/${SHOW}/contract.pdf`, `${SHOW}/${ACT}/${PATH.split('/')[2]}`]) {
      expect(isContractPath(p, ACT, SHOW)).toBe(false);
    }
  });

  it('explains a bad pick', () => {
    expect(contractFileProblem({ name: 'a.pdf', size: 10, type: 'application/pdf' })).toBeNull();
    expect(contractFileProblem({ name: 'a.docx', size: 10, type: 'application/msword' })).toMatch(/PDF, JPG or PNG/);
    expect(contractFileProblem({ name: 'a.pdf', size: MAX_CONTRACT_BYTES + 1, type: 'application/pdf' })).toMatch(/10 MB/);
  });
});
