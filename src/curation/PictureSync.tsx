import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { DocumentConversation, ProposedValueView } from 'hds-lib';
import type { ChartAnchor, ChartDayRef, ChartRowRef, ChartSelection, ConversationChartDraft } from 'hds-forms-js/conversation';
import { useReaderUiText } from '../config';
import { usePictureFocus, type PictureBox } from './Workspace';
import { BOX_REASONS, stampOfDay, type BoxReason, type BoxStamp, type Tone } from './tones';
import { isConfirmable } from '../session/decisions';

/** What the tones read of a conversation: its proposed values (an HDS conversation, or a Reader session's as hds-lib shapes it). */
export type ToneConversation = Pick<DocumentConversation, 'proposedValues'>;
/** What `PictureSync` reads of a conversation: its proposed values and its questions. */
export type PictureSyncConversation = Pick<DocumentConversation, 'proposedValues' | 'questions'>;

// the proposed values by candidate, once per list (a conversation is rebuilt, never changed in place)
const byCandidate = new WeakMap<object, Map<string, ProposedValueView>>();
function proposedOf (conv: ToneConversation): Map<string, ProposedValueView> {
  let map = byCandidate.get(conv.proposedValues);
  if (map == null) {
    map = new Map(conv.proposedValues.map((pv) => [pv.candidateId, pv]));
    byCandidate.set(conv.proposedValues, map);
  }
  return map;
}

/**
 * A box's state (hds-forms-js `ChartDayRef` of `chartDraftOf`): a problem to settle (its row not dated, a part of it not
 * read or a "?" box asked still open, `askIds`, or an open value not confirmable, a status not known), a value to check (an
 * open value not read clearly; 0.17.0: a box's stamp, `stampIds`, is always one), one read with confidence (open values,
 * all clear), done (nothing open). Null for a box with nothing read. Why a box is to settle: `reasonOf`.
 */
export function toneOf (ref: ChartDayRef, dated: boolean, conversation: ToneConversation): Tone | null {
  // a ref a host built itself may have no `askIds` (hds-forms-js before 0.87.0) or `stampIds` (before 0.88.0)
  const askIds = ref.askIds ?? [];
  const values = [...ref.candidateIds, ...(ref.stampIds ?? [])];
  if (values.length + ref.notReadIds.length + askIds.length === 0) return null;
  const pvs = proposedOf(conversation);
  if (!dated || [...ref.notReadIds, ...askIds].some((id) => pvs.get(id)?.state === 'open')) return 'problem';
  const open = values.map((id) => pvs.get(id)).filter((pv) => pv?.state === 'open');
  if (open.some((pv) => !isConfirmable(pv))) return 'problem';
  // its codes all settled (sent, handed over, confirmed), only its sticker open: done, the sticker flagged apart
  // (`stampOpenOf`, B-2026-12-14-42)
  if (ref.candidateIds.length > 0 && ref.candidateIds.every((id) => pvs.get(id)?.state !== 'open')) return 'done';
  if (open.some((pv) => (pv?.item.content as { status?: string } | undefined)?.status !== 'clear')) return 'check';
  return open.length > 0 ? 'sure' : 'done';
}

/** A box toned `done` (`toneOf`) whose sticker is still to check: its codes settled, its stamp open (B-2026-12-14-42). */
export function stampOpenOf (ref: ChartDayRef, tone: Tone | null, conversation: ToneConversation): boolean {
  const pvs = proposedOf(conversation);
  return tone === 'done' && (ref.stampIds ?? []).some((id) => pvs.get(id)?.state === 'open');
}

/**
 * 0.28.0 (data-model 4.93.0): the box is outside the photo and not answered yet (hds-forms-js `ChartDayRef.notVisibleIds`,
 * open): nothing was read there, no value, never a day to check, `skip` only.
 */
