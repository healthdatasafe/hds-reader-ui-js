import { describe, it, expect } from 'vitest';
import { createReaderClient } from '../../src/session/client';
import { createRecording, isRecording, pathPattern, pathUnder, recordingFetch, samePath, sha256Hex } from '../../src/session/recording';
import { replayFetch, ReplayMismatchError } from '../../src/session/replay';
import { BYTES, DOC, ENDPOINT, fixture } from './helpers';

describe('replay', () => {
  it('drives the real hds-lib client end to end: 202 → poll → draft, answer, close', async () => {
    const { session } = createReaderClient({ endpoint: ENDPOINT, mode: 'replay', recording: fixture('chart-row-date') });
    const opened = await session.open({ subject: 'synthetic-trainer', kinds: ['menstrual-cycle-chart'] });
    expect(opened.status).toBe('opened');
    const submitted: any = await session.submit(opened.session, DOC);
    const documentId = submitted.results.documents[0].documentId;
    // the read answers 202 `reading`; hds-lib polls the draft twice before it is over
    const read = await session.read(opened.session, documentId);
    expect(read.status).toBe('awaiting-answers');
    expect(read.results.questions.map((q) => q.code)).toEqual(['which-row-date']);
    const answered = await session.answer(opened.session, documentId, [{ questionId: 'q-row-1', action: 'confirm', day: '2026-01-05' }]);
    expect(answered.status).toBe('read');
    expect(answered.results.values.filter((v) => typeof v.proposal?.time === 'number')).toHaveLength(3);
    const closed = await session.close(opened.session);
    expect(closed.results.records).toBe(2);
  });

  it('fails loudly on a request the recording did not make, and past its end', async () => {
    const f = replayFetch(fixture('chart-row-date'), { base: ENDPOINT });
    await expect(f(`${ENDPOINT}/sessions/x`, { method: 'GET' })).rejects.toThrow(/request 1 was POST \/sessions, got GET \/sessions\/:session/);
    const short = replayFetch({ ...fixture('chart-row-date'), entries: [] });
    await expect(short(`${ENDPOINT}/sessions`, { method: 'POST' })).rejects.toBeInstanceOf(ReplayMismatchError);
  });

  it('skips recorded reads the replaying client does not make, never a write (the live recording: a last GET before DELETE)', async () => {
    const live = fixture('live-s-creighton-0003');
    const { session } = createReaderClient({ endpoint: ENDPOINT, mode: 'replay', recording: live });
    const opened = await session.open({ subject: 'synthetic-trainer' });
    const submitted: any = await session.submit(opened.session, DOC);
    const read = await session.read(opened.session, submitted.results.documents[0].documentId);
    expect(read.status).toBe('awaiting-answers');
    const closed = await session.close(opened.session);
    expect(closed.status).toBe('closed');
    const f = replayFetch(live, { base: ENDPOINT });
    await expect(f(`${ENDPOINT}/sessions/x`, { method: 'DELETE' })).rejects.toBeInstanceOf(ReplayMismatchError);
  });

  it('gives hds-lib the recorded refusal (409 busy)', async () => {
    const { session } = createReaderClient({ endpoint: ENDPOINT, mode: 'replay', recording: fixture('chart-busy-error') });
    const opened = await session.open({ subject: 's' });
    await session.submit(opened.session, DOC);
    await expect(session.read(opened.session, 'd-synth-chart-2')).rejects.toMatchObject({ innerObject: { reason: 'busy', status: 409 } });
  });
});

