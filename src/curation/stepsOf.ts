import { cmcConversation } from 'hds-lib';
import type { ConversationAlert } from 'hds-lib';
import type { ReadingProgress, RunLogEntry, RunPhase } from '../session/useReaderRun';

export type { ReadingProgress };

/**
 * The Reader's steps on one document, neutral (no transport): what `ReadingSteps` draws. `at` is in seconds since the
 * epoch. `count` with `values` and `questions`; `code` with `notice` (the notice's code), `on-hold` (the hold code) and
 * `failed` (the error code). `waiting` and `working` are the step under way, the last one and `current` while the reader
 * is not done: `waiting` before it starts or while it holds the document, `working` while it reads. `progress` with
 * `working`: how far the read is (data-model 4.69.0 `task-status.progress`, as hds-lib `progressOf` reads it).
 */
export type ReadingStepKind = 'sent' | 'started' | 'notice' | 'values' | 'questions' | 'on-hold' | 'done' | 'failed' | 'waiting' | 'working';
export type ReadingStepState = 'done' | 'current' | 'failed';

export interface ReadingStep {
  kind: ReadingStepKind;
  at: number;
  count?: number;
  code?: string;
  progress?: ReadingProgress;
  state: ReadingStepState;
}

const RANK: Record<ReadingStepKind, number> = { sent: 0, started: 1, notice: 2, values: 3, questions: 4, 'on-hold': 5, done: 6, failed: 6, waiting: 7, working: 7 };

/** In time order; steps of one moment in the order the reader takes them. */
const ordered = (steps: ReadingStep[]): ReadingStep[] => [...steps].sort((a, b) => a.at - b.at || RANK[a.kind] - RANK[b.kind]);

/** The step under way, added after the others unless the reader is done. */
function withCurrent (steps: ReadingStep[], finished: boolean, waiting: boolean, progress: ReadingProgress | null = null): ReadingStep[] {
  const sorted = ordered(steps);
  if (finished) return sorted;
  const last = sorted[sorted.length - 1];
  return [...sorted, { kind: waiting ? 'waiting' : 'working', at: last?.at ?? 0, ...(!waiting && progress != null ? { progress } : {}), state: 'current' }];
}

/** One "done" line, the latest: a read after an answer ends again. */
function pushDone (steps: ReadingStep[], at: number): void {
  const i = steps.findIndex((s) => s.kind === 'done');
  if (i >= 0) steps.splice(i, 1);
  steps.push({ kind: 'done', at, state: 'done' });
}

/** A `task-status` that ends the reader's work: its values wait for the check, or it failed. */
const ENDS = new Set(['awaiting-answers', 'done', 'error']);

/**
 * The steps of one document from its conversation alerts (hds-lib `cmcConversation.listConversationAlerts`), for a CMC
 * host: sent (`sentAt`, seconds), started (the first `received` or `reading`), the values and questions proposed (one
 * step each, counted, at the latest), each notice, each hold, then done or failed. The reader is done when its latest
 * `task-status` is `awaiting-answers`, `done` or `error`; while it reads, the step under way carries the latest
 * `task-status`'s `progress`. `about` keeps the alerts of one document only.
 */
export function stepsFromConversationAlerts (alerts: readonly ConversationAlert[] | null | undefined, sentAt: number, opts: { about?: string } = {}): ReadingStep[] {
  const mine = (alerts ?? []).filter((a) => opts.about == null || a.hds?.about === opts.about).sort((x, y) => x.time - y.time);
  const steps: ReadingStep[] = [{ kind: 'sent', at: sentAt, state: 'done' }];
  let values = 0;
  let valuesAt = 0;
  let questions = 0;
  let questionsAt = 0;
  let latest: string | null = null;
  let progress: ReadingProgress | null = null;
  for (const a of mine) {
    const h = a.hds ?? {};
    if (a.kind === 'task-status') {
      const status = String(h.status);
      latest = status;
      progress = cmcConversation.progressOf(a);
      if ((status === 'received' || status === 'reading') && !steps.some((s) => s.kind === 'started')) steps.push({ kind: 'started', at: a.time, state: 'done' });
      else if (status === 'awaiting-answers' || status === 'done') pushDone(steps, a.time);
      else if (status === 'error') steps.push({ kind: 'failed', at: a.time, ...(h.errorCode != null ? { code: String(h.errorCode) } : {}), state: 'failed' });
      else if (status === 'on-hold') steps.push({ kind: 'on-hold', at: a.time, ...(h.holdCode != null ? { code: String(h.holdCode) } : {}), state: 'done' });
    } else if (a.kind === 'proposed-values') {
      values += Number(h.count) || 0;
      valuesAt = a.time;
    } else if (a.kind === 'question') {
      questions += 1;
      questionsAt = a.time;
    } else if (a.kind === 'notice') {
      steps.push({ kind: 'notice', at: a.time, code: String(h.code), state: 'done' });
    }
  }
  if (values > 0) steps.push({ kind: 'values', at: valuesAt, count: values, state: 'done' });
  if (questions > 0) steps.push({ kind: 'questions', at: questionsAt, count: questions, state: 'done' });
  const started = steps.some((s) => s.kind === 'started');
  return withCurrent(steps, latest != null && ENDS.has(latest), !started || latest === 'on-hold', progress);
}

