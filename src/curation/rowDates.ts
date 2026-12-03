/**
 * The first day of a chart row, as HDS pre-fills it (`suggestedRowDays`: the printed day and month, else the day after the
 * last box of the row above, only when that last box was read). Always a pre-fill she saves (data-model 4.73.0 R3).
 */

import { cmcConversation } from 'hds-lib';
import { chartDraftOf } from 'hds-forms-js/conversation';

type Conv = import('hds-lib').DocumentConversation;
type Question = import('hds-lib').QuestionView;

const DAY_MS = 86_400_000;
const plus = (day: string, n: number): string => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10);

/** A grid row, as HDS keys it (hds-forms-js `gridRowKey`): picture, page and row. */
export const rowKey = (c: any): string => { const a = c?.anchor ?? c?.context?.anchor; const g = c?.grid ?? c?.context?.grid; return g == null ? '' : [a?.attachmentId ?? '', a?.page ?? '', g.row].join(':'); };
/** A row's number, from 1, as `ChartReview` shows it. */
export const rowOf = (c: any): number => { const g = c?.grid ?? c?.context?.grid; return typeof g?.row === 'number' ? g.row : 0; };
const rowKeyAt = (c: any, row: number): string => { const a = c?.anchor ?? c?.context?.anchor; return [a?.attachmentId ?? '', a?.page ?? '', row].join(':'); };
const columnOf = (c: any): number | null => { const col = (c?.grid ?? c?.context?.grid)?.column; return Number.isInteger(col) ? col : null; };
/** The day a row question was answered, `YYYY-MM-DD`. */
export const answeredDayOf = (q: any): string | null => { const t = q?.answer?.content?.time; return typeof t === 'number' ? new Date(t * 1000).toISOString().slice(0, 10) : null; };

/**
 * The day of each row's asked box from the row's dated values, by `which-row-date` question id: hds-forms-js `chartDraftOf`'s
 * row `startDate` (its column 1, from a dated value; never while an undated value waits) moved to the asked column. For a
 * conversation whose questions carry no answer (a Reader session: once a row is answered, its undated values are replaced
 * by dated ones). A row with no dated value has none.
 */
export function datedRowDays (conv: Conv | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (conv == null) return out;
  for (const r of chartDraftOf(conv).rows) {
    const id = (r.ref as { questionId?: string | null } | undefined)?.questionId;
    if (id == null || typeof r.startDate !== 'string') continue;
    const q = conv.questions.find((x) => x.item.id === id);
    out[id] = plus(r.startDate, (columnOf(q?.item.content) ?? 1) - 1);
  }
  return out;
}

/** `datedRowDays` worked out once, and only when asked (a question with its answer never needs it). */
const lazyDatedRowDays = (conv: Conv): (() => Record<string, string>) => {
  let days: Record<string, string> | null = null;
  return () => (days ??= datedRowDays(conv));
};

/** A row's day: its question's answer; for an answered question carrying none (a Reader session), its dated values' day. */
const rowDayOf = (q: Question, dated: () => Record<string, string>): string | null =>
  answeredDayOf(q) ?? (q.state === 'answered' ? dated()[q.item.id] ?? null : null);

/**
 * The day to pre-fill for a row: HDS's rule (hds-lib `suggestedRowDays`, `answered: true`: also an answered row when the rule
 * now gives another day and none of its values is confirmed or written). A pre-fill only: data-model 4.73.0 R3 ("No day
 * without her act") lets an app send a row's `confirm` only after she saved that day, shown with the row's box, never by
 * itself, whatever gave the day. A row whose last box above was not read gets none, a skipped row neither.
 */
export function deducedRowDay (conv: Conv, q: Question, today: string = new Date().toISOString().slice(0, 10)): string | null {
  return cmcConversation.suggestedRowDays(conv, { today, answered: true })[q.item.id] ?? null;
}

/**
 * The days the reader's draft covers, from its dated rows: each row from its marked box's day back to its first column,
 * on to its last box with a value. Null while no row is dated. A row's day is its answer, else (a Reader session) the day
 * its dated values give.
 */
export function draftSpan (conv: Conv | null | undefined): { from: string; to: string } | null {
  if (conv == null) return null;
  const dated = lazyDatedRowDays(conv);
  let from: string | null = null;
  let to: string | null = null;
  for (const q of conv.questions) {
    if (q.code !== 'which-row-date' || q.state !== 'answered') continue;
    const day = rowDayOf(q, dated);
    if (day == null) continue;
    const c = q.item.content;
    const marked = columnOf(c) ?? 1;
    const cols = conv.proposedValues.filter((p) => p.state !== 'replaced' && rowKey(p.item.content) === rowKey(c)).map((p) => columnOf(p.item.content) ?? 0);
    const start = plus(day, 1 - marked);
    const end = plus(day, (cols.length > 0 ? Math.max(...cols) : marked) - marked);
    if (from == null || start < from) from = start;
    if (to == null || end > to) to = end;
  }
  return from == null || to == null ? null : { from, to };
}

/**
 * The last day a row would cover if its marked box were `day`: up to its last box with a value. HDS's engine refuses a row
 * running past today (it then shows the whole row as not read), so a day is checked against it first.
 */
export function rowEnd (conv: Conv, q: Question, day: string): string {
  const c = q.item.content;
  const marked = columnOf(c) ?? 1;
  const cols = conv.proposedValues.filter((p) => p.state !== 'replaced' && rowKey(p.item.content) === rowKey(c)).map((p) => columnOf(p.item.content) ?? 0);
  return plus(day, (cols.length > 0 ? Math.max(...cols) : marked) - marked);
}

/** Whether the row above a row is dated (its first day answered). */
export function rowAboveDated (conv: Conv, q: Question): boolean {
  const prevKey = rowKeyAt(q.item.content, rowOf(q.item.content) - 1);
  return conv.questions.some((x: any) => x.code === 'which-row-date' && x.state === 'answered' && rowKey(x.item.content) === prevKey);
}
