/**
 * Where a document is with the Reader, for a list of charts: the phase decides the action offered on its line (README
 * "Reader phase"). Pure mapping, no text.
 *
 * - `not-read`: not sent to the reader;
 * - `launching`: being sent (the host's own flag, or a session opening and sending it);
 * - `being-read`: the reader has it and is not done (no status yet, `received`, `reading`, `on-hold`, or a status this
 *   version does not know, R8);
 * - `read`: its values wait for the check (`awaiting-answers`, `done`; a session's `read`, `identity-pending`, `not-mine`);
 * - `failed`: `error`, or a run refused;
 * - `checked`: the host's own flag (the check is over).
 */
export type ReaderPhase = 'not-read' | 'launching' | 'being-read' | 'read' | 'failed' | 'checked';

export interface ReaderPhaseInput {
  /**
   * The document's latest status: a CMC `task-status` (`received`, `reading`, `on-hold`, `awaiting-answers`, `done`,
   * `error`) or a session's (`opened`, `prepared`, `reading`, `on-hold`, `awaiting-answers`, `read`, `identity-pending`,
   * `not-mine`, `error`, `closed`). Null: none yet.
   */
  status?: string | null;
  /** The document was sent (a CMC check exists): with no status yet it is `being-read`. Default: a status is known. */
  sent?: boolean;
  /** The host is sending it. */
  launching?: boolean;
  /** The host's check is over (it wins over every status). */
  checked?: boolean;
  /** A `useReaderRun` run's phase and step, when the input is a run (`readerPhaseOf(run)`). */
  phase?: string | null;
  step?: string | null;
}

const READ = new Set(['awaiting-answers', 'done', 'read', 'identity-pending', 'not-mine']);
const SENDING = new Set(['opened', 'prepared']);
const SENDING_STEPS = new Set(['open', 'submit']);

/**
 * The phase of a document from its status (a string: a CMC status, the document sent), or from an input with the
 * host's flags, or from a `useReaderRun` run as it is (`status`, `phase`, `step`).
 */
export function readerPhaseOf (input: ReaderPhaseInput | string | null | undefined): ReaderPhase {
  const i: ReaderPhaseInput = typeof input === 'string' || input == null ? { status: input ?? null, sent: true } : input;
  if (i.checked === true) return 'checked';
  if (i.launching === true) return 'launching';
  if (i.phase != null) {
    if (i.phase === 'idle') return 'not-read';
    if (i.phase === 'closed' && (i.status == null || i.status === 'closed')) return 'not-read';
    if (i.phase === 'error' && i.status !== 'error') return 'failed';
    if (i.phase === 'working') return i.step != null && SENDING_STEPS.has(i.step) ? 'launching' : 'being-read';
    if (i.phase === 'busy' || i.phase === 'on-hold') return 'being-read';
  }
  const status = i.status ?? null;
  if (status == null) return i.sent === true || i.phase != null ? 'being-read' : 'not-read';
  if (status === 'error') return 'failed';
  if (READ.has(status)) return 'read';
  if (SENDING.has(status)) return 'launching';
  return 'being-read';
}
