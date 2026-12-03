import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from 'react';
import { createReaderClient } from '../../src/session/client';
import { createRecording, recordingFetch } from '../../src/session/recording';
import { ReaderThread } from '../../src/session/ReaderThread';
import { replayFetch } from '../../src/session/replay';
import { useReaderRun, type ReaderRun, type ReaderRunOptions } from '../../src/session/useReaderRun';
import { useRunQuota } from '../../src/session/useRunQuota';
import { useStepChoices } from 'hds-forms-js/conversation';
import { render } from '../render';
import { DOC, ENDPOINT, fixture } from './helpers';

const now = () => Math.floor(Date.now() / 1000);
const quota = (state: string, version: number, more: Record<string, unknown> = {}) => ({ v: 1, state, asOf: now(), version, ...more });
const LIMITED = { reason: 'daily-limit', what: ['picture'], scope: 'application' };
const flush = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); }); };

/** A live client over a replayed run, each answer given a `quota` by `quotaOf` (its index from 0); `GET /state` answers `state`. */
function liveClient (quotaOf: (n: number) => unknown, state: unknown = null) {
  const replay = replayFetch(fixture('chart-row-date'), { base: ENDPOINT });
  const calls: string[] = [];
  let n = 0;
  const fetchImpl = (async (input: any, init?: any) => {
    const call = `${init?.method ?? 'GET'} ${String(input).replace(ENDPOINT, '')}`;
    calls.push(call);
    if (call === 'GET /state') return new Response(JSON.stringify(state == null ? { error: { id: 'not-found' } } : { quota: state }), { status: state == null ? 404 : 200 });
    if (call.startsWith('DELETE') && n === 1) return new Response('{"status":"closed"}', { status: 200 });
    const res = await replay(input, init);
    const q = quotaOf(n++);
    return q === undefined ? res : new Response(JSON.stringify({ ...await res.json(), quota: q }), { status: res.status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { client: createReaderClient({ endpoint: ENDPOINT, appKey: 'k', mode: 'live', fetchImpl, pollMs: 0 }), calls };
}

function mount (opts: ReaderRunOptions) {
  const holder: { run: ReaderRun | null; quota: ReturnType<typeof useRunQuota> | null } = { run: null, quota: null };
  function Probe () {
    holder.run = useReaderRun(opts);
    holder.quota = useRunQuota(opts.client, holder.run);
    return <p>{holder.quota.quota.state}</p>;
  }
  return { holder, view: render(<Probe />) };
}

afterEach(() => { vi.useRealTimers(); });

describe('useReaderRun quota', () => {
  it('keeps the state of each answer, a lower version dropped, none said changing nothing', async () => {
    const { client } = liveClient((n) => [quota('available', 5), quota('limited-soon', 7), undefined, quota('available', 6)][n]);
    const { holder, view } = mount({ client, document: DOC });
    expect(holder.run!.quota).toBeNull();
    await act(async () => { await holder.run!.start(); });
    expect(holder.run).toMatchObject({ phase: 'done', quota: { state: 'limited-soon', version: 7 } });
    view.unmount();
  });

  it('with `reads`, sends nothing when the opening says it would wait: the session is deleted, the run idle, the reason kept', async () => {
    const until = now() + 3600;
    const { client, calls } = liveClient(() => quota('limited', 1, { ...LIMITED, until }));
    const { holder, view } = mount({ client, document: DOC, reads: 'chart' });
    await act(async () => { await holder.run!.start(); });
    await flush();
    expect(holder.run).toMatchObject({ phase: 'idle', sessionId: null, log: [], quota: { state: 'limited', reason: 'daily-limit', until } });
    expect(calls.filter((c) => c !== 'GET /state')).toEqual(['POST /sessions', 'DELETE /sessions/s-synth-1']);
    expect(holder.quota!.allows('chart')).toBe(false);
    expect(holder.quota!.allows('pdf')).toBe(true);
    expect(await holder.run!.retry()).toMatchObject({ ok: false, reason: 'nothing-to-retry' });
    view.unmount();
  });

  it.each([['pdf', LIMITED], ['picture', { what: ['chart'] }], ['chart', { ...LIMITED, until: 1 }], [undefined, LIMITED]] as const)('reads %s through a limit that does not stop it', async (reads, limit) => {
    const { client } = liveClient(() => quota('limited', 1, limit));
    const { holder, view } = mount({ client, document: DOC, reads });
    await act(async () => { await holder.run!.start(); });
    expect(holder.run!.phase).toBe('done');
    view.unmount();
  });

  it('asks nothing and withholds nothing in a replay, whose recorded state is past', async () => {
    const rec = fixture('chart-row-date');
    for (const e of rec.entries) (e.responseJson as any).quota = quota('paused', 1);
    const client = createReaderClient({ endpoint: ENDPOINT, mode: 'replay', recording: rec });
    const { holder, view } = mount({ client, document: DOC, reads: 'chart' });
    await act(async () => { await holder.run!.start(); });
    expect(holder.run).toMatchObject({ phase: 'done', quota: null });
    expect(holder.quota!.quota.state).toBe('unknown');
    view.unmount();
  });
});

describe('useRunQuota', () => {
  it('asks the sessions server before any session, and never records it', async () => {
    const { client, calls } = liveClient(() => undefined, quota('paused', 3, { reason: 'paused', scope: 'system' }));
    const { holder, view } = mount({ client, document: DOC });
    await flush();
    expect(calls).toEqual(['GET /state']);
    expect(holder.quota!.quota).toMatchObject({ state: 'paused' });
    expect(holder.quota!.allows('chart')).toBe(false);
    expect(client.recording!.entries).toEqual([]);
    view.unmount();
  });

  it('claims nothing with an older engine (404): everything is offered', async () => {
    const { client } = liveClient(() => undefined);
    const { holder, view } = mount({ client, document: DOC });
    await flush();
    expect(holder.quota!.quota.state).toBe('unknown');
    expect(holder.quota!.allows('chart')).toBe(true);
    view.unmount();
  });
});

describe('a recording', () => {
  it('keeps no quota, and the caller still gets it', async () => {
    const sink = createRecording();
    const body = { session: 's', status: 'opened', quota: quota('available', 1, { gauge: { unit: 'calls', period: 'day', used: 3, cap: 9 } }) };
    const f = recordingFetch((async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch, sink, { base: ENDPOINT });
    expect(await (await f(`${ENDPOINT}/sessions`, { method: 'POST', body: '{}' })).json()).toEqual(body);
    expect(sink.entries[0].responseJson).toEqual({ session: 's', status: 'opened' });
  });
});

describe('ReaderThread quota', () => {
  it('says a limit under the thread and withdraws nothing', async () => {
    const { client } = liveClient(() => undefined);
    const holder: { run: ReaderRun | null } = { run: null };
    function Host ({ q }: { q?: any }) {
      const run = useReaderRun({ client, document: DOC });
      holder.run = run;
      return <ReaderThread run={run} contactName='Reader' title='Chart' source={null} stepChoices={useStepChoices(null)} quota={q} locale='en' />;
    }
    const view = render(<Host />);
    await act(async () => { await holder.run!.start(); });
    expect(view.container.querySelector('[data-reader-quota]')).toBeNull();
    const steps = view.container.querySelectorAll('[data-conversation-step]').length;
    view.rerender(<Host q={quota('limited', 1, LIMITED)} />);
    expect(view.container.querySelector('[data-reader-quota="limited"]')?.textContent).toContain('Today’s reading limit is reached.');
    expect(view.container.querySelectorAll('[data-conversation-step]')).toHaveLength(steps);
    view.unmount();
  });
});
