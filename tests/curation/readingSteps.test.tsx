import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { readerSession, settings } from 'hds-lib';
import type { ConversationAlert } from 'hds-lib';
import { ReadingSteps } from '../../src/curation/ReadingSteps';
import { stepsFromConversationAlerts, stepsFromSessionRun, type ReadingStep } from '../../src/curation/stepsOf';
import { useReaderRun, type ReaderRun, type ReaderRunOptions, type RunLogEntry } from '../../src/session/useReaderRun';
import type { ReaderClient } from '../../src/session/client';
import type { Recording } from '../../src/session/recording';
import { replayFetch } from '../../src/session/replay';
import { render } from '../render';
import { DOC, ENDPOINT, fixture, noon } from '../session/helpers';

/** A hand-built alert list, as `cmcConversation.listConversationAlerts` gives it (invented ids). */
const alert = (kind: string, time: number, hds: Record<string, unknown>, about = 'doc-1'): ConversationAlert => ({ alertEventId: `a${time}`, kind: kind as any, hds: { kind, about, ...hds }, time, direction: 'received', from: { username: 'reader', host: 'example' } });
const shape = (steps: ReadingStep[]) => steps.map((s) => [s.kind, s.at, s.count ?? s.code ?? null, s.state]);

beforeEach(() => { settings.setPreferredLocales(['en']); });

describe('stepsFromConversationAlerts', () => {
  it('lists sent, started, the questions, notices and values counted, then done; another document left out', () => {
    const alerts = [
      alert('task-status', 110, { status: 'received', attempt: 1 }),
      alert('task-status', 115, { status: 'reading', attempt: 1 }, 'doc-2'),
      alert('task-status', 112, { status: 'reading', attempt: 1 }),
      alert('proposed-values', 130, { count: 3 }),
      alert('question', 135, { eventId: 'q1' }),
      alert('question', 138, { eventId: 'q2' }),
      alert('notice', 139, { code: 'lines-may-be-missing' }),
      alert('proposed-values', 140, { count: 2 }),
      alert('task-status', 141, { status: 'awaiting-answers', attempt: 1 })
    ];
    expect(shape(stepsFromConversationAlerts(alerts, 100, { about: 'doc-1' }))).toEqual([
      ['sent', 100, null, 'done'],
      ['started', 110, null, 'done'],
      ['questions', 138, 2, 'done'],
      ['notice', 139, 'lines-may-be-missing', 'done'],
      ['values', 140, 5, 'done'],
      ['done', 141, null, 'done']
    ]);
  });
  it('end on the step under way while the reader works: waiting before it starts or while it holds, working while it reads', () => {
    expect(shape(stepsFromConversationAlerts([], 100))).toEqual([['sent', 100, null, 'done'], ['waiting', 100, null, 'current']]);
    expect(shape(stepsFromConversationAlerts(null, 100))).toEqual([['sent', 100, null, 'done'], ['waiting', 100, null, 'current']]);
    expect(shape(stepsFromConversationAlerts([alert('task-status', 110, { status: 'received', attempt: 1 })], 100))).toEqual([['sent', 100, null, 'done'], ['started', 110, null, 'done'], ['working', 110, null, 'current']]);
    const held = [alert('task-status', 110, { status: 'received', attempt: 1 }), alert('task-status', 120, { status: 'on-hold', attempt: 1, holdCode: 'daily-limit' })];
    expect(shape(stepsFromConversationAlerts(held, 100))).toEqual([['sent', 100, null, 'done'], ['started', 110, null, 'done'], ['on-hold', 120, 'daily-limit', 'done'], ['waiting', 120, null, 'current']]);
  });
  it('carry the latest reading progress on the step under way, only while it reads', () => {
    const reading = (progress?: Record<string, unknown>) => alert('task-status', 120, { status: 'reading', attempt: 1, ...(progress != null ? { progress } : {}) });
    const current = (alerts: ConversationAlert[]) => { const s = stepsFromConversationAlerts(alerts, 100); return s[s.length - 1]; };
    const received = alert('task-status', 110, { status: 'received', attempt: 1 });
    expect(current([received, reading({ step: 'rows-read', done: 3, total: 12 })])).toEqual({ kind: 'working', at: 110, progress: { step: 'rows-read', done: 3, total: 12 }, state: 'current' });
    expect(current([received, reading()]).progress).toBeUndefined();
    // a later status without progress (on hold) drops it
    const held = [received, reading({ step: 'rows-read', done: 3, total: 12 }), alert('task-status', 130, { status: 'on-hold', attempt: 1, holdCode: 'busy' })];
    expect(current(held)).toEqual({ kind: 'waiting', at: 130, state: 'current' });
  });
  it('end on failed, with the error code', () => {
    const failed = [alert('task-status', 110, { status: 'received', attempt: 1 }), alert('task-status', 150, { status: 'error', attempt: 1, errorCode: 'reading-failed' })];
    expect(shape(stepsFromConversationAlerts(failed, 100))).toEqual([['sent', 100, null, 'done'], ['started', 110, null, 'done'], ['failed', 150, 'reading-failed', 'failed']]);
  });
  it('keep one done line, the latest, when the reader reads again', () => {
    const again = [alert('task-status', 110, { status: 'received', attempt: 1 }), alert('task-status', 120, { status: 'awaiting-answers', attempt: 1 }), alert('task-status', 130, { status: 'reading', attempt: 2 }), alert('task-status', 140, { status: 'done', attempt: 2 })];
    expect(stepsFromConversationAlerts(again, 100).filter((s) => s.kind === 'done').map((s) => s.at)).toEqual([140]);
  });
});