/** The session statuses of a read document, its values waiting for the check. */
const READ = new Set(['awaiting-answers', 'read', 'identity-pending', 'not-mine']);
const ENDED: ReadonlySet<RunPhase> = new Set(['error', 'closed']);

/** The first entry from which `pick` holds its last value. */
function since<T> (log: readonly RunLogEntry[], pick: (e: RunLogEntry) => T, same: (a: T, b: T) => boolean = (a, b) => a === b): number {
  const last = pick(log[log.length - 1]);
  let at = log[log.length - 1].at;
  for (let i = log.length - 1; i >= 0 && same(pick(log[i]), last); i--) at = log[i].at;
  return at;
}

/**
 * The steps of a `useReaderRun` run (its `log`): sent (the run's start), started (the read step), the values (the boxes
 * written `not-read` and, 0.28.0, those `not-visible` left out) and questions of the latest draft, each notice, each hold (`busy` included), then done
 * (a read status: `awaiting-answers`, `read`, `identity-pending`, `not-mine`) or failed (the document's `errorCode`, else
 * the refusal's reason). Done when the run's last change ends it; none while idle. While it reads, the step under way
 * carries the run's latest `progress` (0.7.0).
 */
export function stepsFromSessionRun (run: { log: readonly RunLogEntry[] } | null | undefined): ReadingStep[] {
  const log = run?.log ?? [];
  if (log.length === 0) return [];
  const steps: ReadingStep[] = [{ kind: 'sent', at: log[0].at, state: 'done' }];
  let previous: RunLogEntry | null = null;
  for (const e of log) {
    const moved = previous == null || previous.phase !== e.phase || previous.status !== e.status || previous.step !== e.step;
    if (moved) {
      if (e.step === 'read' && e.phase === 'working' && !steps.some((s) => s.kind === 'started')) steps.push({ kind: 'started', at: e.at, state: 'done' });
      const code = e.holdCode ?? e.reason;
      if (e.phase === 'busy' || e.phase === 'on-hold') steps.push({ kind: 'on-hold', at: e.at, ...(code != null ? { code } : {}), state: 'done' });
      else if (e.phase === 'error') steps.push({ kind: 'failed', at: e.at, ...((e.errorCode ?? e.reason) != null ? { code: (e.errorCode ?? e.reason) as string } : {}), state: 'failed' });
      else if (e.phase === 'done' && e.status != null && READ.has(e.status)) pushDone(steps, e.at);
    }
    previous = e;
  }
  const last = log[log.length - 1];
  if (last.values > 0) steps.push({ kind: 'values', at: since(log, (e) => e.values), count: last.values, state: 'done' });
  if (last.questions > 0) steps.push({ kind: 'questions', at: since(log, (e) => e.questions), count: last.questions, state: 'done' });
  for (const code of last.notices) {
    const first = log.find((e) => e.notices.includes(code));
    steps.push({ kind: 'notice', at: first?.at ?? last.at, code, state: 'done' });
  }
  const finished = ENDED.has(last.phase) || (last.phase === 'done' && last.status != null && READ.has(last.status));
  const started = steps.some((s) => s.kind === 'started');
  return withCurrent(steps, finished, !started || last.phase === 'busy' || last.phase === 'on-hold', last.phase === 'working' ? last.progress ?? null : null);
}
