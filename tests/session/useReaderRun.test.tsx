import { describe, it, expect, vi } from 'vitest';
import { act } from 'react';
import { readerSession } from 'hds-lib';
import { progressOfEnvelope, useReaderRun, type ReaderRun, type ReaderRunOptions } from '../../src/session/useReaderRun';
import type { ReaderClient } from '../../src/session/client';
import { sessionOfRecording, type Recording } from '../../src/session/recording';
import { replayFetch } from '../../src/session/replay';
import { render } from '../render';
import { DOC, ENDPOINT, fixture, noon } from './helpers';

/** A replay client whose every request is seen. */
function spiedClient (recording: Recording) {
  const replay = replayFetch(recording, { base: ENDPOINT });
  const calls: string[] = [];
  const f = (async (input: any, init?: any) => {
    calls.push(`${init?.method ?? 'GET'} ${String(input).replace(ENDPOINT, '')}`);
    return await replay(input, init);
  }) as typeof fetch;
  const client: ReaderClient = { session: readerSession.sessionClient({ baseUrl: ENDPOINT, key: 'k', fetch: f, pollMs: 0 }), mode: 'replay', recording, engineVersion: async () => recording.engineVersion };
  return { client, calls };
}

function mount (opts: ReaderRunOptions) {
  const holder: { run: ReaderRun | null } = { run: null };
  function Probe () {
    holder.run = useReaderRun(opts);
    return <p data-phase={holder.run.phase}>{holder.run.status}</p>;
  }
  const view = render(<Probe />);
  return { holder, view };
}

const flush = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); }); };

describe('useReaderRun progress', () => {
  it('keeps each polled reading envelope\'s progress in the log, and none once the read is over', async () => {
    const rec = fixture('chart-row-date');
    // the read's 202 and its first poll say how far it is (engine 0.57.0); invented counts on the synthetic fixture
    (rec.entries[2] as any).responseJson.progress = { step: 'grid-found', total: 12 };
    (rec.entries[3] as any).responseJson.progress = { step: 'rows-read', done: 3, total: 12 };
    const { client } = spiedClient(rec);
    const { holder, view } = mount({ client, document: DOC });
    await act(async () => { await holder.run!.start(); });
    const seen = holder.run!.log.map((e) => e.progress).filter((p) => p != null);
    expect(seen).toEqual([{ step: 'grid-found', total: 12 }, { step: 'rows-read', done: 3, total: 12 }]);
    expect(holder.run!.progress).toBeNull();
    expect(holder.run!.log[holder.run!.log.length - 1].progress).toBeNull();
    view.unmount();
  });
  it('reads an envelope\'s progress tolerantly', () => {
    expect(progressOfEnvelope({ status: 'reading', progress: { step: 'rows-read', done: 3, total: 12 } })).toEqual({ step: 'rows-read', done: 3, total: 12 });
    expect(progressOfEnvelope({ status: 'reading', progress: { step: 'rows-read', done: -1, total: 'x' } })).toEqual({ step: 'rows-read' });
    expect(progressOfEnvelope({ status: 'read', progress: { step: 'rows-read', done: 3, total: 12 } })).toBeNull();
    expect(progressOfEnvelope({ status: 'reading' })).toBeNull();
    expect(progressOfEnvelope(null)).toBeNull();
  });
});

