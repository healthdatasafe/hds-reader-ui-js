import { creightonSpec } from 'hds-feminine-cycle-ui';

/**
 * A chart being checked: rows are cycles, cells are days. Shape kept close to the HDS Reader's planned output
 * (`form-creighton` v0: printed text, status, reasons), so that a reader can fill it later.
 * A cell is loadable only when it is clear. Nothing here guesses: an empty cell is not "dry", and the first
 * day of a row is not a cycle start (OQ-07).
 */
export interface Printed { raw: string; code?: string; frequency?: string; bleeding: string[]; peak: boolean; intercourse: boolean; other: string[] }
export type Reason = 'other-text' | 'code-not-offered' | 'code-not-enterable' | 'two-codes' | 'frequency-missing' | 'frequency-invalid' | 'bleeding-combination' | 'bleeding-without-code' | 'two-peaks' | 'reader-doubt';
/** A day as the HDS entry forms hold it, item by item (hds-forms-js `MethodNotationPicker`'s patch: contents converted). */
export type NotationRecord = Record<string, unknown>;
export interface Cell { row: number; day: number; printed: Printed; status: 'empty' | 'clear' | 'check'; reasons: Reason[]; /** '' for none. */ stamp: string; /** The picker's record, when the day was entered with it. */ record?: NotationRecord }
export interface Row {
  row: number;
  startDate: string;
  texts: string[];
  /** Day by day as the paper shows them, '' for none. */
  stamps?: string[];
  confirmed: number[];
  validated: boolean;
  /** Days a reader was not sure of, until a person types or confirms them. */
  doubts?: number[];
  /** Day by day, the notation picker's own record (what HDS writes), null for a day typed otherwise (an older draft, a reader's). */
  records?: Array<NotationRecord | null>;
}

/** What the HDS model knows: codes it converts, those a person may enter, those the method takes no frequency with (`notFor`). */
export interface Codes { known: Set<string>; offered: Set<string>; bare?: Set<string> }

export const MAX_DAYS = 60;
const FREQUENCIES = ['X1', 'X2', 'X3', 'AD'];
/** A doubt a person can settle by looking at the paper again; the others cannot be loaded at all. */
export const CONFIRMABLE: Reason[] = ['frequency-missing', 'reader-doubt'];

const BLEEDING = new Map((creightonSpec.bleedingNotation ?? []).map((b) => [b.code, b]));
export const bleedingOf = (code: string) => BLEEDING.get(code);
const MUCUS_ITEM = creightonSpec.consumes.find((c) => c.role === 'mucus')?.itemKey ?? '';
/** The items the method's notation picker writes: its mucus item and its bleeding letters' items. */
export const NOTATION_ITEMS = [...new Set([MUCUS_ITEM, ...[...BLEEDING.values()].map((b) => b.itemKey)])];

/**
 * Whether the picker's record says what its text says: the same code and frequency (converted, in the method), the same
 * bleeding item and value, nothing else. A record that does not (a kept draft altered) is dropped for the text.
 */
export function agrees (record: NotationRecord, printed: Printed): boolean {
  if (Object.keys(record).some((k) => !NOTATION_ITEMS.includes(k))) return false;
  const mucus = record[MUCUS_ITEM] as any;
  if (printed.code == null) {
    if (mucus != null) return false;
  } else {
    const source = mucus?.source;
    if (mucus?.vectors == null || typeof mucus.vectors !== 'object' || source?.key !== creightonSpec.boundMethod.methodId || source.sourceData !== printed.code) return false;
    if ((source.annotations?.frequency ?? null) !== (printed.frequency ?? null)) return false;
  }
  if (printed.bleeding.length > 1) return false;
  const b = printed.bleeding.length === 1 ? bleedingOf(printed.bleeding[0]) : undefined;
  for (const key of NOTATION_ITEMS.filter((k) => k !== MUCUS_ITEM)) {
    const want = b != null && b.itemKey === key ? (b.value ?? true) : undefined;
    if ((record[key] ?? undefined) !== want) return false;
  }
  return true;
}

