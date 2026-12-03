import { cmcConversation } from 'hds-lib';
import type { ConversationAlert, ConversationItem, DocumentConversation } from 'hds-lib';
import { datedRowDays } from '../curation/rowDates';
import { LOCAL_WRITTEN } from './decisions';
import type { RunJournalEntry, RunLogEntry } from './useReaderRun';

/** What the thread reads of a run: its log, and its conversation (decisions laid over it) to know if a value waits. */
export interface RunForThread {
  log: readonly RunLogEntry[];
  conversation?: (DocumentConversation & { notices?: string[] }) | null;
}

type TaskStatus = 'received' | 'reading' | 'on-hold' | 'awaiting-answers' | 'done' | 'error';
interface StatusOf { status: TaskStatus; holdCode?: string; errorCode?: string }

const CODE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const codeOf = (c: unknown): string | null => (typeof c === 'string' && CODE.test(c) ? c : null);
const sameStatus = (a: StatusOf | null, b: StatusOf | null): boolean =>
  a === b || (a != null && b != null && a.status === b.status && a.holdCode === b.holdCode && a.errorCode === b.errorCode);

/** A value she can still decide: open, of a status her app may offer to confirm. */
function hasUndecided (conv: DocumentConversation | null | undefined): boolean {
  return (conv?.proposedValues ?? []).some((pv) => pv.state === 'open' && cmcConversation.CONFIRMABLE_STATUSES.includes(pv.item.content.status));
}

/** The task status one log entry says, `before` the one of the entry before it. */
function statusOfEntry (e: RunLogEntry, before: StatusOf | null, undecided: boolean): StatusOf | null {
  switch (e.phase) {
    case 'working':
      if (e.step === 'open' || e.step === 'submit') return { status: 'received' };
      if (e.step === 'read' || e.step === 'answer') return { status: 'reading' };
      // a refresh reads the draft again: no new step of the reader
      return before ?? { status: 'received' };
    case 'busy':
      return { status: 'on-hold', holdCode: 'busy' };
    case 'on-hold': {
      const holdCode = codeOf(e.holdCode);
      return { status: 'on-hold', ...(holdCode != null ? { holdCode } : {}) };
    }
    case 'error':
      // the document's own error code; a refusal of the transport has none: the generic text
      return { status: 'error', errorCode: codeOf(e.errorCode) ?? 'unknown' };
    case 'done':
      if (e.status === 'awaiting-answers' || e.status === 'identity-pending') return { status: 'awaiting-answers' };
      if (e.status === 'read') return { status: undecided ? 'awaiting-answers' : 'done' };
      if (e.status === 'not-mine') return { status: 'done' };
      // opened, the document sent: the reader has it
      return { status: 'received' };
    default:
      // `closed` (and `idle`): the entry before it
      return before;
  }
}

/** Each log entry's task status, in order. */
function statusesOf (log: readonly RunLogEntry[], undecided: boolean): Array<StatusOf | null> {
  const out: Array<StatusOf | null> = [];
  let before: StatusOf | null = null;
  for (const e of log) {
    before = statusOfEntry(e, before, undecided);
    out.push(before);
  }
  return out;
}

/**
 * A run as the `task-status` alert a contact would have posted last (data-model CONVERSATION.md, R4), for hds-forms-js's
 * bubbles: the reader opening or receiving the document is `received`; reading it or an answer, `reading` (with its
 * `progress`); `busy` and a hold, `on-hold` (its `holdCode`); a failure, `error` (the document's `errorCode`, else
 * `unknown`); read, `awaiting-answers` while a value can still be decided, else `done`; a closed session keeps the state
 * before it. `time` is when that state began (the first log entry of its streak). Null before the run starts. Its `hds`
 * passes hds-lib `checkConversationAlertHds` for an `about` of the published id form.
 */
export function statusAlertOf (run: RunForThread, about: string): ConversationAlert | null {
  const log = run.log;
  if (log.length === 0) return null;
  const statuses = statusesOf(log, hasUndecided(run.conversation));
  const last = statuses[statuses.length - 1];
  if (last == null) return null;
  let start = statuses.length - 1;
  while (start > 0 && sameStatus(statuses[start - 1], last)) start--;
  const time = log[start].at;
  const lastEntry = log[log.length - 1];
  const hds: Record<string, unknown> = { kind: 'task-status', about, status: last.status, attempt: 1 };
  if (last.holdCode != null) hds.holdCode = last.holdCode;
  if (last.errorCode != null) hds.errorCode = last.errorCode;
  if (last.status === 'reading' && lastEntry.phase === 'working' && lastEntry.progress != null) {
    const withProgress = { ...hds, progress: { ...lastEntry.progress } };
    // a progress the published schema refuses (a count out of bounds) is left out, the status kept
    if (cmcConversation.checkConversationAlertHds(withProgress).length === 0) hds.progress = withProgress.progress;
  }
  return { alertEventId: `run-status-${about}-${time}`, kind: 'task-status', hds, time, direction: 'received', from: null };
}