describe('useReaderRun', () => {
  it('opens, sends, reads (through the polls), answers the row day, and deletes the session on unmount', async () => {
    const { client, calls } = spiedClient(fixture('chart-row-date'));
    const { holder, view } = mount({ client, document: DOC, profile: { subject: 'synthetic-trainer', kinds: ['menstrual-cycle-chart'] } });
    expect(holder.run?.phase).toBe('idle');
    expect(holder.run?.actions).toBeNull();

    await act(async () => { await holder.run!.start(); });
    expect(holder.run).toMatchObject({ phase: 'done', status: 'awaiting-answers', sessionId: 's-synth-1', documentId: 'd-synth-chart-1', holdCode: null, error: null });
    expect(holder.run?.cost.map((c) => c.task)).toEqual(['prepare', 'read-chart']);
    expect(holder.run?.draft?.rows).toHaveLength(1);
    expect(holder.run?.conversation?.questions[0].code).toBe('which-row-date');

    let outcome: any;
    await act(async () => { outcome = await holder.run!.actions!.answer('q-row-1', { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'day' }, 1); });
    expect(outcome).toEqual({ ok: true });
    expect(holder.run?.status).toBe('read');
    expect(holder.run?.draft?.rows[0].startDate).toBe('2026-01-05');

    // a value decision stays local, drawn at once
    await act(async () => { await holder.run!.actions!.dismiss(['g-1-3'], 'skip', 1); });
    expect(holder.run?.store.all()).toEqual([{ candidateId: 'g-1-3', action: 'skip' }]);
    expect(holder.run?.conversation?.proposedValues.find((p) => p.candidateId === 'g-1-3')?.state).toBe('skipped');

    // a part not read is not confirmable: refused, not decided, not in the journal
    await act(async () => { outcome = await holder.run!.actions!.confirm(['g-1-1', 'n-1-4'], 1); });
    expect(outcome).toEqual({ ok: true, refused: [{ candidateId: 'n-1-4', reason: 'status' }] });
    expect(holder.run?.store.get('n-1-4')).toBeUndefined();
    expect(holder.run?.journal.filter((e) => e.kind === 'values').map((e) => (e as any).candidateIds)).toEqual([['g-1-3'], ['g-1-1']]);

    view.unmount();
    await flush();
    expect(calls[calls.length - 1]).toBe('DELETE /sessions/s-synth-1');
  });

  it('shows busy as its own state, then the document\'s error on retry; leave deletes the session', async () => {
    const { client, calls } = spiedClient(fixture('chart-busy-error'));
    const { holder, view } = mount({ client, document: DOC });
    await act(async () => { await holder.run!.start(); });
    expect(holder.run).toMatchObject({ phase: 'busy', step: 'read', error: { reason: 'busy', status: 409 } });

    await act(async () => { await holder.run!.retry(); });
    expect(holder.run).toMatchObject({ phase: 'error', status: 'error', errorCode: 'reading-failed', error: null });
    expect(holder.run?.cost.map((c) => c.task)).toEqual(['prepare', 'read-chart']);

    await act(async () => { await holder.run!.leave(); });
    expect(holder.run).toMatchObject({ phase: 'closed', closeTotal: { task: 'total', calls: 1 } });
    view.unmount();
    await flush();
    expect(calls.filter((c) => c.startsWith('DELETE'))).toEqual(['DELETE /sessions/s-synth-2']);
  });

  it('refuses an answer the recording does not hold, and stays where it was', async () => {
    const { client } = spiedClient(fixture('live-s-creighton-0003'));
    const { holder, view } = mount({ client, document: DOC });
    await act(async () => { await holder.run!.start(); });
    expect(holder.run).toMatchObject({ phase: 'done', status: 'awaiting-answers', notRecorded: false });
    const draft = holder.run!.view;
    const q = draft!.questions[0].questionId;
    let out: unknown;
    await act(async () => { out = await holder.run!.actions!.answer(q, { action: 'confirm' }, 1); });
    expect(out).toEqual({ ok: false, reason: 'not-recorded' });
    expect(holder.run).toMatchObject({ phase: 'done', status: 'awaiting-answers', error: null, notRecorded: true, journal: [] });
    expect(holder.run!.view).toBe(draft);
    await act(async () => { await holder.run!.leave(); });
    expect(holder.run).toMatchObject({ phase: 'closed', error: null });
    view.unmount();
  });

  it('sends the kept bytes again when a step answers needs-document', async () => {
    const env = (status: string, extra: Record<string, unknown> = {}) => ({ session: 's', status, results: { documentId: 'd', values: [], questions: [], notices: [] }, cost: [], ...extra });
    const session: any = {
      open: vi.fn(async () => ({ session: 's', status: 'opened', results: { session: 's' }, cost: [] })),
      submit: vi.fn(async () => ({ session: 's', status: 'prepared', results: { documents: [{ documentId: 'd' }] }, cost: [] })),
      read: vi.fn(async () => env('on-hold', { holdCode: 'needs-document' })),
      close: vi.fn(async () => ({ session: 's', status: 'closed', results: { records: 0 }, cost: [] }))
    };
    const { holder, view } = mount({ client: { session, mode: 'live', recording: null, engineVersion: async () => null }, document: DOC });
    session.submit.mockImplementationOnce(async () => ({ session: 's', status: 'prepared', results: { documents: [{ documentId: 'd' }] }, cost: [] }))
      .mockImplementationOnce(async () => env('read'));
    await act(async () => { await holder.run!.start(); });
    expect(session.submit).toHaveBeenCalledTimes(2);
    expect(session.submit.mock.calls[1][1].bytes).toBe(DOC.bytes);
    expect(holder.run?.status).toBe('read');
    view.unmount();
    await flush();
    expect(session.close).toHaveBeenCalledWith('s');
  });

  it('ignores a step that ends after unmount, and deletes a session opened late', async () => {
    let opened!: (v: unknown) => void;
    const session: any = {
      open: vi.fn(() => new Promise((resolve) => { opened = resolve; })),
      close: vi.fn(async () => ({ results: {} }))
    };
    const { holder, view } = mount({ client: { session, mode: 'live', recording: null, engineVersion: async () => null }, document: DOC });
    let started!: Promise<void>;
    act(() => { started = holder.run!.start(); });
    view.unmount();
    opened({ session: 'late', status: 'opened', results: { session: 'late' }, cost: [] });
    await started;
    expect(session.close).toHaveBeenCalledWith('late');
  });
});

