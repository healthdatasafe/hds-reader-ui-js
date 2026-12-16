import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readerQuota } from 'hds-lib';
import type { DraftView, ReaderAnswerIn, ReaderCostRecord, ReaderEnvelope, ReaderProfile, ReaderQuotaState, ReaderSessionStatus, SessionConversation } from 'hds-lib';
import type { ConversationActions, ConversationChartDraft, ConversationOutcome, QuestionAnswer } from 'hds-forms-js/conversation';
import type { ReaderClient } from './client';
import { createDecisionStore, type DecisionStore, type ValueDecision } from './decisions';
import { documentIdOf } from './recording';
import { reasonOf, sessionActions, toAnswerIn } from './sessionActions';
import { useChartDraft } from './useChartDraft';

/** A document as the session API takes it; its bytes are kept in memory for a `needs-document` step. */
export interface RunDocument { bytes: Uint8Array; mediaType: string }

/** How far a read is: `rows-read` (`done` of `total`), `grid-found` (`total`), or a step this version does not know. */
export interface ReadingProgress { step: string; done?: number; total?: number }

/** A `reading` envelope's `progress` (engine 0.57.0, hds-lib 2.106.0), read tolerantly: null without a step code. */
export function progressOfEnvelope (env: { status?: string; progress?: unknown } | null | undefined): ReadingProgress | null {
  const p = env?.progress as Record<string, unknown> | null | undefined;
  if (env?.status !== 'reading' || p == null || typeof p.step !== 'string') return null;
  const count = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
  return { step: p.step, ...(count(p.done) ? { done: p.done } : {}), ...(count(p.total) ? { total: p.total } : {}) };
}

const sameProgress = (a: ReadingProgress | null, b: ReadingProgress | null): boolean => a === b || (a != null && b != null && a.step === b.step && a.done === b.done && a.total === b.total);

export type RunStep = 'open' | 'submit' | 'read' | 'answer' | 'draft' | 'identify' | 'identity';

/**
 * What the Reader printed as the person on the document (0.19.0, profile `identityMode: 'return'`): `printed` with the
 * `name` and `birthDate` read (a born-digital PDF), `box-only` (a picture: the identity block's place, no text, D74 Q5),
 * `none-found`, `already-returned`; `match` / `mismatch` / `not-found` in `match` mode. Shown once, never kept.
 */
export interface RunIdentity { outcome: string; name?: string; birthDate?: string }

/**
 * `working`: a step runs (hds-lib polls it); `done`: the step is over (`status` says where the document is); `busy`: the
 * engine refused, another read runs (`maxReads`), retry later; `on-hold`: `holdCode` says why; `error`: refused or failed
 * (`error`), or the document's own `errorCode`; `closed`: the session was deleted.
 */
export type RunPhase = 'idle' | 'working' | 'done' | 'busy' | 'on-hold' | 'error' | 'closed';

export interface ReaderRunState {
  phase: RunPhase;
  /** The step running, or the last one. */
  step: RunStep | null;
  sessionId: string | null;
  documentId: string | null;
  status: ReaderSessionStatus | null;
  holdCode: string | null;
  errorCode: string | null;
  /** While a step reads: how far it is, from the envelopes hds-lib polls (`onPoll`); null otherwise. */
  progress: ReadingProgress | null;
  /** The draft as the session last gave it. */
  view: DraftView | null;
  /** The cost records of every step this run made (a refresh adds none). */
  cost: ReaderCostRecord[];
  /** The session's total, once closed. */
  closeTotal: ReaderCostRecord | null;
  /** A refusal (the server's code, its HTTP status) or a failure. */
  error: { reason: string; status?: number } | null;
  /** Replay: the last answer is not in the recording (0.11.0). Nothing changed: the run stays where it was. */
  notRecorded: boolean;
  /**
   * The Reader's quota state as its latest answer said it (0.14.0); null while none did (an older engine) and in a replay,
   * whose recorded state is past. It ages: read it through `useRunQuota`, or hds-lib `readerQuota.current`.
   */
  quota: ReaderQuotaState | null;
  /** Each change of phase, step, status or draft counts since `start`, timed (0.4.0; `stepsFromSessionRun` reads it). */
  log: RunLogEntry[];
  /**
   * What was answered and decided through `actions` since `start`, timed (0.10.0; `ReaderThread` shows it as her answers).
   * The decisions themselves stay in `store`, without a time.
   */
  journal: RunJournalEntry[];
  /** The identity the Reader read, once `identify` asked it (0.19.0); null before, and without an identity mode. */
  identity: RunIdentity | null;
  /**
   * The profile asked for an identity mode that the key may not use (the engine refused the opening, 403): the run opened
   * without one (0.19.0).
   */
  identityUnavailable: boolean;
}