export function notVisibleOf (ref: ChartDayRef | null | undefined, conversation: ToneConversation): boolean {
  const pvs = proposedOf(conversation);
  // a ref a host built itself may have no `notVisibleIds` (hds-forms-js before 0.96.0)
  return (ref?.notVisibleIds ?? []).some((id) => pvs.get(id)?.state === 'open');
}

/**
 * 0.16.0: why a box is to settle, when the contact said so: `marked-unsure` while a "?" box (D110 `ask`) of it is open
 * (the chart itself marks it unsure); 0.17.0: `stamp-differs` while it is asked because its sticker and its writing differ
 * (D97); 0.28.0: `not-visible` while it is outside the photo, not answered (`notVisibleOf`). Null otherwise, and for a
 * reason this version does not know (R8).
 */
export function reasonOf (ref: ChartDayRef, conversation: ToneConversation): BoxReason | null {
  const pvs = proposedOf(conversation);
  for (const id of ref.askIds ?? []) {
    const pv = pvs.get(id);
    const reason = pv?.state === 'open' ? (pv.item.content as { reason?: unknown }).reason : null;
    if ((BOX_REASONS as readonly unknown[]).includes(reason)) return reason as BoxReason;
  }
  if (notVisibleOf(ref, conversation)) return 'not-visible';
  return null;
}

/**
 * A box of the picture with the day of the chart it is, the page it is on, why it is to settle (0.16.0, `reasonOf`) and its
 * stamp (0.17.0, `stampOfDay`).
 */
export interface PictureSyncBox extends PictureBox { selection: ChartSelection; page: number; reason: BoxReason | null; stamp: BoxStamp | null }

const keyOf = (s: ChartSelection): string => `${s.cycleId}:${s.day}`;
const pageOf = (a: { page?: number } | null | undefined): number => a?.page ?? 1;

/**
 * The picture's boxes from a chart draft (hds-forms-js `chartDraftOf`): one per day with an anchored box, toned, with its
 * reason (`reasonOf`; `note`, its words, from `opts.note`). `page`: only the anchors on that page; null or left out, every
 * page's. 0.28.0: a box outside the photo (`notVisibleOf`) is drawn only when its anchor has a `bbox` (the part of it the
 * photo shows), hatched (`notVisible`), with no tone and the reason `not-visible`.
 */
export function pictureBoxesOf (draft: ConversationChartDraft, conversation: ToneConversation, opts: { label: (row: number, day: number) => string; page?: number | null; note?: (reason: BoxReason) => string; stampOpenNote?: string }): PictureSyncBox[] {
  const out: PictureSyncBox[] = [];
  for (const [cycleId, byDay] of draft.days) {
    const row = draft.rows.find((r) => r.id === cycleId);
    const rowNumber = (row?.ref as ChartRowRef | undefined)?.row ?? 0;
    for (const [day, ref] of byDay) {
      const bbox = ref.anchor?.bbox;
      if (bbox == null) continue;
      const page = pageOf(ref.anchor);
      if (opts.page != null && page !== opts.page) continue;
      const selection = { cycleId, day };
      const reason = reasonOf(ref, conversation);
      const stamp = stampOfDay(row?.days.find((d) => d.day === day)?.events);
      const notVisible = notVisibleOf(ref, conversation);
      const tone = notVisible ? null : toneOf(ref, row?.startDate != null, conversation);
      const stampOpen = stampOpenOf(ref, tone, conversation);
      const note = reason != null ? opts.note?.(reason) ?? null : stampOpen ? opts.stampOpenNote ?? null : null;
      out.push({ key: keyOf(selection), bbox, tone, label: opts.label(rowNumber, day), note, ...(stampOpen ? { stampOpen } : {}), ...(notVisible ? { notVisible } : {}), reason, stamp, selection, page });
    }
  }
  return out;
}