describe('useReaderRun identity (0.19.0)', () => {
  const env = (status: string, results: unknown = { documentId: 'd', values: [], questions: [], notices: [] }) => ({ session: 's', status, results, cost: [] });
  const live = (session: any) => ({ session, mode: 'live' as const, recording: null, engineVersion: async () => null });
  const base = () => ({
    open: vi.fn(async () => env('opened', { session: 's' })),
    submit: vi.fn(async () => env('prepared', { documents: [{ documentId: 'd' }] })),
    read: vi.fn(async () => env('identity-pending')),
    identify: vi.fn(async () => env('identity-pending', { documentId: 'd', outcome: 'printed', name: 'MADE-UP Name', birthDate: '1980-01-02' })),
    settleIdentity: vi.fn(async () => env('awaiting-answers', { documentId: 'd', values: [{ candidateId: 'v1' }], questions: [], notices: [] })),
    close: vi.fn(async () => env('closed', { records: 0 }))
  });

  it('says what the Reader read as the person, then gives the values once settled mine', async () => {
    const session = base();
    const { holder, view } = mount({ client: live(session), document: DOC, profile: { subject: 't', identityMode: 'return' } });
    await act(async () => { await holder.run!.start(); });
    expect(session.open).toHaveBeenCalledWith({ subject: 't', identityMode: 'return' });
    expect(holder.run).toMatchObject({ phase: 'done', status: 'identity-pending', identity: null, identityUnavailable: false });
    await act(async () => { await holder.run!.identify(); });
    expect(holder.run).toMatchObject({ status: 'identity-pending', identity: { outcome: 'printed', name: 'MADE-UP Name', birthDate: '1980-01-02' } });
    await act(async () => { await holder.run!.settleIdentity('mine'); });
    expect(session.settleIdentity).toHaveBeenCalledWith('s', 'd', 'mine', expect.anything());
    expect(holder.run).toMatchObject({ status: 'awaiting-answers', phase: 'done' });
    expect(holder.run!.view?.values).toHaveLength(1);
    view.unmount();
  });

  it('asks a fresh read only when told (engine 0.86.0 read cache), never by default', async () => {
    const session = base();
    const { holder, view } = mount({ client: live(session), document: DOC, profile: { subject: 't' } });
    await act(async () => { await holder.run!.start(); });
    expect(session.read.mock.calls[0][2]).not.toHaveProperty('fresh');
    await act(async () => { await holder.run!.start({ fresh: true }); });
    expect(session.read.mock.calls[1][2]).toMatchObject({ fresh: true });
    view.unmount();
  });

  it('opens without an identity mode, and says so, when the key may not use it (403)', async () => {
    const session = base();
    session.open.mockImplementationOnce(async () => { throw Object.assign(new Error('scope'), { innerObject: { status: 403, reason: 'scope-refused' } }); });
    session.read.mockImplementationOnce(async () => env('awaiting-answers'));
    const { holder, view } = mount({ client: live(session), document: DOC, profile: { subject: 't', identityMode: 'return' } });
    await act(async () => { await holder.run!.start(); });
    expect(session.open.mock.calls[1][0]).toEqual({ subject: 't' });
    expect(holder.run).toMatchObject({ phase: 'done', status: 'awaiting-answers', identityUnavailable: true, error: null });
    view.unmount();
  });
});

