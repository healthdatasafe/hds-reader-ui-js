import { describe, it, expect } from 'vitest';
import { cmcConversation, readerSession } from 'hds-lib';
import { ConversationAnswerBubble, answerRuns, answerText, suggestedRowDay } from 'hds-forms-js/conversation';
import { noticeAlertsOf, statusAlertOf, threadAnswersOf, withSessionAnswers } from '../../src/session/thread';
import type { RunJournalEntry, RunLogEntry } from '../../src/session/useReaderRun';
import { render } from '../render';
import { ABOUT, noon, twoRowView } from './helpers';

/** A log entry, the rest as a run's start leaves it. */
const entry = (at: number, o: Partial<RunLogEntry>): RunLogEntry => ({ at, phase: 'working', step: null, status: null, holdCode: null, errorCode: null, reason: null, progress: null, values: 0, questions: 0, notices: [], ...o });
const valueOf = (state: string, status = 'check'): any => ({ state, item: { content: { status } } });

describe('statusAlertOf', () => {
  const open = entry(1, { step: 'open' });
  it.each<[string, RunLogEntry[], Record<string, unknown>]>([
    ['opening', [open], { status: 'received' }],
    ['sending', [open, entry(2, { phase: 'done', step: 'open', status: 'opened' as any }), entry(3, { step: 'submit' })], { status: 'received' }],
    ['reading, with its progress', [open, entry(4, { step: 'read', status: 'reading' as any, progress: { step: 'rows-read', done: 3, total: 12 } })], { status: 'reading', progress: { step: 'rows-read', done: 3, total: 12 } }],
    ['an answer read', [open, entry(4, { step: 'answer', status: 'reading' as any })], { status: 'reading' }],
    ['busy', [open, entry(4, { phase: 'busy', step: 'read', reason: 'busy' })], { status: 'on-hold', holdCode: 'busy' }],
    ['on hold', [open, entry(4, { phase: 'on-hold', step: 'read', status: 'on-hold' as any, holdCode: 'daily-limit' })], { status: 'on-hold', holdCode: 'daily-limit' }],
    ['the document failed', [open, entry(4, { phase: 'error', step: 'read', status: 'error' as any, errorCode: 'reading-failed' })], { status: 'error', errorCode: 'reading-failed' }],
    ['a refusal of the transport', [open, entry(4, { phase: 'error', step: 'read', reason: 'TypeError' })], { status: 'error', errorCode: 'unknown' }],
    ['awaiting answers', [open, entry(4, { phase: 'done', step: 'read', status: 'awaiting-answers' })], { status: 'awaiting-answers' }],
    ['closed', [open, entry(4, { phase: 'done', step: 'read', status: 'awaiting-answers' }), entry(9, { phase: 'closed', status: 'closed' as any })], { status: 'awaiting-answers' }]
  ])('%s', (_name, log, expected) => {
    const alert = statusAlertOf({ log }, ABOUT)!;
    expect(alert).toMatchObject({ kind: 'task-status', direction: 'received', from: null, hds: { kind: 'task-status', about: ABOUT, attempt: 1, ...expected } });
    if (!('holdCode' in expected)) expect(alert.hds.holdCode).toBeUndefined();
    if (!('progress' in expected)) expect(alert.hds.progress).toBeUndefined();
    expect(cmcConversation.checkConversationAlertHds(alert.hds)).toEqual([]);
  });

  it('a read document waits for her while a value is undecided, then is done', () => {
    const log = [entry(1, { step: 'open' }), entry(5, { phase: 'done', step: 'answer', status: 'read' })];
    expect(statusAlertOf({ log, conversation: { proposedValues: [valueOf('confirmed'), valueOf('open')] } as any }, ABOUT)?.hds.status).toBe('awaiting-answers');
    // a line kept aside is never hers to decide
    expect(statusAlertOf({ log, conversation: { proposedValues: [valueOf('confirmed'), valueOf('open', 'unmapped')] } as any }, ABOUT)?.hds.status).toBe('done');
  });

  it('a "?" box (D110 `ask`) with a reading waits for her; one with none does not, nor a status not known', () => {
    const log = [entry(1, { step: 'open' }), entry(5, { phase: 'done', step: 'answer', status: 'read' })];
    const ask = (state: string, proposal: boolean): any => ({ state, item: { content: { status: 'ask', reason: 'marked-unsure', ...(proposal ? { proposal: { itemKey: 'body-vulva-mucus-inspect' } } : {}) } } });
    const statusOf = (proposedValues: any[]) => statusAlertOf({ log, conversation: { proposedValues } as any }, ABOUT)?.hds.status;
    expect(statusOf([valueOf('confirmed'), ask('open', true)])).toBe('awaiting-answers');
    expect(statusOf([valueOf('confirmed'), ask('skipped', true)])).toBe('done');
    expect(statusOf([valueOf('confirmed'), ask('open', false)])).toBe('done');
    expect(statusOf([valueOf('confirmed'), valueOf('open', 'from-the-future')])).toBe('done');
  });

  it('is timed at the start of its streak, and leaves out a progress the schema refuses', () => {
    const log = [
      entry(1, { step: 'open' }), entry(2, { phase: 'done', step: 'open', status: 'opened' as any }), entry(3, { step: 'submit' }),
      entry(4, { step: 'read', status: 'reading' as any }), entry(6, { step: 'read', status: 'reading' as any, progress: { step: 'rows-read', done: 12, total: 12 } })
    ];
    const reading = statusAlertOf({ log }, ABOUT)!;
    expect(reading.time).toBe(4);
    expect(reading.hds.progress).toBeUndefined();
    expect(statusAlertOf({ log: log.slice(0, 3) }, ABOUT)?.time).toBe(1);
    expect(statusAlertOf({ log: [] }, ABOUT)).toBeNull();
  });

  it('gives each notice as an alert, timed when it first came', () => {
    const log = [entry(1, { step: 'open' }), entry(3, { phase: 'done', status: 'awaiting-answers', notices: ['grid-tilted'] }), entry(7, { phase: 'done', status: 'read', notices: ['grid-tilted', 'partly-read'] })];
    const notices = noticeAlertsOf({ log }, ABOUT);
    expect(notices.map((n) => [n.hds.code, n.time])).toEqual([['grid-tilted', 3], ['partly-read', 7]]);
    for (const n of notices) expect(cmcConversation.checkConversationAlertHds(n.hds)).toEqual([]);
  });
});