function spiedClient (recording: Recording): ReaderClient {
  const replay = replayFetch(recording, { base: ENDPOINT });
  return { session: readerSession.sessionClient({ baseUrl: ENDPOINT, key: 'k', fetch: replay as typeof fetch, pollMs: 0 }), mode: 'replay', recording, engineVersion: async () => recording.engineVersion };
}

function mount (opts: ReaderRunOptions) {
  const holder: { run: ReaderRun | null } = { run: null };
  function Probe () {
    holder.run = useReaderRun(opts);
    return null;
  }
  const view = render(<Probe />);
  return { holder, view };
}

/** A clock moved one second at each reading. */
const ticking = (from = 1000) => { let t = from; return () => t++; };

describe('stepsFromSessionRun', () => {
  it('none while idle; then sent, started, the values (not-read boxes left out), the question and done (fixtures/session/chart-row-date)', async () => {
    const { holder, view } = mount({ client: spiedClient(fixture('chart-row-date')), document: DOC, now: ticking() });
    expect(stepsFromSessionRun(holder.run)).toEqual([]);
    expect(stepsFromSessionRun(null)).toEqual([]);
    await act(async () => { await holder.run!.start(); });
    const steps = stepsFromSessionRun(holder.run);
    expect(steps.map((s) => [s.kind, s.count ?? null, s.state])).toEqual([['sent', null, 'done'], ['started', null, 'done'], ['values', 3, 'done'], ['questions', 1, 'done'], ['done', null, 'done']]);
    expect(steps.map((s) => s.at)).toEqual([...steps.map((s) => s.at)].sort((a, b) => a - b));
    expect(steps[0].at).toBe(holder.run!.log[0].at);

    // the answer: read again, one done line, still 3 values (g-1-1..3; n-1-4 not read) and 1 question
    await act(async () => { await holder.run!.actions!.answer('q-row-1', { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'day' }, 1); });
    const after = stepsFromSessionRun(holder.run);
    expect(after.map((s) => s.kind)).toEqual(['sent', 'started', 'values', 'questions', 'done']);
    expect(after[after.length - 1].at).toBe(holder.run!.log[holder.run!.log.length - 1].at);
    view.unmount();
  });
  it('carry the run\'s progress on the step under way while it reads, none once it holds', () => {
    const entry = (at: number, phase: RunLogEntry['phase'], progress: RunLogEntry['progress'] = null): RunLogEntry => ({ at, phase, step: 'read', status: phase === 'working' ? 'reading' : 'on-hold', holdCode: null, errorCode: null, reason: null, progress, values: 0, questions: 0, notices: [] });
    const p = { step: 'rows-read', done: 3, total: 12 };
    const reading = stepsFromSessionRun({ log: [entry(100, 'working'), entry(110, 'working', p)] });
    expect(reading[reading.length - 1]).toEqual({ kind: 'working', at: 100, progress: p, state: 'current' });
    const held = stepsFromSessionRun({ log: [entry(100, 'working', p), entry(120, 'on-hold')] });
    expect(held[held.length - 1].progress).toBeUndefined();
  });
  it('show busy as a hold under way, then failed with the document\'s error on retry (fixtures/session/chart-busy-error)', async () => {
    const { holder, view } = mount({ client: spiedClient(fixture('chart-busy-error')), document: DOC, now: ticking() });
    await act(async () => { await holder.run!.start(); });
    expect(stepsFromSessionRun(holder.run).map((s) => [s.kind, s.code ?? null, s.state])).toEqual([['sent', null, 'done'], ['started', null, 'done'], ['on-hold', 'busy', 'done'], ['waiting', null, 'current']]);
    await act(async () => { await holder.run!.retry(); });
    expect(stepsFromSessionRun(holder.run).map((s) => [s.kind, s.code ?? null, s.state])).toEqual([['sent', null, 'done'], ['started', null, 'done'], ['on-hold', 'busy', 'done'], ['failed', 'reading-failed', 'failed']]);
    view.unmount();
  });
});

