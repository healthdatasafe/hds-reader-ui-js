import { useMemo, useState } from 'react';
import { cmcConversation } from 'hds-lib';
import type { DocumentConversation, QuestionView } from 'hds-lib';
import { dayToTime, type QuestionAnswer } from 'hds-forms-js/conversation';
import { useReaderUiText } from '../config';
import { answeredDayOf, datedRowDays } from './rowDates';

/**
 * The first day of each row of the chart, one line a row ("Row 1 day: {date}", a pencil to change it). An answered day can
 * be changed while `canChange` says so; an open one is typed, prefilled with the suggested day. It holds no rule of its
 * own: what is suggested, refused or hinted comes from the host. Answers as HDS's own `QuestionCard` does (`confirm` with
 * the day at noon UTC, `skip`). A row skipped is done: "unknown", its pencil to give its day later. A row's day is its question's answer; when the question carries none (a Reader session's
 * conversation), the day its dated values give (`conversation`).
 *
 * With `conversation`, the rows' states come from hds-lib's `cmcConversation.gridRows` (0.4.0): a row whose day the reader
 * did not keep (`day-not-kept`) is shown open, with "The reader did not keep the day … you gave: give it again", and the
 * row below it, still to date, says "Date row … first". A host's hint wins over both (its "end not sure" text excepted,
 * when it is the library's own `reader.rowDayUnknown`), so a host that already handles these rows shows its own once.
 */

type GridRow = ReturnType<typeof cmcConversation.gridRows>[number];

