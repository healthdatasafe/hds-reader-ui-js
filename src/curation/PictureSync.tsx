import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { DocumentConversation, ProposedValueView } from 'hds-lib';
import type { ChartAnchor, ChartDayRef, ChartRowRef, ChartSelection, ConversationChartDraft } from 'hds-forms-js/conversation';
import { useReaderUiText } from '../config';
import { usePictureFocus, type PictureBox } from './Workspace';
import type { Tone } from './tones';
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
 * read still open, or an open value not confirmable: an `ask`, a status not known), a value to check (an open value not
 * read clearly), one read with confidence (open values, all clear), done (nothing open). Null for a box with nothing read.
 */
export function toneOf (ref: ChartDayRef, dated: boolean, conversation: ToneConversation): Tone | null {
  if (ref.candidateIds.length + ref.notReadIds.length === 0) return null;
  const pvs = proposedOf(conversation);
  if (!dated || ref.notReadIds.some((id) => pvs.get(id)?.state === 'open')) return 'problem';
  const open = ref.candidateIds.map((id) => pvs.get(id)).filter((pv) => pv?.state === 'open');
  if (open.some((pv) => !isConfirmable(pv))) return 'problem';
  if (open.some((pv) => (pv?.item.content as { status?: string } | undefined)?.status !== 'clear')) return 'check';
  return open.length > 0 ? 'sure' : 'done';
}

/** A box of the picture with the day of the chart it is, and the page it is on. */
export interface PictureSyncBox extends PictureBox { selection: ChartSelection; page: number }

const keyOf = (s: ChartSelection): string => `${s.cycleId}:${s.day}`;
const pageOf = (a: { page?: number } | null | undefined): number => a?.page ?? 1;

/**
 * The picture's boxes from a chart draft (hds-forms-js `chartDraftOf`): one per day with an anchored box, toned. `page`:
 * only the anchors on that page; null or left out, every page's.
 */
export function pictureBoxesOf (draft: ConversationChartDraft, conversation: ToneConversation, opts: { label: (row: number, day: number) => string; page?: number | null }): PictureSyncBox[] {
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
      out.push({ key: keyOf(selection), bbox, tone: toneOf(ref, row?.startDate != null, conversation), label: opts.label(rowNumber, day), selection, page });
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
  const boxes = useMemo(() => (draft == null || conversation == null ? [] : pictureBoxesOf(draft, conversation, { label: labelOf, page })), [draft, conversation, labelOf, page]);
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
    : { id: 'picture-sync', url, anchor, label: box?.label ?? label, boxes, selectedKey, onPick: pick });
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