describe('ReadingSteps', () => {
  afterEach(() => { vi.useRealTimers(); });
  const steps: ReadingStep[] = [
    { kind: 'sent', at: 100, state: 'done' },
    { kind: 'started', at: 112, state: 'done' },
    { kind: 'values', at: 130, count: 1, state: 'done' },
    { kind: 'questions', at: 135, count: 2, state: 'done' },
    { kind: 'notice', at: 139, code: 'lines-may-be-missing', state: 'done' },
    { kind: 'working', at: 139, state: 'current' }
  ];
  it('draw each step with its time since sending, and a spinner and a clock on the step under way', () => {
    const view = render(<ReadingSteps steps={steps} readerName='The reader' now={175} />);
    const list = view.container.querySelector('ol')!;
    expect(list.getAttribute('aria-live')).toBe('polite');
    expect(list.getAttribute('aria-label')).toBe('Reading steps');
    const lines = [...list.querySelectorAll('li')].map((li) => li.textContent);
    expect(lines.slice(0, 4)).toEqual(['✓0:00Photo sent to the reader', '✓0:12Reading started', '✓0:301 value proposed', '✓0:352 questions asked']);
    expect(lines[4]).toMatch(/^✓0:39\S/);
    expect(lines[4]).not.toContain('undefined');
    expect(lines[5]).toBe('1:15Reading…');
    const current = list.querySelector('[data-state="current"]')!;
    expect(current.querySelector('svg')).not.toBeNull();
    // the clock is not read out: hidden from assistive technology, the steps' own times are not
    expect(current.querySelector('[data-clock]')?.getAttribute('aria-hidden')).toBe('true');
    expect(list.querySelector('[data-step="sent"] .tabular-nums')?.getAttribute('aria-hidden')).toBeNull();
    view.unmount();
  });
  it('move the clock every second on its own while a step is under way', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(110_000));
    const view = render(<ReadingSteps steps={[{ kind: 'sent', at: 100, state: 'done' }, { kind: 'waiting', at: 100, state: 'current' }]} readerName='The reader' />);
    const clock = () => view.container.querySelector('[data-clock]')?.textContent;
    expect(clock()).toBe('0:10');
    act(() => { vi.advanceTimersByTime(3000); });
    expect(clock()).toBe('0:13');
    view.unmount();
  });
  it('say why the reader holds the copy while it still waits (the latest hold only; an unknown code, the generic text)', () => {
    const waiting = (holds: ReadingStep[]): ReadingStep[] => [{ kind: 'sent', at: 100, state: 'done' }, ...holds, { kind: 'waiting', at: 130, state: 'current' }];
    const lineOf = (steps: ReadingStep[]) => {
      const view = render(<ReadingSteps steps={steps} readerName='The reader' now={140} />);
      const lines = [...view.container.querySelectorAll('[data-step="on-hold"]')].map((li) => li.textContent);
      view.unmount();
      return lines;
    };
    const [daily] = lineOf(waiting([{ kind: 'on-hold', at: 120, code: 'daily-limit', state: 'done' }]));
    expect(daily).toMatch(/^✓0:20Today’s reading limit is reached/);
    const generic = lineOf(waiting([{ kind: 'on-hold', at: 120, state: 'done' }]))[0];
    expect(lineOf(waiting([{ kind: 'on-hold', at: 120, code: 'no-such-code', state: 'done' }]))).toEqual([generic]);
    expect(generic).not.toContain('limit');
    // two holds: only the latest says why
    const two = lineOf(waiting([{ kind: 'on-hold', at: 110, code: 'busy', state: 'done' }, { kind: 'on-hold', at: 120, code: 'daily-limit', state: 'done' }]));
    expect(two[0]).not.toContain('busy');
    expect(two[1]).toContain('reading limit');
    // the reader moved on: the hold is history, the generic text
    const moved = lineOf([{ kind: 'sent', at: 100, state: 'done' }, { kind: 'on-hold', at: 110, code: 'daily-limit', state: 'done' }, { kind: 'started', at: 120, state: 'done' }, { kind: 'working', at: 120, state: 'current' }]);
    expect(moved).toEqual([generic.replace('0:20', '0:10')]);
    act(() => { settings.setPreferredLocales(['fr']); });
    expect(lineOf(waiting([{ kind: 'on-hold', at: 120, code: 'busy', state: 'done' }]))[0]).toContain('Le service de lecture est occupé');
  });
  it('say how far the read is on the step under way; an unknown step or no counts, as before', () => {
    const working = (progress?: ReadingStep['progress']) => {
      const view = render(<ReadingSteps steps={[{ kind: 'sent', at: 100, state: 'done' }, { kind: 'working', at: 100, ...(progress != null ? { progress } : {}), state: 'current' }]} readerName='The reader' now={110} />);
      const line = view.container.querySelector('[data-step="working"]')?.textContent;
      view.unmount();
      return line;
    };
    expect(working({ step: 'rows-read', done: 3, total: 12 })).toBe('0:10Reading… · 3 of 12 rows read');
    expect(working({ step: 'x-new-step', done: 3, total: 12 })).toBe('0:10Reading…');
    expect(working({ step: 'rows-read' })).toBe('0:10Reading…');
    expect(working()).toBe('0:10Reading…');
  });
  it('mark a failure, show no clock once done, nothing without steps, and speak French and Brazilian Portuguese', () => {
    const failed = render(<ReadingSteps steps={[{ kind: 'sent', at: 100, state: 'done' }, { kind: 'failed', at: 160, code: 'reading-failed', state: 'failed' }]} readerName='The reader' />);
    expect(failed.container.querySelector('[data-state="failed"]')?.textContent).toMatch(/^✕1:00\S/);
    expect(failed.container.querySelector('[data-clock]')).toBeNull();
    failed.unmount();
    const none = render(<ReadingSteps steps={[]} readerName='The reader' />);
    expect(none.container.innerHTML).toBe('');
    none.unmount();
    act(() => { settings.setPreferredLocales(['fr']); });
    const fr = render(<ReadingSteps steps={[{ kind: 'sent', at: 100, state: 'done' }, { kind: 'values', at: 101, count: 4, state: 'done' }, { kind: 'done', at: 102, state: 'done' }]} readerName='Le lecteur' />);
    expect(fr.container.textContent).toBe('✓0:00Photo envoyée au lecteur✓0:014 valeurs proposées✓0:02Lecture terminée : prête à contrôler');
    fr.unmount();
    act(() => { settings.setPreferredLocales(['pt-BR']); });
    const pt = render(<ReadingSteps steps={[{ kind: 'sent', at: 100, state: 'done' }, { kind: 'questions', at: 101, count: 1, state: 'done' }]} readerName='O leitor' />);
    expect(pt.container.textContent).toBe('✓0:00Foto enviada ao leitor✓0:011 pergunta feita');
    pt.unmount();
  });
});
