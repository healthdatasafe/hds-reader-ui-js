import { useMemo, useSyncExternalStore } from 'react';
import { readerSession } from 'hds-lib';
import type { DraftView, SessionConversation } from 'hds-lib';
import { chartDraftOf, type ChartDraftOptions, type ConversationChartDraft } from 'hds-forms-js/conversation';
import { withDecisions, writtenOf, type DecisionStore, type ValueDecision } from './decisions';

const NONE: readonly ValueDecision[] = [];
const noSubscribe = () => () => {};

/** The store's decisions, re-rendering on each change. */
export function useDecisions (store: DecisionStore | null | undefined): readonly ValueDecision[] {
  return useSyncExternalStore(store?.subscribe ?? noSubscribe, () => store?.all() ?? NONE, () => store?.all() ?? NONE);
}

export interface ChartDraftOf {
  /** The draft as hds-lib's conversation, the decisions laid over it. */
  conversation: SessionConversation | null;
  /** hds-forms-js's chart draft of it (`ChartReview`'s rows and days). */
  draft: ConversationChartDraft | null;
}

/**
 * A session's draft as `ChartReview` takes it: hds-lib `toDocumentConversation`, the store's decisions over it, then
 * hds-forms-js `chartDraftOf` (memoised on the view, `about`, the decisions and the options' days).
 */
export function useChartDraft (view: DraftView | null | undefined, about: string, opts: Omit<ChartDraftOptions, 'written'> & { store?: DecisionStore | null; at?: number } = {}): ChartDraftOf {
  const decisions = useDecisions(opts.store);
  const { sent, today, firstDay, streamOf, at } = opts;
  const base = useMemo(() => (view == null ? null : readerSession.toDocumentConversation(view, about, at == null ? {} : { at })), [view, about, at]);
  return useMemo(() => {
    if (base == null) return { conversation: null, draft: null };
    const conversation = withDecisions(base, decisions);
    const draft = chartDraftOf(conversation, { written: writtenOf(decisions), ...(sent != null ? { sent } : {}), ...(today != null ? { today } : {}), ...(firstDay !== undefined ? { firstDay } : {}), ...(streamOf != null ? { streamOf } : {}) });
    return { conversation, draft };
  }, [base, decisions, sent, today, firstDay, streamOf]);
}