/** The grid rows of the conversation, by question id (none without a conversation). */
function gridOf (conversation: DocumentConversation | null | undefined): Map<string, GridRow> {
  if (conversation == null) return new Map();
  return new Map(cmcConversation.gridRows(conversation).filter((g) => g.question != null).map((g) => [g.question!.item.id, g]));
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const todayIso = (): string => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
const rowNumber = (q: QuestionView): number => { const c = q.item.content as any; const g = c?.grid ?? c?.context?.grid; return typeof g?.row === 'number' ? g.row : 0; };
/**
 * The box whose day the row's question asks (its marked box, 1-based column), null when not known or the first one: the
 * row's first day is said as such ("Row 1 day:", not "Row 1, day of box 1:").
 */
const askedBox = (q: QuestionView): number | null => { const c = q.item.content as any; const g = c?.grid ?? c?.context?.grid; return Number.isInteger(g?.column) && g.column > 1 ? g.column : null; };

function Pencil () {
  return <svg viewBox='0 0 20 20' width='16' height='16' aria-hidden='true' focusable='false'><path d='M13.6 3.2a1.8 1.8 0 0 1 2.6 2.6l-9 9-3.6 1 1-3.6 9-9Z' fill='none' stroke='currentColor' strokeWidth='1.6' strokeLinejoin='round' /></svg>;
}

export interface RowDayDiscrepancy {
  /** The box whose printed date disagrees (1-based column), when the host knows it */
  box?: number | null;
  /** What was read on the chart, as printed ("27.10") */
  read: string;
  /** The day given, as the host wants it said ("29.09") */
  given: string;
}

export function RowDays ({ rows, conversation, canChange, suggest, hint = () => null, refuse = () => null, isAuto = () => false, printed = () => null, discrepancy = () => null, busy, focusedId, onFocus, onAnswer, lang }: {
  rows: QuestionView[];
  /** The date printed under the row's asked box, as read ("27.10"): said beside the day to type (C-8). From the host. */
  printed?: (q: QuestionView) => string | null | undefined;
  /**
   * A day given for the row (typed, or answered) that disagrees with the dates read on that row (C-8), said under it as a
   * warning; it does not block. From the host: `day` is the day being typed when open, the row's day when answered.
   */
  discrepancy?: (q: QuestionView, day: string | null) => RowDayDiscrepancy | null | undefined;
  /** The conversation the rows are from: a row whose question carries no answer is dated from its dated values */
  conversation?: DocumentConversation | null;
  /**
   * Marked "auto": a row a host dated by itself before data-model 4.73.0. Kept to label those; an app no longer dates a row
   * by itself (R3), so a new answer is never "auto".
   */
  isAuto?: (q: QuestionView) => boolean;
  /** Why no day could be deduced for a row still to date (a day after today), said under it */
  hint?: (q: QuestionView) => string | null;
  /** Why a typed day can't be sent (the row would run past today), said under it; OK stays off */
  refuse?: (q: QuestionView, day: string) => string | null;
  canChange: (q: QuestionView) => boolean;
  suggest: (q: QuestionView) => string | null | undefined;
  busy: boolean;
  focusedId: string | null;
  onFocus: (id: string) => void;
  onAnswer: (q: QuestionView, a: QuestionAnswer) => void;
  lang?: string;
}) {
  const t = useReaderUiText();
  const [editing, setEditing] = useState<string | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const long = (day: string) => new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(dayToTime(day) * 1000);
  const max = todayIso();
  const dated = useMemo(() => datedRowDays(conversation), [conversation]);
  const grid = useMemo(() => gridOf(conversation), [conversation]);
  // the library's own hints, from hds-lib's grid rows: a day the reader did not keep, a row blocked on one; the host's first
  const ownHint = (q: QuestionView): string | null => {
    const g = grid.get(q.item.id);
    if (g == null) return null;
    if (g.state === 'day-not-kept') return g.notKeptDay != null ? t('reader.rowDayNotKept', { day: long(g.notKeptDay) }) : t('reader.rowDayNotKeptNoDay');
    if (q.state === 'answered') return null;
    const above = [...grid.values()].find((x) => x.attachmentId === g.attachmentId && x.page === g.page && x.row === g.row - 1);
    return above?.state === 'day-not-kept' ? t('reader.rowDayAboveNotKept', { n: above.row }) : null;
  };
  const hintOf = (q: QuestionView): string | null => {
    const own = ownHint(q);
    const host = hint(q) ?? null;
    // the library's "end not sure" text, given by the host for a row blocked on a day not kept, gives way to the precise one
    return host != null && !(own != null && host === t('reader.rowDayUnknown')) ? host : own;
  };
  return (
    <ul className='space-y-1'>
      {rows.map((q) => {
        const n = rowNumber(q);
        // the day asked is the marked box's, not always the row's first: say which (a day for box 1 was refused on box 8)
        const box = askedBox(q);
        const openLabel = box != null ? t('reader.rowDayBox', { n, box }) : t('reader.rowDay', { n });
        const doneLabel = box != null ? t('reader.rowDayBoxDone', { n, box }) : t('reader.rowDay', { n });
        const day = answeredDayOf(q) ?? dated[q.item.id] ?? null;
        // a row skipped ("Skip", set aside) is done: "unknown", with its pencil to give its day later (Easy-Monitor, 0.19.0)
        const done = q.state === 'answered' || q.state === 'skipped';
        const open = !done || editing === q.item.id || grid.get(q.item.id)?.state === 'day-not-kept';
        const suggested = suggest(q) ?? null;
        const value = typed[q.item.id] ?? (editing === q.item.id ? suggested ?? day : suggested) ?? '';
        const saveLabel = suggested != null && value === suggested ? t('reader.rowDayConfirm') : t('reader.rowDaySave');
        const ok = ISO_DAY.test(value) && value >= '1900' && value <= max;
        const refusal = ok ? refuse(q, value) : null;
        const id = `row-day-${q.item.id}`;
        const print = printed(q) ?? null;
        const gap = discrepancy(q, open ? (ok ? value : null) : day) ?? null;
        const hintText = open ? hintOf(q) : null;
        const gapLine = gap == null
          ? null
          : <p role='status' className='w-full text-xs text-reader-warning-text'>{gap.box != null ? t('reader.rowDayDiscrepancyBox', { box: gap.box, read: gap.read, given: gap.given }) : t('reader.rowDayDiscrepancy', { read: gap.read, given: gap.given })}</p>;
        return (
          <li key={q.item.id} onFocusCapture={() => onFocus(q.item.id)} onPointerDown={() => onFocus(q.item.id)} className={`flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1 rounded-md px-2 py-1 ${focusedId === q.item.id ? 'bg-reader-selected ring-1 ring-reader-accent' : ''}`}>
            {!open && (
              <>
                <span className='text-sm'>{doneLabel} <strong className='font-semibold'>{day != null ? long(day) : t('reader.rowDaySkipped')}</strong>{isAuto(q) && <span className='ml-1 text-xs text-reader-text-muted' title={t('reader.rowDayAutoHelp')}>{t('reader.rowDayAuto')}</span>}</span>
                {canChange(q) && (
                  <button type='button' className='rounded p-1 text-reader-accent-text hover:bg-reader-hover' aria-label={t('reader.rowDayEdit', { n })} title={t('reader.rowDayEdit', { n })} onClick={() => { setEditing(q.item.id); onFocus(q.item.id); }}>
                    <Pencil />
                  </button>
                )}
                {gapLine}
              </>
            )}
            {open && (
              <>
                <label htmlFor={id} className='text-sm'>{openLabel}</label>
                {print != null && <span className='text-xs text-reader-text-muted'>{t('reader.rowDayPrinted', { printed: print })}</span>}
                <input id={id} type='date' max={max} value={value} onChange={(e) => setTyped((x) => ({ ...x, [q.item.id]: e.target.value }))} className='h-9 rounded-md border border-reader-input bg-reader-surface px-2 text-sm' />
                <button type='button' className='rounded-md bg-reader-accent px-3 py-1 text-sm font-medium text-reader-on-accent hover:bg-reader-accent-hover disabled:bg-reader-disabled disabled:text-reader-text-muted' disabled={busy || !ok || refusal != null} onClick={() => { setEditing(null); onAnswer(q, { action: 'confirm', time: dayToTime(value), timePrecision: 'day' }); }}>{saveLabel}</button>
                {editing === q.item.id
                  ? <button type='button' className='text-sm text-reader-accent-text underline' onClick={() => setEditing(null)}>{t('reader.rowDayCancel')}</button>
                  : <button type='button' className='text-sm text-reader-text-muted underline' disabled={busy} onClick={() => onAnswer(q, { action: 'skip' })}>{t('reader.rowDaySkip')}</button>}
                {refusal != null && <p role='alert' className='w-full text-xs text-reader-error-text'>{refusal}</p>}
                {refusal == null && hintText != null && <p className='w-full text-xs text-reader-warning-text'>{hintText}</p>}
                {refusal == null && gapLine}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
