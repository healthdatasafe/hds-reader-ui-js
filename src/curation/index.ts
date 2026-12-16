/**
 * Checking and correcting a chart read from paper, on one screen: the workspace's three zones, the picture zone, the
 * row-day lines, the box tones, drag-pan, and the row-day deductions over HDS's document conversation. Nothing here knows
 * a product, a brand or a hand-over: the host wires them with data and callbacks.
 */
export { Workspace, InZone, LAYOUTS, useInWorkspace, useZoneWidth, usePictureFocus, usePictureShown } from './Workspace';
export type { Zone, Layout, PictureBox, PictureFocus } from './Workspace';
export { Picture, type PictureProps } from './Picture';
export { PhotoViewer, PHOTO_SCALES, type PhotoViewerProps } from './PhotoViewer';
export { ChartCheck, ROW_BOXES, dayInWords, rowSendDays, rowStampItems } from './ChartCheck';
export type { ChartCheckProps, ChartCheckItems, ChartCheckEntry, ChartCheckEnter, ChartCheckReplace } from './ChartCheck';
export { PictureSync, usePictureSync, pictureBoxesOf, toneOf, stampOpenOf, reasonOf, notVisibleOf } from './PictureSync';
export type { PictureSyncProps, PictureSyncBox, PictureSyncConversation, ToneConversation } from './PictureSync';
export { RowDays, type RowDayDiscrepancy } from './RowDays';
export { ProposedRowDays, BoxCrop, proposedRowDays, rowBoxOf, cropView } from './ProposedRowDays';
export type { ProposedRowDay, BoxCropStatus } from './ProposedRowDays';
export { ReadingSteps } from './ReadingSteps';
export { stepsFromConversationAlerts, stepsFromSessionRun } from './stepsOf';
export type { ReadingStep, ReadingStepKind, ReadingStepState, ReadingProgress } from './stepsOf';
export { readerPhaseOf, readerHoldOf } from './readerPhase';
export type { ReaderPhase, ReaderPhaseInput } from './readerPhase';
export { TONE_RGB, TONES, ToneMark, ToneLegend, ReasonBadge, BOX_REASONS, stampOfDay } from './tones';
export type { Tone, BoxReason, BoxStamp } from './tones';
export { rowKey, rowOf, answeredDayOf, datedRowDays, deducedRowDay, draftSpan, rowEnd, rowAboveDated } from './rowDates';
export { useDragPan } from './dragPan';
export { ReaderUiProvider, useReaderUi, useReaderUiText, storageKeysFor, DEFAULT_STORAGE_KEYS } from '../config';
export type { ReaderUiConfig, ReaderUiSettings, ReaderUiLogger, ReaderUiStorageKeys } from '../config';
export { READER_UI_TEXTS, readerUiText } from '../texts';
export type { ReaderUiTextKey, ReaderUiStrings, ReaderUiTextValues } from '../texts';
