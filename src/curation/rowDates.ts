/**
 * The first day of a chart row, deduced from the row above: HDS's own rule (`suggestedRowDay`: the day after the last box
 * of the row above), only when that last box was read; a box not read could be one day more or less.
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

export function deducedRowDay (conv: Conv, q: Question, today: string = new Date().toISOString().slice(0, 10)): string | null {
  // HDS's rule (hds-lib 2.102.0 `suggestedRowDays`, `answered: true`: an answered row again when the row above changed and
  // none of its values is confirmed or written); a row whose last box above was not read gets none, a skipped row neither
  return cmcConversation.suggestedRowDays(conv, { today, answered: true })[q.item.id] ?? null;
}

const printedDateOf = (q: Question): unknown => (q.item.content as any)?.context?.printedDate;

/** The conversation without any row's printed day and month: HDS's rule then gives only the day deduced from the row above. */
function withoutPrintedDates (conv: Conv): Conv {
  if (!conv.questions.some((q) => printedDateOf(q) != null)) return conv;
  const strip = (q: Question): Question => {
    if (printedDateOf(q) == null) return q;
    const { printedDate: _, ...context } = (q.item.content as any).context;
    return { ...q, item: { ...q.item, content: { ...q.item.content, context } } } as Question;
  };
  return { ...conv, questions: conv.questions.map(strip) };
}

/**
 * The next row to date by deduction, top down: an open or skipped one, or one dated by deduction before whose row above changed;
 * never one the person dated herself, nor one with a value already sent. Null when none. A row's day is its answer, else
 * (a Reader session) the day its dated values give.
 *
 * Only a true deduction (the day after the last box of the row above): a printed day and month (hds-lib 2.106.0) is a
 * pre-fill she saves or changes, never dated for her. A row with one is dated by deduction only when HDS's pre-fill for it
 * is that same day.
 */
export function nextDeducedRow (conv: Conv, rows: Question[], autoRows: readonly string[], sentRows: ReadonlySet<string>, today?: string): { q: Question; day: string } | null {
  const dated = lazyDatedRowDays(conv);
  const now = today ?? new Date().toISOString().slice(0, 10);
  const suggested = cmcConversation.suggestedRowDays(conv, { today: now, answered: true });
  const deduced = cmcConversation.suggestedRowDays(withoutPrintedDates(conv), { today: now, answered: true });
  for (const q of rows) {
    const auto = autoRows.includes(q.item.id);
    // a skipped row is still to date: a skip settles nothing (hds-lib)
    if (!(q.state !== 'answered' || auto) || sentRows.has(rowKey(q.item.content))) continue;
    const day = deduced[q.item.id] ?? null;
    if (day == null || suggested[q.item.id] !== day) continue;
    if (rowDayOf(q, dated) !== day && rowEnd(conv, q, day) <= now) return { q, day };
  }
  return null;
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
