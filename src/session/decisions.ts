import type { DocumentConversation, ProposedValueState, ValueCorrection } from 'hds-lib';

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
 * `local:<candidateId>`, drawn through `writtenOf`), skipped, requested, duplicate. Values not open are left as they are.
 */
export function withDecisions<C extends DocumentConversation> (conv: C, decisions: readonly ValueDecision[]): C {
  if (decisions.length === 0) return conv;
  const by = new Map(decisions.map((d) => [d.candidateId, d]));
  return {
    ...conv,
    proposedValues: conv.proposedValues.map((pv) => {
      const d = by.get(pv.candidateId);
      if (d == null || pv.state !== 'open') return pv;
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