describe('the recorder', () => {
  it('keeps neither the Authorization header nor the bytes: a hash, a media type, a size', async () => {
    const recording = createRecording();
    const { session, recording: rec } = createReaderClient({ endpoint: ENDPOINT, mode: 'live', appKey: 'app-key-do-not-record', fetchImpl: replayFetch(fixture('chart-row-date'), { base: ENDPOINT }), pollMs: 0, recording });
    expect(rec).toBe(recording);
    const opened = await session.open({ subject: 'synthetic-trainer', kinds: ['menstrual-cycle-chart'] });
    await session.submit(opened.session, DOC);
    await session.read(opened.session, 'd-synth-chart-1');
    const json = JSON.stringify(recording);
    expect(json).not.toMatch(/app-key-do-not-record|authorization|bearer/i);
    expect(json).not.toContain('SYNTHETIC-CHART-BYTES');
    expect(json).not.toContain(Buffer.from(BYTES).toString('base64'));
    const sent = recording.entries.find((e) => e.document != null);
    expect(sent?.document).toEqual({ sha256: await sha256Hex(BYTES), mediaType: 'image/png', size: BYTES.byteLength });
    expect(sent).not.toHaveProperty('requestJson');
    expect(recording.entries.map((e) => `${e.seq} ${e.method} ${e.path} ${e.status}`)).toEqual([
      '1 POST /sessions 201',
      '2 POST /sessions/:session/documents 200',
      '3 POST /sessions/:session/documents/:document/read 202',
      '4 GET /sessions/:session/documents/:document 202',
      '5 GET /sessions/:session/documents/:document 200'
    ]);
    expect(recording.entries[0].requestJson).toEqual({ subject: 'synthetic-trainer', kinds: ['menstrual-cycle-chart'] });
    expect(recording.kbVersion).toBe('1.4.0');
    expect(recording.engineVersion).toBe('0.54.1');
    expect(isRecording(recording)).toBe(true);
    // what it recorded replays
    const again = createReaderClient({ endpoint: ENDPOINT, mode: 'replay', recording: JSON.parse(json) });
    const o = await again.session.open({ subject: 'synthetic-trainer' });
    await again.session.submit(o.session, DOC);
    expect((await again.session.read(o.session, 'd-synth-chart-1')).status).toBe('awaiting-answers');
  });

  it('takes the engine version from GET /status when the engine answers it, never recording that call', async () => {
    const replay = replayFetch(fixture('chart-row-date'), { base: ENDPOINT });
    const f = (async (input: any, init?: any) => String(input).endsWith('/status')
      ? new Response(JSON.stringify({ status: 'ok', version: '0.55.0' }), { status: 200 })
      : await replay(input, init)) as typeof fetch;
    const client = createReaderClient({ endpoint: ENDPOINT, mode: 'live', appKey: 'k', fetchImpl: f, pollMs: 0 });
    expect(await client.engineVersion()).toBe('0.55.0');
    expect(client.recording?.engineVersion).toBe('0.55.0');
    expect(client.recording?.entries).toHaveLength(0);
    const offline = createReaderClient({ endpoint: ENDPOINT, mode: 'live', appKey: 'k', fetchImpl: (async () => { throw new TypeError('cors'); }) as any });
    expect(await offline.engineVersion()).toBeNull();
  });

  it('records a failed request with status 0 and rethrows', async () => {
    const rec = createRecording();
    const f = recordingFetch((async () => { throw new TypeError('Failed to fetch'); }) as any, rec, { base: ENDPOINT });
    await expect(f(`${ENDPOINT}/sessions`, { method: 'POST', body: '{}' })).rejects.toThrow('Failed to fetch');
    expect(rec.entries).toMatchObject([{ seq: 1, method: 'POST', path: '/sessions', status: 0, error: 'TypeError', requestJson: {} }]);
  });

  it('rewrites session and document ids in paths', () => {
    expect(pathPattern('/sessions/abc/documents/d1/answers')).toBe('/sessions/:session/documents/:document/answers');
    expect(pathPattern('/sessions/abc/documents')).toBe('/sessions/:session/documents');
    expect(pathPattern('/sessions')).toBe('/sessions');
    expect(pathPattern('/reader/sessions/abc')).toBe('/reader/sessions/:session');
  });

  it('keeps paths relative to the endpoint, absolute or relative (a dev proxy at /reader)', async () => {
    expect(pathUnder('/reader/sessions/s1', '/reader')).toBe('/sessions/s1');
    expect(pathUnder('/reader', '/reader/')).toBe('/');
    expect(pathUnder('https://h/base/sessions/s1?x=1', 'https://h/base/')).toBe('/sessions/s1');
    expect(pathUnder('/readers/sessions/s1', '/reader')).toBe('/readers/sessions/s1');
    for (const endpoint of ['/reader', ENDPOINT, 'https://reader.example']) {
      const recording = createRecording();
      const { session } = createReaderClient({ endpoint, mode: 'live', appKey: 'k', fetchImpl: replayFetch(fixture('chart-row-date'), { base: endpoint }), pollMs: 0, recording });
      const opened = await session.open({ subject: 'synthetic-trainer' });
      await session.submit(opened.session, DOC);
      expect(recording.entries.map((e) => e.path)).toEqual(['/sessions', '/sessions/:session/documents']);
    }
  });
});

describe('a recording replayed under another endpoint', () => {
  const drive = async (endpoint: string, recording: ReturnType<typeof fixture>) => {
    const { session } = createReaderClient({ endpoint, mode: 'replay', recording });
    const opened = await session.open({ subject: 'synthetic-trainer' });
    await session.submit(opened.session, DOC);
    return (await session.read(opened.session, 'd-synth-chart-1')).status;
  };

  it('recorded live through /reader, replays against an absolute endpoint, and the other way round', async () => {
    const proxied = createRecording();
    const live = createReaderClient({ endpoint: '/reader', mode: 'live', appKey: 'k', fetchImpl: replayFetch(fixture('chart-row-date'), { base: '/reader' }), pollMs: 0, recording: proxied });
    const o = await live.session.open({ subject: 's' });
    await live.session.submit(o.session, DOC);
    await live.session.read(o.session, 'd-synth-chart-1');
    expect(proxied.entries[0].path).toBe('/sessions');
    expect(await drive(ENDPOINT, structuredClone(proxied))).toBe('awaiting-answers');
    expect(await drive('https://other.example', structuredClone(proxied))).toBe('awaiting-answers');
    expect(await drive('/reader', fixture('chart-row-date'))).toBe('awaiting-answers');
  });

  it('matches whatever the prefix: a recording that kept /reader, a replay given no base', async () => {
    const kept = fixture('chart-row-date');
    for (const e of kept.entries) e.path = '/reader' + e.path.replace(/:session/, 's-old');
    expect(await drive(ENDPOINT, kept)).toBe('awaiting-answers');
    const f = replayFetch(fixture('chart-row-date'));
    expect((await f('https://h/elsewhere/sessions', { method: 'POST', body: '{}' })).status).toBe(201);
    await expect(f('https://h/elsewhere/sessions/x/documents/d', { method: 'GET' })).rejects.toBeInstanceOf(ReplayMismatchError);
    expect(samePath('/sessions/:session', '/sessions/:session/documents')).toBe(false);
    expect(samePath('/sessions', '/')).toBe(false);
  });
});