const rowDayAnswer: RunJournalEntry = { at: 100, kind: 'question', questionId: 'q-row-1', answer: { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'day' } };

describe('threadAnswersOf', () => {
  it('folds three confirmations into one bubble', () => {
    const journal: RunJournalEntry[] = ['a', 'b', 'c'].map((id, i) => ({ at: 10 + i, kind: 'values', action: 'confirm', candidateIds: [id] }));
    const runs = answerRuns(threadAnswersOf(journal, ABOUT));
    expect(runs).toHaveLength(1);
    expect(runs[0][0].content.written).toEqual([{ candidateId: 'a', eventId: 'local:a' }]);
    const view = render(<ConversationAnswerBubble answer={runs[0][0]} run={runs[0]} />);
    expect(view.container.textContent).toContain('You confirmed 3 values');
    view.unmount();
  });

  it('reads a row day as the day, and says a skip and a correction', () => {
    const conv = readerSession.toDocumentConversation(twoRowView(), ABOUT, { at: 50 });
    const [day, skip, correct, several] = threadAnswersOf([
      rowDayAnswer,
      { at: 101, kind: 'values', action: 'skip', candidateIds: ['g-1-2'] },
      { at: 102, kind: 'values', action: 'correct', candidateIds: ['g-1-3'] },
      { at: 103, kind: 'values', action: 'confirm', candidateIds: ['g-1-1', 'g-1-2'] }
    ], ABOUT);
    expect(day.content).toEqual({ action: 'confirm', inReplyTo: 'q-row-1', time: noon('2026-01-05'), timePrecision: 'day' });
    expect(answerText(day, conv, 'en')).toMatch(/^You gave the day: .*5/);
    expect(answerText(skip, conv, 'en')).toBe('You set it aside');
    expect(answerText(correct, conv, 'en')).toBe('You corrected a value');
    expect(answerText(several, conv, 'en')).toBe('You confirmed 2 values');
    expect([day, skip, correct].map((a) => [a.direction, a.kind, a.created])).toEqual([['sent', 'answer', 100], ['sent', 'answer', 101], ['sent', 'answer', 102]]);
  });
});

describe('withSessionAnswers', () => {
  it('gives a row its day, so the next row is pre-filled the day after its last read box', () => {
    const conv = readerSession.toDocumentConversation(twoRowView(), ABOUT, { at: 50 });
    const q2 = conv.questions.find((q) => q.item.id === 'q-row-2')!;
    expect(cmcConversation.gridRows(conv)[0].day).toBeNull();
    expect(suggestedRowDay(conv, q2, '2026-12-01')).toBeNull();

    const thread = withSessionAnswers(conv, [rowDayAnswer]);
    expect(cmcConversation.gridRows(thread)[0].day).toBe('2026-01-05');
    expect(thread.questions[0].answer?.created).toBe(conv.questions[0].item.modified);
    expect(suggestedRowDay(thread, thread.questions[1], '2026-12-01')).toBe('2026-01-08');
    // with no answer in the journal (a run resumed), the row's dated values give its day
    expect(cmcConversation.gridRows(withSessionAnswers(conv, []))[0].day).toBe('2026-01-05');
    // the run's conversation stays as it was
    expect(conv.answers).toEqual([]);
    expect(conv.questions[0].answer).toBeNull();
    expect(withSessionAnswers(readerSession.toDocumentConversation({ ...twoRowView(), questions: [] } as any, ABOUT), [rowDayAnswer]).answers).toEqual([]);
  });
});
