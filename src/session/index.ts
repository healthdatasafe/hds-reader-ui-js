/**
 * hds-reader-ui/session: the Reader's session API as an app drives it, live or replayed. The transport is hds-lib's
 * `readerSession.sessionClient` with a `fetch` choice (recording, replaying); values are decided locally, questions answered
 * through the session; a run's corrections exported as codes.
 */
export { createReaderClient } from './client';
export type { ReaderClient, ReaderClientOptions } from './client';
export { RECORDING_FORMAT, createRecording, isRecording, recordingFetch, pathPattern, sessionOfRecording, sha256Hex } from './recording';
export type { Recording, RecordingEntry, RecordedDocument } from './recording';
export { replayFetch, ReplayMismatchError } from './replay';
export type { ReplayFetch } from './replay';
export { createDecisionStore, withDecisions, writtenOf, isConfirmable, isConfirmableStatus, isAnswerableAsk, mayBeConfirmed, isUndecided, STATUS_ASK } from './decisions';
export type { DecisionStore, ValueDecision } from './decisions';
export { sessionActions, toAnswerIn, reasonOf } from './sessionActions';
export type { SessionActionsOptions } from './sessionActions';
export { useChartDraft, useDecisions } from './useChartDraft';
export type { ChartDraftOf } from './useChartDraft';
export { useReaderRun, progressOfEnvelope } from './useReaderRun';
export type { ReaderRun, ReaderRunOptions, ReaderRunState, ReadingProgress, RunDocument, RunIdentity, RunJournalEntry, RunLogEntry, RunPhase, RunStep } from './useReaderRun';
export { useRunQuota } from './useRunQuota';
export { statusAlertOf, noticeAlertsOf, threadAnswersOf, withSessionAnswers } from './thread';
export type { RunForThread } from './thread';
export { ReaderThread } from './ReaderThread';
export type { ReaderThreadProps } from './ReaderThread';
export { correctionExport } from './correctionExport';
export type { CorrectionExport, CorrectionBox, BoxOutcome, RunForExport } from './correctionExport';