describe('useReaderRun resume (0.24.0)', () => {
  it('finds the session and the document a recording read, none once it deleted the session', () => {
    const rec = fixture('chart-row-date');
    expect(sessionOfRecording(rec)).toBeNull();
    rec.entries = rec.entries.filter((e) => e.method !== 'DELETE');
    expect(sessionOfRecording(rec)).toEqual({ sessionId: 's-synth-1', documentId: 'd-synth-chart-1' });
    expect(sessionOfRecording({ ...rec, entries: rec.entries.slice(0, 1) })).toBeNull();
  });

  it('takes the session up again: its draft polled while it reads, then answers go on in it', async () => {
    const rec = fixture('chart-row-date');
    // the page went during the read: what is left to serve is the draft's polls, the answer and its draft
    rec.entries = rec.entries.filter((e) => e.seq >= 4 && e.seq <= 7);
    const { client, calls } = spiedClient(rec);
    const { holder, view } = mount({ client, document: DOC });
    let out: unknown;
    await act(async () => { out = await holder.run!.resume({ sessionId: 's-synth-1', documentId: 'd-synth-chart-1' }); });
    expect(out).toEqual({ ok: true });
    expect(calls).toEqual(['GET /sessions/s-synth-1/documents/d-synth-chart-1', 'GET /sessions/s-synth-1/documents/d-synth-chart-1']);
    expect(holder.run).toMatchObject({ phase: 'done', step: 'draft', status: 'awaiting-answers', sessionId: 's-synth-1', documentId: 'd-synth-chart-1', cost: [] });
    expect(holder.run?.conversation?.questions[0].code).toBe('which-row-date');
    await act(async () => { out = await holder.run!.actions!.answer('q-row-1', { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'day' }, 1); });
    expect(out).toEqual({ ok: true });
    expect(holder.run?.status).toBe('read');
    view.unmount();
  });

  it('keeps the session on unmount when told (0.27.0), still deletes it on leave', async () => {
    const env = (status: string, results: unknown) => ({ session: 's', status, results, cost: [] });
    const session: any = {
      open: vi.fn(async () => env('opened', { session: 's' })),
      submit: vi.fn(async () => env('prepared', { documents: [{ documentId: 'd' }] })),
      read: vi.fn(async () => env('awaiting-answers', { documentId: 'd', values: [], questions: [], notices: [] })),
      close: vi.fn(async () => env('closed', { records: 0 }))
    };
    const client = { session, mode: 'live' as const, recording: null, engineVersion: async () => null };
    let keep = true;
    const kept = mount({ client, document: DOC, keepOnUnmount: () => keep });
    await act(async () => { await kept.holder.run!.start(); });
    kept.view.unmount();
    await flush();
    expect(session.close).not.toHaveBeenCalled();

    // asked at unmount: a review finished meanwhile is deleted
    const finished = mount({ client, document: DOC, keepOnUnmount: () => keep });
    await act(async () => { await finished.holder.run!.start(); });
    keep = false;
    finished.view.unmount();
    await flush();
    expect(session.close).toHaveBeenCalledTimes(1);

    keep = true;
    const left = mount({ client, document: DOC, keepOnUnmount: () => keep });
    await act(async () => { await left.holder.run!.start(); });
    await act(async () => { await left.holder.run!.leave(); });
    left.view.unmount();
    await flush();
    expect(session.close).toHaveBeenCalledTimes(2);
  });

  it('says the Reader no longer holds the session, keeps none, and deletes none', async () => {
    const calls: string[] = [];
    const f = (async (input: any, init?: any) => {
      calls.push(`${init?.method ?? 'GET'} ${String(input).replace(ENDPOINT, '')}`);
      return new Response(JSON.stringify({ error: { id: 'unknown-session' } }), { status: 404, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const client: ReaderClient = { session: readerSession.sessionClient({ baseUrl: ENDPOINT, key: 'k', fetch: f, pollMs: 0 }), mode: 'live', recording: null, engineVersion: async () => null };
    const { holder, view } = mount({ client, document: DOC });
    let out: unknown;
    await act(async () => { out = await holder.run!.resume({ sessionId: 'gone', documentId: 'd' }); });
    expect(out).toEqual({ ok: false, reason: 'unknown-session' });
    expect(holder.run).toMatchObject({ phase: 'error', sessionId: null, documentId: null, error: { reason: 'unknown-session', status: 404 } });
    view.unmount();
    await flush();
    expect(calls).toEqual(['GET /sessions/gone/documents/d']);
  });
});