/**
 * One act taken through a run's `actions`, in seconds since the epoch: a question answered (once the session took it), or
 * values decided locally (`confirm`, `correct`, `skip`, `duplicate`, `request-item`).
 */
export type RunJournalEntry =
  | { at: number; kind: 'question'; questionId: string; answer: QuestionAnswer }
  | { at: number; kind: 'values'; action: ValueDecision['action']; candidateIds: string[] };

/** One change of a run, as `ReadingSteps` shows it. */
export interface RunLogEntry {
  /** When, in seconds since the epoch. */
  at: number;
  phase: RunPhase;
  step: RunStep | null;
  status: ReaderSessionStatus | null;
  holdCode: string | null;
  errorCode: string | null;
  /** A refusal's or a failure's reason (`busy`, …). */
  reason: string | null;
  /** How far the read is, while it reads (0.7.0). */
  progress: ReadingProgress | null;
  /** The draft's proposed values (the boxes written `not-read` and, 0.28.0, those `not-visible` left out), its questions and its notices then. */
  values: number;
  questions: number;
  notices: string[];
}

export interface ReaderRun extends ReaderRunState {
  /** The draft as a conversation, decisions laid over it, and its chart draft (`useChartDraft`). */
  conversation: SessionConversation | null;
  draft: ConversationChartDraft | null;
  /** `ChartReview`'s actions: answers to the session, value decisions to `store`. Null before the document is listed. */
  actions: ConversationActions | null;
  store: DecisionStore;
  /**
   * Opens a session, sends the document, reads it. `fresh` (engine 0.86.0, hds-lib 2.126.0): read with the provider again,
   * never from the engine's stored read of a trainer document (a read to measure, D99).
   */
  start: (opts?: { fresh?: boolean }) => Promise<void>;
  answer: (answers: ReaderAnswerIn[]) => Promise<ConversationOutcome>;
  /** The draft again (`GET`), no step. */
  refresh: () => Promise<ConversationOutcome>;
  /** The last step again (after `busy`, an error). */
  retry: () => Promise<ConversationOutcome>;
  /** Deletes the session. Also done on unmount, unless `keepOnUnmount` says to keep it. */
  leave: () => Promise<void>;
  /** With an identity mode, once the document is `identity-pending`: what the Reader read as the person (0.19.0). */
  identify: () => Promise<ConversationOutcome>;
  /** Then: `mine` gives the values it withheld; `not-mine` ends the document (0.19.0). */
  settleIdentity: (decision: 'mine' | 'not-mine') => Promise<ConversationOutcome>;
  /**
   * Takes up a session opened before, on this page or an earlier one (a reload: `sessionOfRecording` finds it in the run's
   * recording): its draft again, polled while it reads, no step run, no cost (0.24.0). The Reader no longer holding it (it
   * restarted, `unknown-session`) or any refusal: `error`, with no session, so a new read is `start`.
   */
  resume: (at: { sessionId: string; documentId: string }) => Promise<ConversationOutcome>;
}

export interface ReaderRunOptions {
  client: ReaderClient | null;
  document: RunDocument | null;
  /** What `open` is told (default: subject `hds-reader-ui`, the chart kind). */
  profile?: ReaderProfile;
  /** The conversation's `about` (default: the document's id). */
  about?: string;
  store?: DecisionStore;
  /** Between two polls of a submission still `preparing` (default 5000 ms live, 0 in replay; hds-lib does not poll it). */
  preparePollMs?: number;
  /**
   * What the document is, for the quota (0.14.0): live, when the session's opening says the Reader does not read it now, the
   * session is deleted, nothing is sent and the run is `idle` again, with `quota` saying why. Default: none, never withheld.
   */
  reads?: 'chart' | 'picture' | 'pdf';
  /** The clock of `log`, in seconds (default `Date.now() / 1000`). */
  now?: () => number;
  /**
   * Asked once, when the run unmounts with a session open (0.27.0): true keeps the session on the Reader instead of
   * deleting it, so a later page can take it up with `resume` (a review left unfinished in the app). The Reader ends it on
   * its own after a while without use. Default: deleted, as before. `leave` always deletes.
   */
  keepOnUnmount?: () => boolean;
}