export interface PictureSyncProps {
  /** The picture the anchors point into; null (a PDF, nothing to show): the picture zone shows the host's fallback */
  url: string | null;
  /** The chart draft (hds-forms-js `chartDraftOf`, as given to `ChartReview`) */
  draft: ConversationChartDraft | null;
  conversation: PictureSyncConversation | null;
  /** The box in hand (`ChartReview`'s `selected`) */
  selected: ChartSelection | null;
  /** The row in hand while no box is selected: its `which-row-date` question id, or its row id in the draft */
  focusedRow?: string | null;
  /** What the picture is called when no box is in hand (the document's name) */
  label: string;
  /** A box clicked on the picture: select it in the chart */
  onPick: (selection: ChartSelection) => void;
  /** Only this page's anchors (a host showing one picture of a page); null or left out, every page's on the one picture */
  page?: number | null;
  /** A box's label; default the library's `workspace.box` ("Row {{row}}, day {{day}}") */
  boxLabel?: (row: number, day: number) => string;
}

/**
 * Points the picture zone at the box in hand (else the row in hand), every anchored box clickable and toned. Both ways:
 * the host's `selected` frames its box, a click on a box calls `onPick`. Works over any document conversation (an HDS one,
 * or a Reader session's).
 */
export function usePictureSync ({ url, draft, conversation, selected, focusedRow = null, label, onPick, page = null, boxLabel }: PictureSyncProps): void {
  const t = useReaderUiText();
  const labelOf = useCallback((row: number, day: number) => boxLabel?.(row, day) ?? t('workspace.box', { row, day }), [boxLabel, t]);
  const noteOf = useCallback((reason: BoxReason) => t(`reason.${reason}`), [t]);
  const stampOpenNote = t('workspace.stampOpen');
  const boxes = useMemo(() => (draft == null || conversation == null ? [] : pictureBoxesOf(draft, conversation, { label: labelOf, page, note: noteOf, stampOpenNote })), [draft, conversation, labelOf, page, noteOf, stampOpenNote]);
  const selectedKey = selected == null ? null : keyOf(selected);
  const box = boxes.find((b) => b.key === selectedKey) ?? null;
  const rowAnchor = focusedRow == null || box != null ? null : rowAnchorOf(draft, conversation, focusedRow);
  const anchor = box != null
    ? { page: box.page, bbox: box.bbox }
    : rowAnchor?.bbox != null && (page == null || pageOf(rowAnchor) === page) ? { page: pageOf(rowAnchor), bbox: rowAnchor.bbox } : null;
  // the focus is set again only when what it shows changes: the click reads the boxes and `onPick` of the latest render
  const latest = useRef({ boxes, onPick });
  useEffect(() => { latest.current = { boxes, onPick }; });
  const pick = useCallback((key: string) => {
    const b = latest.current.boxes.find((x) => x.key === key);
    if (b != null) latest.current.onPick(b.selection);
  }, []);
  usePictureFocus(url == null || (boxes.length === 0 && anchor == null)
    ? null
    : { id: 'picture-sync', url, anchor, label: box?.label ?? label, reason: box?.reason ?? null, boxes, selectedKey, onPick: pick });
}

/** `usePictureSync` as a component: draws nothing. */
export function PictureSync (props: PictureSyncProps) {
  usePictureSync(props);
  return null;
}

/** Where a row is: its anchor in the draft, else its question's `context.anchor`. */
function rowAnchorOf (draft: ConversationChartDraft | null, conversation: PictureSyncConversation | null, id: string): ChartAnchor | null {
  const row = draft?.rows.find((r) => r.id === id || (r.ref as ChartRowRef | undefined)?.questionId === id);
  const fromDraft = (row?.ref as ChartRowRef | undefined)?.anchor;
  if (fromDraft?.bbox != null) return fromDraft;
  const q = conversation?.questions.find((x) => x.item.id === id);
  const a = (q?.item.content as { context?: { anchor?: ChartAnchor } } | undefined)?.context?.anchor;
  return a?.bbox != null ? a : null;
}