/**
 * The run's notices (the conversation's, else the last log entry's) as `notice` alerts, each timed at the first log entry
 * that carries it. A code that is not of the published form is left out.
 */
export function noticeAlertsOf (run: RunForThread, about: string): ConversationAlert[] {
  const log = run.log;
  const codes = run.conversation?.notices ?? log[log.length - 1]?.notices ?? [];
  const out: ConversationAlert[] = [];
  for (const raw of codes) {
    const code = codeOf(raw);
    if (code == null || out.some((a) => a.hds.code === code)) continue;
    const first = log.find((e) => e.notices.includes(code)) ?? log[log.length - 1];
    const time = first?.at ?? 0;
    out.push({ alertEventId: `run-notice-${about}-${code}`, kind: 'notice', hds: { kind: 'notice', code, about }, time, direction: 'received', from: null });
  }
  return out;
}

/**
 * A run's journal as her answers in a conversation (`kind: answer`, `sent`), for hds-forms-js `answerRuns` and
 * `ConversationAnswerBubble`: a value confirmed or corrected carries `written` (`local:` ids, nothing is written), so
 * confirmations fold ("You confirmed 3 values"); a skip, a duplicate or a request names its values; a question's answer
 * replies to the question, with its option or day.
 */
export function threadAnswersOf (journal: readonly RunJournalEntry[], about: string = ''): ConversationItem[] {
  return journal.map((e, i): ConversationItem => {
    let content: Record<string, any>;
    if (e.kind === 'question') {
      const a = e.answer;
      content = {
        action: a.action,
        inReplyTo: e.questionId,
        ...(a.option != null ? { option: a.option } : {}),
        ...(typeof a.time === 'number' ? { time: a.time } : {}),
        ...(a.timePrecision != null ? { timePrecision: a.timePrecision } : {})
      };
    } else if (e.action === 'confirm' || e.action === 'correct') {
      content = { action: e.action, inReplyTo: e.candidateIds[0], candidateIds: [...e.candidateIds], written: e.candidateIds.map((candidateId) => ({ candidateId, eventId: LOCAL_WRITTEN + candidateId })) };
    } else {
      content = { action: e.action, candidateIds: [...e.candidateIds] };
    }
    return { id: `journal-${i}`, streamId: '', direction: 'sent', kind: 'answer', about, time: e.at, created: e.at, modified: e.at, content };
  });
}

const noonOf = (day: string): number => Date.parse(day + 'T12:00:00Z') / 1000;

/**
 * The conversation with her answers to its row days (`which-row-date` answered in the session): a `confirm` for each, its
 * day from the journal, else from the row's dated values (`datedRowDays`), created when the question was last changed so
 * it counts (R3), and set as the question's `answer`. A session's conversation carries no answers, and hds-lib's
 * `gridRows` reads a row's day from them alone: without these, a row 2 gets no pre-filled day. For the thread only;
 * a run's `conversation` stays as it is.
 */
export function withSessionAnswers<C extends DocumentConversation> (conv: C, journal: readonly RunJournalEntry[]): C {
  const latest = new Map<string, Extract<RunJournalEntry, { kind: 'question' }>>();
  for (const e of journal) if (e.kind === 'question' && e.answer.action === 'confirm') latest.set(e.questionId, e);
  let dated: Record<string, string> | null = null;
  const added: ConversationItem[] = [];
  const questions = conv.questions.map((q) => {
    if (q.code !== cmcConversation.QUESTION_CODES.WHICH_ROW_DATE || q.state !== 'answered' || q.answer != null) return q;
    const e = latest.get(q.item.id);
    let time = e != null && e.answer.timePrecision === 'day' && typeof e.answer.time === 'number' ? e.answer.time : null;
    if (time == null) {
      dated ??= datedRowDays(conv);
      const day = dated[q.item.id];
      if (day != null) time = noonOf(day);
    }
    if (time == null) return q;
    const created = q.item.modified;
    const answer: ConversationItem = {
      id: `session-answer-${q.item.id}`,
      streamId: '',
      direction: 'sent',
      kind: 'answer',
      about: conv.about,
      time: e?.at ?? created,
      created,
      modified: created,
      content: { action: 'confirm', inReplyTo: q.item.id, time, timePrecision: 'day' }
    };
    added.push(answer);
    return { ...q, answer };
  });
  return added.length === 0 ? conv : { ...conv, questions, answers: [...conv.answers, ...added] };
}
