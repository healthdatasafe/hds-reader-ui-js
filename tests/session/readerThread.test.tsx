import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { act } from 'react';
import { cmcConversation, readerSession } from 'hds-lib';
import { STEP_CHOICES_KEY, useStepChoices } from 'hds-forms-js/conversation';
import { ReaderThread } from '../../src/session/ReaderThread';
import { useReaderRun, type ReaderRun } from '../../src/session/useReaderRun';
import type { ReaderClient } from '../../src/session/client';
import type { Recording } from '../../src/session/recording';
import { replayFetch } from '../../src/session/replay';
import { click, render } from '../render';
import { ABOUT, DOC, ENDPOINT, fakeModel, fixture, noon, twoRowView } from './helpers';

/** The run's clock: every log entry and act at this second. */
const T0 = noon('2026-02-01');
const SOURCE = { url: 'data:image/png;base64,AA==', kind: 'image' as const };

/** A replay client whose every request is seen; the first read of the document waits for `release`. */
function gatedClient (recording: Recording) {
  const replay = replayFetch(recording, { base: ENDPOINT });
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let gated = false;
  const f = (async (input: any, init?: any) => {
    const call = `${init?.method ?? 'GET'} ${String(input).replace(ENDPOINT, '')}`;
    calls.push(call);
    if (!gated && call.startsWith('GET /sessions/') && call.includes('/documents/')) { gated = true; await gate; }
    return await replay(input, init);
  }) as typeof fetch;
  const client: ReaderClient = { session: readerSession.sessionClient({ baseUrl: ENDPOINT, key: 'k', fetch: f, pollMs: 0 }), mode: 'replay', recording, engineVersion: async () => recording.engineVersion };
  return { client, calls, release: () => release() };
}

function mount (client: ReaderClient, props: { nowS?: number; engines?: readonly string[] } = {}) {
  const holder: { run: ReaderRun | null } = { run: null };
  function Host ({ nowS }: { nowS?: number }) {
    const run = useReaderRun({ client, document: DOC, now: () => T0 });
    const stepChoices = useStepChoices(null);
    holder.run = run;
    return <ReaderThread run={run} contactName='Reader' title='Chart' source={SOURCE} stepChoices={stepChoices} nowS={nowS} engines={props.engines} />;
  }
  const view = render(<Host nowS={props.nowS} />);
  return { holder, view, rerender: (nowS?: number) => view.rerender(<Host nowS={nowS} />) };
}

