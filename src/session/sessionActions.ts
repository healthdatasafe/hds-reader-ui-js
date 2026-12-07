import { cmcConversation } from 'hds-lib';
import type { DocumentConversation, DraftView, ProposedValueView, ReaderAnswerIn, ReaderEnvelope, ReaderSessionClient } from 'hds-lib';
import type { ConversationActions, ConversationOutcome, QuestionAnswer } from 'hds-forms-js/conversation';
import { isAnswerableAsk, isConfirmable, type DecisionStore } from './decisions';

export interface SessionActionsOptions {
  session: ReaderSessionClient;
  sessionId: string;
  documentId: string;
  /** Where `confirm`, `correct` and `dismiss` go. */
  store: DecisionStore;
  /**
   * 0.15.0: the run's proposed values now (read at each `confirm` and `correct`), to refuse a value not confirmable: its
   * status not `clear` or `check` (hds-lib `proposalRefusal`'s `status`), or a candidate not among them.
   */
  proposedValues: () => readonly ProposedValueView[];
  /** Each envelope an answer brought back (the new draft), before the action resolves. */
  onEnvelope?: (envelope: ReaderEnvelope<DraftView>) => void;
  /** How the session's verbs are polled (replay: `pollMs: 0` is the client's). */
  wait?: { pollMs?: number; timeoutMs?: number };
}

/** The server's code of a refusal (hds-lib `HDSLibError.innerObject.reason`), else the error's name. */
export function reasonOf (e: unknown): string {
  const r = (e as { innerObject?: { reason?: unknown } } | null)?.innerObject?.reason;
  return typeof r === 'string' ? r : ((e as Error)?.name ?? 'error');
}

/** Her answer in the session API's words: a day (`YYYY-MM-DD`, UTC) from a `time`, an option. */
export function toAnswerIn (questionId: string, a: QuestionAnswer): ReaderAnswerIn {
  const out: ReaderAnswerIn = { questionId, action: a.action };
  if (a.option != null) out.option = a.option;
  if (typeof a.time === 'number' && a.timePrecision !== 'unknown') out.day = new Date(a.time * 1000).toISOString().slice(0, 10);
  return out;
}

/**
 * hds-forms-js `ConversationActions` over a Reader session: `answer` goes to the session API (`/answers`); `confirm`,
 * `correct` and `dismiss` go to the local decision store, since the session API has no verb for values. A note typed with
 * an action is not kept (the session API takes none, and an export holds no free text). No document verbs.
 *
 * As hds-lib `acceptProposedValues`, value by value: a value of a confirmable status (`clear`, `check`) is confirmed or
 * corrected; 0.16.0: so is a "?" box (`ask`, D110) with a reading, when the call names the asks of that one box and nothing
 * else. Anything else is refused (`refused`), recorded nowhere, and stays hers to decide: `status` (`unmapped`, a status
 * not known, R8), `ask-not-alone` (an ask in a batch with another box or value), `no-proposal` (an ask with no reading),
 * `unknown-candidate` (not in `proposedValues`).
 */
export function sessionActions (o: SessionActionsOptions): ConversationActions {
  const ok: ConversationOutcome = { ok: true };
  const split = (candidateIds: readonly string[]): { taken: string[]; refused: Array<{ candidateId: string; reason: string }> } => {
    const proposedValues = o.proposedValues();
    const by = new Map(proposedValues.map((pv) => [pv.candidateId, pv]));
    // 0.16.0 (4.77.0): an `ask` is answered with the asks of its own box only; mixed with anything else the asks are refused
    const asks = candidateIds.filter((id) => cmcConversation.isAsk(by.get(id)?.item.content));
    const asksAlone = asks.length === 0 || cmcConversation.askCoverRefusal({ proposedValues } as unknown as DocumentConversation, candidateIds) !== 'ask-not-alone';
    const taken: string[] = [];
    const refused: Array<{ candidateId: string; reason: string }> = [];
    for (const candidateId of candidateIds) {
      const pv = by.get(candidateId);
      if (pv == null) refused.push({ candidateId, reason: 'unknown-candidate' });
      else if (asks.includes(candidateId)) {
        if (!asksAlone) refused.push({ candidateId, reason: 'ask-not-alone' });
        else if (!isAnswerableAsk(pv)) refused.push({ candidateId, reason: 'no-proposal' });
        else taken.push(candidateId);
      } else if (!isConfirmable(pv)) refused.push({ candidateId, reason: 'status' });
      else taken.push(candidateId);
    }
    return { taken, refused };
  };
  const outcome = (refused: Array<{ candidateId: string; reason: string }>): ConversationOutcome => refused.length > 0 ? { ok: true, refused } : ok;
  return {
    confirm: async (candidateIds) => {
      const { taken, refused } = split(candidateIds);
      o.store.decide(taken.map((candidateId) => ({ candidateId, action: 'confirm' as const })));
      return outcome(refused);
    },
    correct: async (candidateId, correction) => {
      const { taken, refused } = split([candidateId]);
      if (taken.length > 0) o.store.decide([{ candidateId, action: 'correct', correction }]);
      return outcome(refused);
    },
    dismiss: async (candidateIds, action) => {
      o.store.decide(candidateIds.map((candidateId) => ({ candidateId, action })));
      return ok;
    },
    answer: async (questionId, a) => {
      try {
        const envelope = await o.session.answer(o.sessionId, o.documentId, [toAnswerIn(questionId, a)], o.wait);
        o.onEnvelope?.(envelope);
        return ok;
      } catch (e) {
        return { ok: false, reason: reasonOf(e) };
      }
    }
  };
}
