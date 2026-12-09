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
 *
 * 0.17.0 (data-model 4.78.0, D97): a box's stamp is confirmed or corrected only when the call names it in `stampsShown`
 * (the stamps the screen showed, each with its colour and its box's crop; a row's or a day's confirm of the codes never
 * covers one), else refused `stamp-not-shown`; a box asked `stamp-differs` is confirmed whole, every open part named, else
 * its asks are refused `not-whole-box`. As hds-lib 2.122.0 `acceptProposedValues`, in that order. 0.18.0 (data-model 4.79.0,
 * D116): a yellow or yellow + baby stamp as any other, as hds-lib 2.123.0.
 */
export function sessionActions (o: SessionActionsOptions): ConversationActions {
  const ok: ConversationOutcome = { ok: true };
  const split = (candidateIds: readonly string[], action: 'confirm' | 'correct', stampsShown: readonly string[] | undefined): { taken: string[]; refused: Array<{ candidateId: string; reason: string }> } => {
    const proposedValues = o.proposedValues();
    const conv = { proposedValues } as unknown as DocumentConversation;
    const by = new Map(proposedValues.map((pv) => [pv.candidateId, pv]));
    const refused: Array<{ candidateId: string; reason: string }> = [];
    // 0.17.0 (4.78.0): a stamp only from an act that showed it
    const unseen = new Set(cmcConversation.stampsNotShown(conv, candidateIds, stampsShown));
    const ids = candidateIds.filter((id) => !unseen.has(id));
    // 0.16.0 (4.77.0): an `ask` is answered with the asks of its own box only; 0.17.0 (4.78.0): a box asked
    // `stamp-differs` confirmed whole
    const asks = ids.filter((id) => cmcConversation.isAsk(by.get(id)?.item.content));
    const alone = asks.length > 0 && cmcConversation.askCoverRefusal(conv, ids) === 'ask-not-alone';
    const whole = alone || asks.length === 0 || action !== 'confirm' || cmcConversation.askCoverRefusal(conv, ids, { action: 'confirm' }) !== 'not-whole-box';
    const taken: string[] = [];
    for (const candidateId of candidateIds) {
      const pv = by.get(candidateId);
      if (unseen.has(candidateId)) refused.push({ candidateId, reason: 'stamp-not-shown' });
      else if (pv == null) refused.push({ candidateId, reason: 'unknown-candidate' });
      else if (asks.includes(candidateId)) {
        if (alone) refused.push({ candidateId, reason: 'ask-not-alone' });
        else if (!whole) refused.push({ candidateId, reason: 'not-whole-box' });
        else if (!isAnswerableAsk(pv)) refused.push({ candidateId, reason: 'no-proposal' });
        else taken.push(candidateId);
      } else if (!isConfirmable(pv)) refused.push({ candidateId, reason: 'status' });
      else taken.push(candidateId);
    }
    return { taken, refused };
  };
  const outcome = (refused: Array<{ candidateId: string; reason: string }>): ConversationOutcome => refused.length > 0 ? { ok: true, refused } : ok;
  return {
    confirm: async (candidateIds, _shownAt, _note, stampsShown) => {
      const { taken, refused } = split(candidateIds, 'confirm', stampsShown);
      o.store.decide(taken.map((candidateId) => ({ candidateId, action: 'confirm' as const })));
      return outcome(refused);
    },
    correct: async (candidateId, correction, _shownAt, _note, stampsShown) => {
      const { taken, refused } = split([candidateId], 'correct', stampsShown);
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