const flush = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); }); };
const $ = (root: ParentNode, selector: string) => root.querySelector(selector);
const button = (root: ParentNode, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text) ?? null;
/** Types into a controlled input as a person does. */
function type (input: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => { set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
}
const stepText = (root: ParentNode) => $(root, '[data-conversation-step]')?.textContent ?? '';

let restore: () => void;
beforeAll(() => { restore = fakeModel(); });
afterAll(() => { restore(); sessionStorage.clear(); });

describe('ReaderThread engines', () => {
  it('blocks no value with the Reader\'s engine, every value with none', async () => {
    expect(cmcConversation.vouchedEnginesFor('hds-bridge-reader')).toEqual(['hds-reader']);
    const { client, release } = gatedClient(fixture('chart-row-date'));
    const { holder, view } = mount(client);
    release();
    await act(async () => { await holder.run!.start(); });
    const values = holder.run!.conversation!.proposedValues.filter((pv) => pv.item.content.status === 'check');
    expect(values.map((pv) => cmcConversation.proposalRefusal(pv, ['hds-reader']))).toEqual([null, null, null]);
    expect(values.map((pv) => cmcConversation.proposalRefusal(pv, []))).toEqual(['engine-not-vouched', 'engine-not-vouched', 'engine-not-vouched']);
    view.unmount();
  });
});

describe('ReaderThread', () => {
  it('shows the reader at work and no step while it reads, then the row\'s day, sent only on Save', async () => {
    const { client, calls, release } = gatedClient(fixture('chart-row-date'));
    const { holder, view } = mount(client, { nowS: T0 + 5 });
    const root = view.container;
    expect(root.textContent).toBe('');

    let started!: Promise<void>;
    act(() => { started = holder.run!.start(); });
    await flush();
    expect(holder.run!.phase).toBe('working');
    expect($(root, '[data-document-status]')).not.toBeNull();
    expect($(root, '[data-working-indicator]')?.getAttribute('data-working-indicator')).toBe('');
    expect($(root, '[data-working-indicator]')?.textContent).toContain('Reader is reading “Chart”');
    expect($(root, '[data-conversation-step]')).toBeNull();

    release();
    await act(async () => { await started; });
    expect(holder.run!.status).toBe('awaiting-answers');
    expect($(root, '[data-working-indicator]')).toBeNull();
    expect($(root, '[data-conversation-step="question"] [data-question="which-row-date"]')).not.toBeNull();
    const input = $(root, '[data-conversation-step] input[type="date"]') as HTMLInputElement;
    expect(input.value).toBe('');
    type(input, '2026-01-05');
    await flush();
    expect(calls.some((c) => c.endsWith('/answers'))).toBe(false);
    expect(holder.run!.journal).toEqual([]);

    await act(async () => { button(root, 'Save')!.click(); await new Promise((resolve) => setTimeout(resolve, 0)); });
    await flush();
    expect(calls.filter((c) => c.endsWith('/answers'))).toEqual(['POST /sessions/s-synth-1/documents/d-synth-chart-1/answers']);
    expect(holder.run!.status).toBe('read');
    expect(holder.run!.journal).toEqual([{ at: T0, kind: 'question', questionId: 'q-row-1', answer: { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'day' } }]);
    expect(root.textContent).toMatch(/You gave the day: .*5/);
    view.unmount();
  });

  it('says an answer the replay does not hold, and keeps the step', async () => {
    const { client, release } = gatedClient(fixture('live-s-creighton-0003'));
    const { holder, view } = mount(client);
    const root = view.container;
    release();
    await act(async () => { await holder.run!.start(); });
    const before = $(root, '[data-conversation-step]')?.getAttribute('data-conversation-step');
    expect(before).toBeTruthy();
    expect($(root, '[data-not-recorded]')).toBeNull();
    const q = holder.run!.view!.questions[0].questionId;
    await act(async () => { await holder.run!.actions!.answer(q, { action: 'confirm' }, 1); });
    await flush();
    expect($(root, '[data-not-recorded]')?.textContent).toContain('This replay does not hold that answer');
    expect($(root, '[data-conversation-step]')?.getAttribute('data-conversation-step')).toBe(before);
    expect(root.textContent).not.toContain('Could not be read');
    view.unmount();
  });

  it('decides a value locally and moves to the next with no request; Later writes nothing', async () => {
    sessionStorage.clear();
    const { client, calls, release } = gatedClient(fixture('chart-row-date'));
    const { holder, view } = mount(client);
    const root = view.container;
    release();
    await act(async () => { await holder.run!.start(); });
    await act(async () => { await holder.run!.actions!.answer('q-row-1', { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'day' }, 1); });
    expect($(root, '[data-conversation-step="value"]')).not.toBeNull();
    expect(stepText(root)).toContain('Row 1, box 1');
    const before = calls.length;

    await act(async () => { button(root, 'Confirm')!.click(); await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(calls.length).toBe(before);
    expect(holder.run!.store.all()).toEqual([{ candidateId: 'g-1-1', action: 'confirm' }]);
    expect(holder.run!.journal[1]).toEqual({ at: T0, kind: 'values', action: 'confirm', candidateIds: ['g-1-1'] });
    expect(stepText(root)).toContain('Row 1, box 2');
    expect(root.textContent).toContain('You confirmed a value');

    click(button(root, 'Later'));
    expect(stepText(root)).toContain('Row 1, box 3');
    expect(holder.run!.store.get('g-1-2')).toBeUndefined();
    expect(holder.run!.journal).toHaveLength(2);
    expect(sessionStorage.getItem(STEP_CHOICES_KEY)).toBeNull();
    expect(calls.length).toBe(before);
    // a value still waits: the document waits for her
    expect($(root, '[data-document-status]')?.textContent).toContain('Waiting for your answers');
    view.unmount();
  });

  it('opens every value and question with See everything, decided locally', async () => {
    const { client, calls, release } = gatedClient(fixture('chart-row-date'));
    const { holder, view } = mount(client);
    const root = view.container;
    release();
    await act(async () => { await holder.run!.start(); });
    await act(async () => { await holder.run!.actions!.answer('q-row-1', { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'day' }, 1); });
    const toggle = button(root, 'See everything')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    const before = calls.length;
    const inCard = (text: string) => [...root.querySelectorAll('[data-document-status] button')].filter((b) => b.textContent?.trim() === text);
    expect(inCard('Check on the document')).toHaveLength(0);

    click(toggle);
    expect(button(root, 'Hide')?.getAttribute('aria-expanded')).toBe('true');
    // the row's day as answered, then row 1's three values to check on the document
    expect($(root, '[data-document-status]')?.textContent).toContain('You gave the day');
    expect(inCard('Check on the document')).toHaveLength(3);
    await act(async () => { inCard('Skip')[0].click(); await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(holder.run!.store.all()).toEqual([{ candidateId: 'g-1-1', action: 'skip' }]);
    expect(calls.length).toBe(before);

    click(button(root, 'Hide'));
    expect(button(root, 'See everything')).not.toBeNull();
    expect(inCard('Check on the document')).toHaveLength(0);
    view.unmount();
  });

  it('says busy as a hold, then the document\'s error, and keeps it once closed', async () => {
    const { client, release } = gatedClient(fixture('chart-busy-error'));
    const { holder, view } = mount(client, { nowS: T0 + 5 });
    const root = view.container;
    release();
    await act(async () => { await holder.run!.start(); });
    expect(holder.run!.phase).toBe('busy');
    expect($(root, '[data-working-indicator]')?.getAttribute('data-working-indicator')).toBe('on-hold');
    expect($(root, '[data-hold-code="busy"]')).not.toBeNull();

    await act(async () => { await holder.run!.retry(); });
    expect($(root, '[data-working-indicator]')).toBeNull();
    expect($(root, '[data-document-status]')?.textContent).toContain('could not read this document yet');
    await act(async () => { await holder.run!.leave(); });
    expect(holder.run!.phase).toBe('closed');
    expect($(root, '[data-document-status]')?.textContent).toContain('could not read this document yet');
    view.unmount();
  });

  it('takes a fixed time: no news once a read has said nothing for long', async () => {
    const { client, release } = gatedClient(fixture('chart-row-date'));
    const { holder, view, rerender } = mount(client, { nowS: T0 + 65 });
    let started!: Promise<void>;
    act(() => { started = holder.run!.start(); });
    await flush();
    expect($(view.container, '[data-working-counter]')?.textContent).toBe('1:05');
    rerender(T0 + 11 * 60);
    expect($(view.container, '[data-working-indicator]')?.getAttribute('data-working-indicator')).toBe('no-news');
    release();
    await act(async () => { await started; });
    view.unmount();
  });
});

describe('ReaderThread on a run of two rows', () => {
  /** A run as `useReaderRun` gives it once row 1 is answered (its conversation, its journal), with spied actions. */
  function runOf (): ReaderRun {
    const conversation = readerSession.toDocumentConversation(twoRowView(), ABOUT, { at: T0 });
    const actions = { confirm: vi.fn(async () => ({ ok: true as const })), correct: vi.fn(), dismiss: vi.fn(), answer: vi.fn(async () => ({ ok: true as const })) };
    return {
      phase: 'done',
      step: 'answer',
      sessionId: 's',
      documentId: ABOUT,
      status: 'awaiting-answers',
      log: [{ at: T0, phase: 'done', step: 'answer', status: 'awaiting-answers', holdCode: null, errorCode: null, reason: null, progress: null, values: 5, questions: 2, notices: [] }],
      journal: [{ at: T0, kind: 'question', questionId: 'q-row-1', answer: { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'day' } }],
      conversation,
      actions
    } as unknown as ReaderRun;
  }

  it('pre-fills row 2 the day after row 1 ends, and answers only on her Save', async () => {
    const run = runOf();
    function Host () {
      const stepChoices = useStepChoices(null);
      return <ReaderThread run={run} contactName='Reader' title='Chart' source={SOURCE} stepChoices={stepChoices} />;
    }
    const view = render(<Host />);
    const root = view.container;
    expect($(root, '[data-conversation-step="question"]')).not.toBeNull();
    const input = $(root, '[data-conversation-step] input[type="date"]') as HTMLInputElement;
    expect(input.value).toBe('2026-01-08');
    await flush();
    expect(run.actions!.answer).not.toHaveBeenCalled();

    await act(async () => { button(root, 'Save')!.click(); await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(run.actions!.answer).toHaveBeenCalledTimes(1);
    expect((run.actions!.answer as any).mock.calls[0].slice(0, 2)).toEqual(['q-row-2', { action: 'confirm', time: noon('2026-01-08'), timePrecision: 'day' }]);
    view.unmount();
  });

  it('shows a question it cannot answer while a step of the run is under way', () => {
    const run = { ...runOf(), phase: 'working' } as ReaderRun;
    function Host () {
      const stepChoices = useStepChoices(null);
      return <ReaderThread run={run} contactName='Reader' title='Chart' source={SOURCE} stepChoices={stepChoices} />;
    }
    const view = render(<Host />);
    expect($(view.container, '[data-conversation-step="question"]')).not.toBeNull();
    expect(button(view.container, 'Save')?.disabled).toBe(true);
    view.unmount();
  });
});
