import { cmcConversation } from 'hds-lib';
import type { DocumentConversation, ProposedValueState, ProposedValueView, ValueCorrection } from 'hds-lib';

/**
 * Whether a value's `status` is one the operator may confirm or correct (hds-lib `CONFIRMABLE_STATUSES`: `clear`,
 * `check`). Any other, known (`unmapped`, `ask`…) or not (R8), is shown, not confirmable. Its state is not looked at.
 */
export function isConfirmableStatus (status: unknown): boolean {
  return typeof status === 'string' && cmcConversation.CONFIRMABLE_STATUSES.includes(status);
}

/** A proposed value of a confirmable status (`isConfirmableStatus`); false for none. */
export function isConfirmable (pv: ProposedValueView | null | undefined): boolean {
  return pv != null && isConfirmableStatus(pv.item.content?.status);
}

/** data-model 4.77.0 (D110): a box the document marks unsure (a "?"), asked of her, never proposed (hds-lib `STATUS_ASK`). */
export const STATUS_ASK = cmcConversation.STATUS_ASK;

/** 0.16.0: an `ask` with a reading: confirmed or corrected on its own, with the asks of its box only (hds-lib `askCoverRefusal`). */
export function isAnswerableAsk (pv: ProposedValueView | null | undefined): boolean {
  return pv != null && cmcConversation.isAsk(pv.item.content) && pv.item.content.proposal != null;
}

/**
 * 0.16.0: whether a `confirm` or `correct` of a value may stand: a confirmable status, or an `ask` with a reading (that it
 * covered the asks of one box only is checked when it is taken, `sessionActions`).
 */
export function mayBeConfirmed (pv: ProposedValueView | null | undefined): boolean {
  return isConfirmable(pv) || isAnswerableAsk(pv);
}

/**
 * A value still hers to decide: open, and either confirmable or an `ask` with a reading to confirm (D110: it waits for her
 * answer like a `check`; one with no reading does not hold up the work, like a box not read).
 */
export function isUndecided (pv: ProposedValueView): boolean {
  return pv.state === 'open' && mayBeConfirmed(pv);
}

/**
 * What the operator decided for a proposed value. The session API answers questions only: a value has no server verb, so
 * these stay here, laid over the draft's `state`.
 */
export interface ValueDecision {
  candidateId: string;
  action: 'confirm' | 'correct' | 'skip' | 'request-item' | 'duplicate';
  /** With `correct`: the value kept instead. */
  correction?: ValueCorrection;
  /** Why, as a code the host chooses (`reader-doubt`, `wrong-row`…); never free text. */
  why?: string;
}

export interface DecisionStore {
  get: (candidateId: string) => ValueDecision | undefined;
  /** Every decision, in the order taken (a new array after each change). */
  all: () => readonly ValueDecision[];
  /** Records decisions; a later one for a candidate replaces the earlier. */
  decide: (decisions: ValueDecision[]) => void;
  /** Forgets a candidate's decision. */
  undo: (candidateId: string) => void;
  clear: () => void;
  /** Called after each change; returns the unsubscribe. */
  subscribe: (listener: () => void) => () => void;
}

export function createDecisionStore (initial: ValueDecision[] = []): DecisionStore {
  let list: readonly ValueDecision[] = [];
  const listeners = new Set<() => void>();
  const set = (next: ValueDecision[]): void => {
    list = next;
    for (const l of [...listeners]) l();
  };
  const merge = (base: readonly ValueDecision[], add: ValueDecision[]): ValueDecision[] => {
    const ids = new Set(add.map((d) => d.candidateId));
    return [...base.filter((d) => !ids.has(d.candidateId)), ...add.map((d) => ({ ...d }))];
  };
  list = merge([], initial);
  return {
    get: (id) => list.find((d) => d.candidateId === id),
    all: () => list,
    decide: (decisions) => { if (decisions.length > 0) set(merge(list, decisions)); },
    undo: (id) => { if (list.some((d) => d.candidateId === id)) set(list.filter((d) => d.candidateId !== id)); },
    clear: () => { if (list.length > 0) set([]); },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    }
  };
}

const STATE_OF: Record<ValueDecision['action'], ProposedValueState> = {
  confirm: 'confirmed',
  correct: 'corrected',
  skip: 'skipped',
  'request-item': 'requested',
  duplicate: 'duplicate'
};

/** The id a corrected value is drawn under (`writtenEventId`), for `writtenOf`. */
export const LOCAL_WRITTEN = 'local:';

/**
 * The conversation with the decisions laid over its open values' states: confirmed, corrected (`writtenEventId`
 * `local:<candidateId>`, drawn through `writtenOf`), skipped, requested, duplicate. Values not open are left as they are,
 * and so is a value a `confirm` or `correct` cannot stand for (`mayBeConfirmed`): it stays open.
 */
export function withDecisions<C extends DocumentConversation> (conv: C, decisions: readonly ValueDecision[]): C {
  if (decisions.length === 0) return conv;
  const by = new Map(decisions.map((d) => [d.candidateId, d]));
  return {
    ...conv,
    proposedValues: conv.proposedValues.map((pv) => {
      const d = by.get(pv.candidateId);
      if (d == null || pv.state !== 'open') return pv;
      if ((d.action === 'confirm' || d.action === 'correct') && !mayBeConfirmed(pv)) return pv;
      return { ...pv, state: STATE_OF[d.action], ...(d.action === 'correct' && d.correction != null ? { writtenEventId: LOCAL_WRITTEN + pv.candidateId } : {}) };
    })
  };
}

/** hds-forms-js `chartDraftOf`'s `written`: a corrected value drawn as the correction. */
export function writtenOf (decisions: readonly ValueDecision[]): (eventId: string) => { type: string; content?: unknown } | null {
  return (eventId) => {
    if (!eventId.startsWith(LOCAL_WRITTEN)) return null;
    const d = decisions.find((x) => x.candidateId === eventId.slice(LOCAL_WRITTEN.length));
    return d?.correction == null ? null : { type: d.correction.type, content: d.correction.content };
  };
}
