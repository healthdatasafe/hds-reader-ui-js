import { blockText, CONVERSATION_TEXTS, conversationText as tx, printedText, type ConversationOutcome, type ConversationTextKey, type RowBlock } from 'hds-forms-js/conversation';

/**
 * What `ChartCheck` reads of the HDS model, given by the host (the library reads no model singleton): hds-lib's
 * `getHDSModel().itemsDefs` fits as it is.
 */
export interface ChartCheckItems {
  /** An item by key: its event types (an entry's type) and its form data (the Peak's field) */
  forKey: (key: string) => { eventTypes?: readonly string[]; data: any } | null | undefined;
  /** The item of one of her records (`forEvent(event, false)`): its key */
  forEvent: (event: any, throwIfNotFound?: boolean) => { key: string } | null | undefined;
}

/** A decision run over some candidates; the panel moves on when it is done with nothing refused. */
export type ChartCheckAct = (ids: string[], fn: () => Promise<ConversationOutcome>) => Promise<void>;

/** The state a day's panel shows, one line. */
export type DayState = 'same' | 'changed' | 'new' | 'done';

/** Compact buttons, so a row of them stays on one line in the tasks zone. */
export const NAV = 'rounded-md border border-reader-outline bg-reader-surface px-2 py-1 text-sm text-reader-text hover:bg-reader-hover disabled:opacity-40';
export const ACT = 'rounded-md bg-reader-accent px-3 py-1 text-sm font-medium text-reader-on-accent hover:bg-reader-accent-hover disabled:bg-reader-disabled disabled:text-reader-text-muted';
/** A larger button (the row's one-shot send, "Next to treat" with no day in hand). */
export const OUTLINE = 'inline-flex min-h-9 items-center rounded-md border border-reader-outline bg-reader-surface px-3 text-sm font-medium text-reader-text hover:bg-reader-hover disabled:cursor-not-allowed disabled:opacity-50';
export const PRIMARY = 'inline-flex min-h-9 items-center rounded-md bg-reader-accent px-3 text-sm font-medium text-reader-on-accent hover:bg-reader-accent-hover disabled:cursor-not-allowed disabled:bg-reader-disabled disabled:text-reader-text-muted';
export const GHOST = 'inline-flex min-h-9 items-center rounded-md px-2 text-sm text-reader-accent-text hover:bg-reader-hover disabled:opacity-50';
export const CARD = 'rounded-lg border border-reader-border bg-reader-surface p-3 text-reader-text';
export const SMALL = 'text-xs text-reader-text-muted';
export const cx = (...c: Array<string | false | null | undefined>): string => c.filter(Boolean).join(' ');

const MEANWHILE = new Set(['changed-since-shown', 'answered', 'replaced', 'unknown-candidate']);

/** Why a value was not taken, in hds-forms-js's words. */
export function refusalText (reason: string, contactName: string | undefined): string {
  if (MEANWHILE.has(reason)) return tx('updated');
  if (reason === 'managed-session') return tx('managedSession');
  const block = reason === 'identity-not-confirmed' ? 'identity-open' : reason;
  const key = `block.${block}`;
  if (!Object.prototype.hasOwnProperty.call(CONVERSATION_TEXTS, key)) return tx('failed');
  const needsName = (CONVERSATION_TEXTS[key as ConversationTextKey].en as string).includes('{name}');
  return needsName && !contactName ? tx('failed') : blockText(block as RowBlock, contactName ?? '');
}

/** A proposed line as it is on the chart: its box and what is written in it (as hds-forms-js `lineText`). */
export function lineText (c: Record<string, any>): string {
  if (c.grid == null) return printedText(c.printed);
  const box = tx('grid.box', { row: c.grid.row, column: c.grid.column });
  return typeof c.printed?.value === 'string' && c.printed.value !== '' ? `${box}: ${c.printed.value}` : box;
}

/** A Creighton observation proposed without its frequency (as hds-forms-js `frequencyMissing`): a value to check. */
export function frequencyMissing (c: Record<string, any> | null | undefined): boolean {
  const p = c?.proposal;
  if (p?.itemKey !== 'body-vulva-mucus-inspect') return false;
  const source = p.content?.source;
  if (source == null || typeof source !== 'object' || (source.key != null && source.key !== 'creighton')) return false;
  return source.annotations?.frequency == null;
}

/** Two values of an item the same (a method's observation by its code and frequency, a number by its value). */
export function sameValue (a: unknown, b: unknown): boolean {
  const src = (v: any) => (v?.source == null ? null : [v.source.key, String(v.source.sourceData ?? '').toUpperCase(), String(v.source.annotations?.frequency ?? '').toUpperCase()].join('|'));
  if (src(a) != null || src(b) != null) return src(a) === src(b);
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Records (hers, or values shaped like them) as the editor's values, by HDS item. */
export function valuesOf (events: any[], items: ChartCheckItems): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const e of events) {
    let key: string | null = e.itemKey ?? null;
    if (key == null) { try { key = items.forEvent(e, false)?.key ?? null; } catch { key = null; } }
    if (key != null && e.trashed !== true) out[key] = e.content ?? true;
  }
  return out;
}

export const present = (v: unknown): boolean => v != null && v !== false && v !== '';

/**
 * What a settled day holds, for its editor (`valuesOf`): each value as proposed, and 0.32.0 (B-2026-12-21-4) for a box typed
 * and sent (no proposal) what was sent, as the draft draws it (hds-forms-js `entered`: those events are the adds, whose ids
 * are not candidates).
 */
export function settledValuesOf (read: ReadonlyArray<{ candidateId: string; item: { content: Record<string, any> } }>, draftEvents: readonly any[]): any[] {
  const candidates = new Set(read.map((pv) => pv.candidateId));
  const proposed = read.flatMap((pv) => (pv.item.content.proposal != null ? [{ ...pv.item.content.proposal, streamIds: [] }] : []));
  const typed = read.some((pv) => pv.item.content.proposal == null) ? draftEvents.filter((e) => !candidates.has(e?.id)) : [];
  return [...proposed, ...typed];
}

/**
 * The band of the picture that holds these boxes (as hds-forms-js `ChartReview`'s sticker strip): the smallest box around
 * those on the first one's page; null when none has a `bbox`.
 */
export function bandOf (anchors: ReadonlyArray<{ page: number; bbox?: [number, number, number, number] } | null | undefined>): { page: number; bbox: [number, number, number, number] } | null {
  const boxes = anchors.filter((a): a is { page: number; bbox: [number, number, number, number] } => a?.bbox != null);
  if (boxes.length === 0) return null;
  const same = boxes.filter((a) => a.page === boxes[0].page);
  const x = Math.min(...same.map((a) => a.bbox[0]));
  const y = Math.min(...same.map((a) => a.bbox[1]));
  const right = Math.max(...same.map((a) => a.bbox[0] + a.bbox[2]));
  const bottom = Math.max(...same.map((a) => a.bbox[1] + a.bbox[3]));
  return { page: boxes[0].page, bbox: [x, y, right - x, bottom - y] };
}

/** Today on this device, `YYYY-MM-DD`. */
export function localToday (): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