/** One day as typed, the way the paper writes it: "VL 6C x2 P". */
export function readCell (raw: string, codes: Codes): { printed: Printed; reasons: Reason[] } {
  const printed: Printed = { raw, bleeding: [], peak: false, intercourse: false, other: [] };
  const reasons = new Set<Reason>();
  for (const token of raw.toUpperCase().split(/[\s,;]+/).filter((x) => x !== '')) {
    if (token === 'P') printed.peak = true;
    else if (token === 'I') printed.intercourse = true;
    else if (BLEEDING.has(token)) printed.bleeding.push(token);
    else if (/^X\d*$/.test(token) || token === 'AD') {
      if (!FREQUENCIES.includes(token) || printed.frequency != null) reasons.add('frequency-invalid');
      else printed.frequency = token;
    } else if (codes.known.has(token)) {
      if (printed.code != null) reasons.add('two-codes');
      else { printed.code = token; if (!codes.offered.has(token)) reasons.add('code-not-enterable'); }
    } else if (/^\d/.test(token)) { printed.other.push(token); reasons.add('code-not-offered'); } else { printed.other.push(token); reasons.add('other-text'); }
  }
  if (printed.bleeding.length > 1) reasons.add('bleeding-combination');
  for (const b of printed.bleeding) {
    const rule = BLEEDING.get(b)?.mucus;
    if (rule === 'required' && printed.code == null) reasons.add('bleeding-without-code');
    if (rule === 'none' && printed.code != null) reasons.add('bleeding-combination');
  }
  if (printed.code != null && printed.frequency == null && !codes.bare?.has(printed.code) && !reasons.has('frequency-invalid')) reasons.add('frequency-missing');
  if (printed.code == null && printed.frequency != null) reasons.add('frequency-invalid');
  return { printed, reasons: [...reasons] };
}

export function readRow (row: Row, codes: Codes): Cell[] {
  // a day entered with HDS's picker is HDS's record: its text is only how it reads
  const cells = row.texts.map((text, n) => {
    const read = readCell(text, codes);
    const kept = row.records?.[n] ?? undefined;
    const record = kept != null && agrees(kept, read.printed) ? kept : undefined;
    return { row: row.row, day: n + 1, stamp: row.stamps?.[n] ?? '', ...read, ...(record == null ? {} : { record, reasons: [] }) };
  });
  const peaks = cells.filter((c) => c.printed.peak).length;
  return cells.map((c): Cell => {
    const reasons: Reason[] = [...c.reasons, ...(c.printed.peak && peaks > 1 ? ['two-peaks' as const] : []), ...(row.doubts?.includes(c.day) ? ['reader-doubt' as const] : [])];
    const open = reasons.filter((r) => !(CONFIRMABLE.includes(r) && row.confirmed.includes(c.day)));
    const empty = c.printed.raw.trim() === '' && c.stamp === '' && !open.includes('reader-doubt');
    return { ...c, reasons: open, status: empty ? 'empty' : open.length > 0 ? 'check' : 'clear' };
  });
}

/** A date of the calendar, not only a shape; never in the future. */
export function validDate (text: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text < '1950-01-01' || text > today) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

export function dateOf (startDate: string, day: number): string {
  return new Date(Date.parse(`${startDate}T00:00:00Z`) + (day - 1) * 86400000).toISOString().slice(0, 10);
}

/** Why this row may not be validated, or null. Nothing of a row is loaded until all of it is settled. */
export function rowProblem (row: Row, codes: Codes, others: Row[], today: string): 'no-date' | 'nothing' | 'doubt' | 'future' | 'overlap' | null {
  if (!validDate(row.startDate, today)) return 'no-date';
  const cells = readRow(row, codes);
  const filled = cells.filter((c) => c.status !== 'empty');
  if (filled.length === 0) return 'nothing';
  if (filled.some((c) => c.status === 'check')) return 'doubt';
  const days = filled.map((c) => dateOf(row.startDate, c.day));
  if (days.some((d) => d > today)) return 'future';
  const taken = new Set(others.filter((o) => o.row !== row.row && validDate(o.startDate, today)).flatMap((o) => readRow(o, codes).filter((c) => c.status !== 'empty').map((c) => dateOf(o.startDate, c.day))));
  return days.some((d) => taken.has(d)) ? 'overlap' : null;
}