const IDLE: ReaderRunState = { phase: 'idle', step: null, sessionId: null, documentId: null, status: null, holdCode: null, errorCode: null, progress: null, view: null, cost: [], closeTotal: null, error: null, notRecorded: false, quota: null, log: [], journal: [], identity: null, identityUnavailable: false };

/** The entry a state gives, at `at`. */
function logEntryOf (s: ReaderRunState, at: number): RunLogEntry {
  const v = s.view;
  return {
    at,
    phase: s.phase,
    step: s.step,
    status: s.status,
    holdCode: s.holdCode,
    errorCode: s.errorCode,
    reason: s.error?.reason ?? null,
    progress: s.progress,
    // 0.28.0 (data-model 4.93.0): nor a box outside the photo (`not-visible`): no value
    values: v == null ? 0 : v.values.filter((x) => x?.reason !== 'not-read' && x?.reason !== 'not-visible').length,
    questions: v == null ? 0 : v.questions.length,
    notices: v == null ? [] : [...(v.notices ?? [])]
  };
}

const sameEntry = (a: RunLogEntry, b: RunLogEntry): boolean => a.phase === b.phase && a.step === b.step && a.status === b.status &&
  a.holdCode === b.holdCode && a.errorCode === b.errorCode && a.reason === b.reason && a.values === b.values &&
  a.questions === b.questions && a.notices.join('|') === b.notices.join('|') && sameProgress(a.progress, b.progress);

/** `next` with an entry added to its log when it changed something the log keeps; an idle state logs nothing. */
function withLog (next: ReaderRunState, at: number): ReaderRunState {
  if (next.phase === 'idle') return next;
  const entry = logEntryOf(next, at);
  const last = next.log[next.log.length - 1];
  return last != null && sameEntry(last, { ...entry, at: last.at }) ? next : { ...next, log: [...next.log, entry] };
}
// no `kinds`: the engine opens every kind the key may read (it requires the lab kind in a session, v0.55)
const DEFAULT_PROFILE: ReaderProfile = { subject: 'hds-reader-ui' };
const PREPARE_TIMEOUT_MS = 600_000;
/** `ReplayMismatchError`'s name, as `reasonOf` gives it. */
const REPLAY_MISMATCH = 'ReplayMismatchError';

const isView = (r: any): r is DraftView => r != null && Array.isArray(r.values) && Array.isArray(r.questions);

/** The quota an answer says, over the one before (a lower version is dropped); a replay's, and none said, change nothing. */
const quotaAfter = (before: ReaderQuotaState | null, env: { quota?: unknown } | null | undefined, mode: ReaderClient['mode'] | undefined): ReaderQuotaState | null =>
  mode !== 'live' || env?.quota == null ? before : readerQuota.newer(before, readerQuota.fromEnvelope(env));

const sleep = async (ms: number): Promise<void> => { await new Promise((resolve) => setTimeout(resolve, ms)); };

/**
 * A Reader run on one document: open → submit → read (hds-lib polls `reading`) → answers, with the session deleted on
 * `leave` and on unmount (unless `keepOnUnmount`). `busy` (another read runs) is a state of its own, retried with `retry`. A step answering
 * `needs-document` sends the kept bytes again, once. hds-lib takes no `AbortSignal`: after unmount a step still running is
 * not stopped (the delete ends its polling), and its result is ignored.
 */
