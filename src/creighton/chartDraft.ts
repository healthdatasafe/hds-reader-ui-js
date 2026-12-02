import type { ItemModel } from '../types';
import { MAX_DAYS, NOTATION_ITEMS, type Codes, type NotationRecord, type Row } from './draft';
import { toValues } from './mapping';
import { METHOD, isChoice } from './stamps';

/** `read` is what a reader proposed, kept to count what a person changed. */
export interface ChartDraft { rows: Row[]; read?: string[][]; readStamps?: string[][] }
/** `ChartDraft` under a name that does not collide with the HDS Reader's own `ChartDraft` (hds-forms-js, the engine). */
export type TypedChart = ChartDraft;
const DAYS = 35;
const CONVERTER = 'cervical-fluid';

export const newRow = (row: number): Row => ({ row, startDate: '', texts: Array.from({ length: DAYS }, () => ''), confirmed: [], validated: false });
export const startChart = (): ChartDraft => ({ rows: [newRow(1)] });
/** Row 1 dated from the first box's day, only when no date was typed: the row is still to be checked. */
export const startChartOn = (draft: ChartDraft, day: string): ChartDraft => (draft.rows[0]?.startDate !== '' ? draft : { ...draft, rows: [{ ...draft.rows[0], startDate: day, validated: false }, ...draft.rows.slice(1)] });
const texts = (x: unknown, max: number): x is string[] => Array.isArray(x) && x.length <= max && x.every((t) => typeof t === 'string' && t.length <= 40);
const choices = (x: unknown): x is string[] => Array.isArray(x) && x.length <= MAX_DAYS && x.every(isChoice);
// a picker's record holds only the items the notation writes; each day's record is trusted only if it says what its text says (`agrees`)
const isRecord = (x: unknown): x is NotationRecord => x != null && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).every((k) => NOTATION_ITEMS.includes(k));
const records = (x: unknown): x is Array<NotationRecord | null> => Array.isArray(x) && x.length <= MAX_DAYS && x.every((r) => r === null || isRecord(r));
/** Rows as they were typed; whoever loads compares them with the paper again. */
export function restoreChart (kept: unknown): ChartDraft | null {
  const rows = (kept as ChartDraft | null)?.rows;
  const read = (kept as ChartDraft | null)?.read;
  const readStamps = (kept as ChartDraft | null)?.readStamps;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const ok = rows.every((r, n) => r?.row === n + 1 && typeof r.startDate === 'string' && texts(r.texts, MAX_DAYS) && Array.isArray(r.confirmed) && r.confirmed.every((d) => Number.isInteger(d)) && (r.stamps == null || choices(r.stamps)) && (r.records == null || records(r.records)) && (r.doubts == null || (Array.isArray(r.doubts) && r.doubts.every((d) => Number.isInteger(d)))));
  if (read != null && !(Array.isArray(read) && read.every((r) => texts(r, MAX_DAYS)))) return null;
  if (readStamps != null && !(Array.isArray(readStamps) && readStamps.every(choices))) return null;
  return ok ? { rows: rows.map(({ row, startDate, texts: t, stamps, records: kept, confirmed, doubts }) => ({ row, startDate, texts: t, ...(stamps == null ? {} : { stamps }), ...(kept == null ? {} : { records: kept }), confirmed, validated: false, ...(doubts == null ? {} : { doubts }) })), ...(read == null ? {} : { read }), ...(readStamps == null ? {} : { readStamps }) } : null;
}
export function codesOf (model: ItemModel): Codes {
  const options = model.options(CONVERTER, METHOD);
  const bare = new Set(model.annotations(CONVERTER, METHOD).filter((a) => a.id === 'frequency').flatMap((a) => a.notFor ?? []));
  return { known: new Set(options.map((o) => o.value)), offered: new Set(options.filter((o) => o.offered).map((o) => o.value)), bare };
}
export const prepareChart = (draft: ChartDraft, model: ItemModel, today: string) =>
  toValues(draft.rows, { codes: codesOf(model), mucus: (code) => model.convert(CONVERTER, METHOD, code), write: model.write }, today);
