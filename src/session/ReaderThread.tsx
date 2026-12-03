import { useMemo, useState } from 'react';
import { cmcConversation } from 'hds-lib';
import type { ReaderQuotaState } from 'hds-lib';
import {
  ContactWorkingIndicator, ConversationAnswerBubble, ConversationStepBubble, DocumentConversationCard, DocumentStatusBubble, ReaderQuotaNotice,
  answerRuns, conversationProgress, nextStep, workState
} from 'hds-forms-js/conversation';
import type { AnchoredDocumentSource, PdfJsLike, StepChoiceHandlers, StepChoices } from 'hds-forms-js/conversation';
import { noticeAlertsOf, statusAlertOf, threadAnswersOf, withSessionAnswers } from './thread';
import type { ReaderRun } from './useReaderRun';
import { useReaderUiText } from '../config';

/** The engines vouched for the Reader's relationship (hds-lib `vouchedEnginesFor('hds-bridge-reader')`). */
const READER_ENGINES: readonly string[] = cmcConversation.vouchedEnginesFor('hds-bridge-reader');

export interface ReaderThreadProps {
  run: ReaderRun;
  /** The contact, as the bubbles name it */
  contactName: string;
  /** The document, as the host names it */
  title: string;
  /** The document's file, for every anchored view (the session's attachment id is ignored); null: none to show */
  source: AnchoredDocumentSource | null;
  /** The engines whose values may be confirmed (default: the Reader's, `['hds-reader']`); `[]` blocks every value */
  engines?: readonly string[];
  /**
   * Her choices on the flow ("One by one", "Later", the summary closed): hds-forms-js `useStepChoices(null)`, owned by the
   * host. Kept in memory: a replay reuses the document's id, and a choice kept from an earlier run would hide steps.
   */
  stepChoices: { choices: StepChoices; handlers: (docKey: string) => StepChoiceHandlers };
  locale?: string;
  loadPdfJs?: () => Promise<PdfJsLike>;
  pdfOptions?: Record<string, unknown>;
  /** Replaces the classes of the contact's bubbles */
  bubbleClassName?: string;
  /** Replaces the surface classes of the "See everything" card (hds-forms-js `DocumentConversationCard`) */
  cardClassName?: string;
  className?: string;
  /**
   * What the Reader can be asked now (`useRunQuota`'s `quota`, 0.14.0): a limit is said under the thread. Nothing is
   * withdrawn here: an answer is always taken, and one that reads again is held by the Reader, with its reason
   */
  quota?: ReaderQuotaState | null;
  /** The time (seconds); default: the device's */
  nowS?: number;
}

/**
 * A Reader run as the person's chat with the Reader shows it, from hds-forms-js's conversation bubbles: the document's
 * state (its notices, where it stands), her answers (`run.journal`), the contact working, then the one step that waits
 * for her. A simulation of that chat over a session, not the chat itself: no clean-up after `done`, no proposed
 * document, no check against her record. "See everything" opens every question and value of the document at
 * once (hds-forms-js `DocumentConversationCard`), as the webapp's chat does. Values are decided locally (`run.store`), questions answered
 * through the session; nothing is answered without her act (R3). `checkValueProposal` needs the HDS model loaded by the
 * host: without it, every value is shown and none can be confirmed.
 */
export function ReaderThread ({ run, contactName, title, source, engines = READER_ENGINES, stepChoices, locale, loadPdfJs, pdfOptions, bubbleClassName, cardClassName, className, quota, nowS }: ReaderThreadProps) {
  const t = useReaderUiText();
  const [expanded, setExpanded] = useState(false);
  const about = run.conversation?.about ?? run.documentId ?? 'reader-document';
  const conversation = useMemo(() => (run.conversation == null ? null : withSessionAnswers(run.conversation, run.journal)), [run.conversation, run.journal]);
  const answers = useMemo(() => answerRuns(threadAnswersOf(run.journal, about)), [run.journal, about]);
  if (run.log.length === 0) return null;

  const status = statusAlertOf(run, about);
  const statusCode = (status?.hds.status as string | undefined) ?? null;
  const notices = noticeAlertsOf(run, about);
  const working = workState(status, nowS ?? Date.now() / 1000) !== 'idle';
  const progress = conversation != null ? conversationProgress(conversation, engines, { status: statusCode }) : null;
  const step = conversation != null ? nextStep(conversation, engines, { status: statusCode, ...stepChoices.choices[about] }) : null;
  // a question is shown, not answerable, while a step of the run is under way
  const actions = run.phase === 'working' && step?.kind === 'question' ? null : run.actions;
  // the overview answers nothing while a step runs
  const cardActions = run.phase === 'working' ? null : run.actions;
  const sourceOf = (): AnchoredDocumentSource | null => source;

  return (
    <div className={['flex flex-col gap-2', className].filter(Boolean).join(' ')} data-reader-thread=''>
      <DocumentStatusBubble
        title={title}
        status={status}
        sentAt={run.log[0].at}
        notices={notices}
        progress={progress}
        contactName={contactName}
        locale={locale}
        bubbleClassName={bubbleClassName}
        expanded={conversation != null && expanded}
        onToggle={conversation != null ? () => { setExpanded((open) => !open); } : undefined}
      >
        {conversation != null && (
          <DocumentConversationCard
            conversation={conversation}
            status={status}
            sentAt={run.log[0].at}
            notices={notices}
            engines={engines}
            title={title}
            contactName={contactName}
            sourceOf={sourceOf}
            actions={cardActions}
            locale={locale}
            loadPdfJs={loadPdfJs}
            pdfOptions={pdfOptions}
            surfaceClassName={cardClassName}
          />
        )}
      </DocumentStatusBubble>
      {conversation != null && answers.map((group) => (
        <ConversationAnswerBubble
          key={group[0].id}
          answer={group[0]}
          run={group.length > 1 ? group : undefined}
          conversation={conversation}
          locale={locale}
        />
      ))}
      {working && (
        <ContactWorkingIndicator
          contactName={contactName}
          status={statusCode}
          holdCode={cmcConversation.holdCodeOf(status)}
          progress={cmcConversation.progressOf(status)}
          sinceS={status?.time}
          nowS={nowS}
          documentTitle={title}
          locale={locale}
          bubbleClassName={bubbleClassName}
        />
      )}
      {conversation != null && step != null && (
        <ConversationStepBubble
          key={step.key}
          step={step}
          conversation={conversation}
          progress={progress}
          contactName={contactName}
          title={title}
          sourceOf={sourceOf}
          actions={actions}
          {...stepChoices.handlers(about)}
          locale={locale}
          loadPdfJs={loadPdfJs}
          pdfOptions={pdfOptions}
          bubbleClassName={bubbleClassName}
        />
      )}
      {/* on hold, the indicator above says why */}
      {quota !== undefined && <ReaderQuotaNotice quota={statusCode === 'on-hold' ? null : quota} what='chart' stillReads={false} nowS={nowS} locale={locale} />}
      {run.notRecorded && <p role='alert' className='text-sm text-red-700' data-not-recorded=''>{t('thread.notRecorded')}</p>}
    </div>
  );
}