export function useReaderRun (o: ReaderRunOptions): ReaderRun {
  const [state, setState] = useState<ReaderRunState>(IDLE);
  const [ownStore] = useState(() => createDecisionStore());
  const store = o.store ?? ownStore;
  const alive = useRef(true);
  const client = useRef(o.client);
  client.current = o.client;
  const sid = useRef<string | null>(null);
  const did = useRef<string | null>(null);
  const bytes = useRef<RunDocument | null>(null);
  const last = useRef<(() => Promise<ConversationOutcome>) | null>(null);
  const opts = useRef(o);
  opts.current = o;

  const patch = useCallback((p: Partial<ReaderRunState> | ((s: ReaderRunState) => Partial<ReaderRunState>)) => {
    if (!alive.current) return;
    const at = (opts.current.now ?? (() => Date.now() / 1000))();
    setState((s) => withLog({ ...s, ...(typeof p === 'function' ? p(s) : p) }, at));
  }, []);

  const apply = useCallback((env: ReaderEnvelope<any>, withCost: boolean) => {
    const holdCode = env.holdCode ?? null;
    const phase: RunPhase = env.status === 'on-hold' ? (holdCode === 'busy' ? 'busy' : 'on-hold') : env.status === 'error' ? 'error' : env.status === 'reading' ? 'working' : 'done';
    patch((s) => ({
      phase,
      status: env.status,
      holdCode,
      errorCode: env.errorCode ?? null,
      progress: progressOfEnvelope(env),
      quota: quotaAfter(s.quota, env, client.current?.mode),
      ...(isView(env.results) ? { view: env.results } : {}),
      ...(withCost && Array.isArray(env.cost) && env.cost.length > 0 ? { cost: [...s.cost, ...env.cost] } : {}),
      error: null
    }));
  }, [patch]);

  /** hds-lib's `onPoll`: each `reading` envelope while it polls, for its progress (the drafts in between are not kept). */
  const polled = useMemo(() => ({
    onPoll: (env: ReaderEnvelope<any>) => {
      const progress = progressOfEnvelope(env);
      patch((s) => {
        const quota = quotaAfter(s.quota, env, client.current?.mode);
        return { ...(s.phase === 'working' && !sameProgress(s.progress, progress) ? { progress } : {}), ...(quota !== s.quota ? { quota } : {}) };
      });
    }
  }), [patch]);

  const runStep = useCallback(async (step: RunStep, fn: () => Promise<ReaderEnvelope<any>>, withCost = true): Promise<ConversationOutcome> => {
    last.current = async () => await runStep(step, fn, withCost);
    patch({ phase: 'working', step, progress: null, error: null, notRecorded: false });
    try {
      const env = await fn();
      if (!alive.current) return { ok: false, reason: 'left' };
      apply(env, withCost);
      const c = client.current;
      if (env.status === 'on-hold' && env.holdCode === 'needs-document' && bytes.current != null && c != null && sid.current != null) {
        patch({ step: 'submit' });
        const again = await c.session.submit(sid.current, bytes.current, polled);
        if (!alive.current) return { ok: false, reason: 'left' };
        apply(again, true);
      }
      return { ok: true };
    } catch (e) {
      if (!alive.current) return { ok: false, reason: 'left' };
      const reason = reasonOf(e);
      // an answer the recording does not hold: refused, and the run goes on from where it was
      if (step === 'answer' && reason === REPLAY_MISMATCH) {
        patch((s) => ({ phase: s.status === 'error' ? 'error' : s.status === 'on-hold' ? 'on-hold' : 'done', notRecorded: true }));
        return { ok: false, reason: 'not-recorded' };
      }
      const status = (e as { innerObject?: { status?: unknown } })?.innerObject?.status;
      patch({ phase: reason === 'busy' ? 'busy' : 'error', step, error: { reason, ...(typeof status === 'number' ? { status } : {}) } });
      return { ok: false, reason };
    }
  }, [apply, patch, polled]);

  const start = useCallback(async (startOpts?: { fresh?: boolean }) => {
    const c = client.current;
    const doc = opts.current.document;
    if (c == null || doc == null) {
      patch({ phase: 'error', error: { reason: c == null ? 'no-client' : 'no-document' } });
      return;
    }
    bytes.current = { bytes: doc.bytes, mediaType: doc.mediaType };
    sid.current = null;
    did.current = null;
    patch((s) => ({ ...IDLE, quota: s.quota }));
    let saidAtOpen: ReaderQuotaState | null = null;
    const opened = await runStep('open', async () => {
      const profile = opts.current.profile ?? DEFAULT_PROFILE;
      let env: ReaderEnvelope<any>;
      try {
        env = await c.session.open(profile);
      } catch (e) {
        // a key without the identity scope: opened again without an identity mode, and said so
        const status = (e as { innerObject?: { status?: unknown } })?.innerObject?.status;
        if (profile.identityMode == null || profile.identityMode === 'none' || status !== 403) throw e;
        const { identityMode: _mode, ...plain } = profile;
        env = await c.session.open(plain);
        patch({ identityUnavailable: true });
      }
      saidAtOpen = quotaAfter(null, env, c.mode);
      const id = env.results?.session ?? env.session;
      // opened after unmount: deleted at once
      if (!alive.current) { c.session.close(id).catch(() => {}); return env; }
      sid.current = id;
      patch({ sessionId: id });
      return env;
    });
    if (!opened.ok || sid.current == null) return;
    const session = sid.current;
    const what = opts.current.reads;
    if (what != null && !readerQuota.allows(readerQuota.current(saidAtOpen), what)) {
      sid.current = null;
      last.current = null;
      c.session.close(session).catch(() => {});
      patch((s) => ({ ...IDLE, quota: s.quota }));
      return;
    }
    const submitted = await runStep('submit', async () => {
      let env: ReaderEnvelope<any> = await c.session.submit(session, bytes.current as RunDocument, polled);
      // S6: a preparation past its budget answers `preparing`; the session's status lists the documents once it is over
      const pollMs = opts.current.preparePollMs ?? (c.mode === 'replay' ? 0 : 5000);
      const t0 = Date.now();
      while ((env.status as string) === 'preparing' && alive.current) {
        if (Date.now() - t0 > PREPARE_TIMEOUT_MS) throw Object.assign(new Error('still preparing'), { innerObject: { reason: 'still-preparing' } });
        await sleep(pollMs);
        env = await c.session.status(session);
      }
      did.current = documentIdOf(env.results);
      patch({ documentId: did.current });
      return env;
    });
    if (!submitted.ok) return;
    if (did.current == null) {
      patch({ phase: 'error', error: { reason: 'no-document-listed' } });
      return;
    }
    const documentId = did.current;
    const fresh = startOpts?.fresh === true ? { fresh: true } : {};
    await runStep('read', async () => await c.session.read(session, documentId, { ...polled, ...fresh }));
  }, [patch, runStep, polled]);

  const answer = useCallback(async (answers: ReaderAnswerIn[]): Promise<ConversationOutcome> => {
    const c = client.current;
    const session = sid.current;
    const documentId = did.current;
    if (c == null || session == null || documentId == null) return { ok: false, reason: 'no-session' };
    return await runStep('answer', async () => await c.session.answer(session, documentId, answers, polled));
  }, [runStep, polled]);

  const refresh = useCallback(async (): Promise<ConversationOutcome> => {
    const c = client.current;
    const session = sid.current;
    const documentId = did.current;
    if (c == null || session == null || documentId == null) return { ok: false, reason: 'no-session' };
    return await runStep('draft', async () => await c.session.draft(session, documentId), false);
  }, [runStep]);

  const identify = useCallback(async (): Promise<ConversationOutcome> => {
    const c = client.current;
    const session = sid.current;
    const documentId = did.current;
    if (c == null || session == null || documentId == null) return { ok: false, reason: 'no-session' };
    return await runStep('identify', async () => {
      const env = await c.session.identify(session, documentId);
      const r: any = env.results ?? {};
      patch({ identity: { outcome: String(r.outcome ?? 'none-found'), ...(typeof r.name === 'string' ? { name: r.name } : {}), ...(typeof r.birthDate === 'string' ? { birthDate: r.birthDate } : {}) } });
      // the identity's answer is no draft: the document stays where it was
      return { ...env, status: 'identity-pending' as ReaderSessionStatus, results: undefined };
    }, false);
  }, [runStep, patch]);

  const settleIdentity = useCallback(async (decision: 'mine' | 'not-mine'): Promise<ConversationOutcome> => {
    const c = client.current;
    const session = sid.current;
    const documentId = did.current;
    if (c == null || session == null || documentId == null) return { ok: false, reason: 'no-session' };
    return await runStep('identity', async () => await c.session.settleIdentity(session, documentId, decision, polled));
  }, [runStep, polled]);

  const resume = useCallback(async (at: { sessionId: string; documentId: string }): Promise<ConversationOutcome> => {
    const c = client.current;
    if (c == null) {
      patch({ phase: 'error', error: { reason: 'no-client' } });
      return { ok: false, reason: 'no-client' };
    }
    const doc = opts.current.document;
    bytes.current = doc == null ? null : { bytes: doc.bytes, mediaType: doc.mediaType };
    sid.current = at.sessionId;
    did.current = at.documentId;
    patch((s) => ({ ...IDLE, quota: s.quota, sessionId: at.sessionId, documentId: at.documentId }));
    const out = await runStep('draft', async () => {
      let env: ReaderEnvelope<any> = await c.session.draft(at.sessionId, at.documentId);
      // a read still going when the page went: its draft polled as hds-lib polls a step
      const pollMs = opts.current.preparePollMs ?? (c.mode === 'replay' ? 0 : 5000);
      const t0 = Date.now();
      while (env.status === 'reading' && alive.current) {
        if (Date.now() - t0 > PREPARE_TIMEOUT_MS) throw Object.assign(new Error('still reading'), { innerObject: { reason: 'still-reading' } });
        polled.onPoll(env);
        await sleep(pollMs);
        env = await c.session.draft(at.sessionId, at.documentId);
      }
      return env;
    }, false);
    if (!out.ok && out.reason !== 'left' && sid.current === at.sessionId) {
      sid.current = null;
      did.current = null;
      last.current = null;
      patch({ sessionId: null, documentId: null });
    }
    return out;
  }, [patch, runStep, polled]);

  const retry = useCallback(async (): Promise<ConversationOutcome> => await (last.current?.() ?? Promise.resolve({ ok: false as const, reason: 'nothing-to-retry' })), []);

  const leave = useCallback(async () => {
    const c = client.current;
    const session = sid.current;
    sid.current = null;
    if (c == null || session == null) { patch({ phase: 'closed' }); return; }
    try {
      const env = await c.session.close(session);
      patch({ phase: 'closed', status: 'closed', closeTotal: env.results?.total ?? null });
    } catch (e) {
      patch({ phase: 'closed', error: { reason: reasonOf(e) } });
    }
  }, [patch]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const session = sid.current;
      sid.current = null;
      if (session == null) return;
      let keep = false;
      try { keep = opts.current.keepOnUnmount?.() === true; } catch { keep = false; }
      if (!keep) client.current?.session.close(session).catch(() => {});
    };
  }, []);

  const about = o.about ?? state.documentId ?? 'reader-document';
  const { conversation, draft } = useChartDraft(state.view, about, { store });
  // the proposed values at the time of an action, for `sessionActions` to refuse a value not confirmable
  const proposed = useRef(conversation?.proposedValues ?? []);
  proposed.current = conversation?.proposedValues ?? [];

  /** An act taken through `actions`, added to the journal once it went through. */
  const record = useCallback((entry: RunJournalEntry) => {
    if (alive.current) setState((s) => ({ ...s, journal: [...s.journal, entry] }));
  }, []);

  const actions = useMemo<ConversationActions | null>(() => {
    const c = o.client;
    if (c == null || state.sessionId == null || state.documentId == null) return null;
    const base = sessionActions({ session: c.session, sessionId: state.sessionId, documentId: state.documentId, store, proposedValues: () => proposed.current });
    const clock = (): number => (opts.current.now ?? (() => Date.now() / 1000))();
    const decided = async (action: ValueDecision['action'], candidateIds: string[], act: () => Promise<ConversationOutcome>): Promise<ConversationOutcome> => {
      const at = clock();
      const outcome = await act();
      // a value refused (not confirmable) was not decided: not in the journal
      const refused = new Set(outcome.ok ? (outcome.refused ?? []).map((r) => r.candidateId) : []);
      const taken = candidateIds.filter((id) => !refused.has(id));
      if (outcome.ok && taken.length > 0) record({ at, kind: 'values', action, candidateIds: taken });
      return outcome;
    };
    return {
      ...base,
      confirm: async (ids, shownAt, note, stampsShown) => await decided('confirm', ids, async () => await base.confirm(ids, shownAt, note, stampsShown)),
      correct: async (id, correction, shownAt, note, stampsShown) => await decided('correct', [id], async () => await base.correct(id, correction, shownAt, note, stampsShown)),
      dismiss: async (ids, action, shownAt, note) => await decided(action, ids, async () => await base.dismiss(ids, action, shownAt, note)),
      answer: async (questionId, a) => {
        const at = clock();
        const outcome = await answer([toAnswerIn(questionId, a)]);
        if (outcome.ok) record({ at, kind: 'question', questionId, answer: { ...a } });
        return outcome;
      }
    };
  }, [o.client, state.sessionId, state.documentId, store, answer, record]);

  return { ...state, conversation, draft, actions, store, start, answer, refresh, retry, leave, identify, settleIdentity, resume };
}
