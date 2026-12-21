import { RECORDED_PEAK_ITEM } from 'hds-feminine-cycle-ui';
import type { ItemModel, LoadValue } from '../types';
import { bleedingOf, dateOf, readRow, rowProblem, type Cell, type Codes, type NotationRecord, type Printed, type Row } from './draft';
import { METHOD, OTHER_STAMP, STAMP_ITEM } from './stamps';

/** The intercourse mark's item and option: the chart's "I" (or "R") says intercourse, never the protection (data-model 4.58.0) */
export const INTERCOURSE_ITEM = 'fertility-sexual-activity';
export const INTERCOURSE_UNSPECIFIED = 'unspecified';
import { mucusItem } from './rows';

/** What the HDS model gives: streams, types and vectors come from it, never from here. */
export interface Model {
  codes: Codes;
  /** The method's code as HDS content, vectors converted. */
  mucus: (code: string) => Promise<{ content: any }>;
  write: ItemModel['write'];
}

export interface Mapped { values: LoadValue[]; keptAside: number; covers: string[] }

/**
 * The method's code as the content's source, with its frequency. 0.30.0 (B-2026-12-21-2, perki's decision with hds-forms-js
 * 0.99.1): a frequency the paper carries is kept even with a code the method takes none with (`notFor`, `codes.bare`): that
 * rule is for entry, a typed "0 X1" is what the paper says and is never dropped silently. `codes` stays for callers.
 */
export const sourceOf = (printed: Printed, _codes?: Codes) => ({
  key: METHOD,
  sourceData: printed.code,
  ...(printed.frequency == null ? {} : { annotations: { frequency: printed.frequency } })
});

/** A typed day as the picker's form values (an older draft, a reader's): its mucus content, its bleeding letter. */
export function textForm (printed: Printed, mucus: unknown): NotationRecord {
  const out: NotationRecord = {};
  if (printed.code != null && mucus != null) out[mucusItem()] = mucus;
  for (const letter of printed.bleeding) {
    const b = bleedingOf(letter);
    if (b?.itemKey == null) throw new Error(`no item for bleeding ${letter}`);
    out[b.itemKey] = b.value ?? true;
  }
  return out;
}

/**
 * A day as HDS's entry forms hold it, item by item: the notation picker's own record, else the typed text's (`mucus`: its
 * content); the Peak (HDS's checkbox item), the intercourse mark ("I": sexual activity, protection not stated, as the chart
 * never says it; plan 128 D118) and the stamp beside it. A stamp the method does not list is seen, counted, not written.
 */
export function formOf (cell: Cell, mucus?: unknown): NotationRecord {
  const out: NotationRecord = cell.record != null ? { ...cell.record } : textForm(cell.printed, mucus);
  if (cell.printed.peak) out[RECORDED_PEAK_ITEM] = true;
  if (cell.printed.intercourse && out[INTERCOURSE_ITEM] == null) out[INTERCOURSE_ITEM] = INTERCOURSE_UNSPECIFIED;
  if (cell.stamp !== '' && cell.stamp !== OTHER_STAMP) out[STAMP_ITEM] = { method: METHOD, stamp: cell.stamp };
  return out;
}

/** Validated rows only, written as HDS's forms write them (`model.write`). */
export async function toValues (rows: Row[], model: Model, today: string): Promise<Mapped> {
  const values: LoadValue[] = [];
  let keptAside = 0;
  for (const row of rows.filter((r) => r.validated)) {
    const problem = rowProblem(row, model.codes, rows, today);
    if (problem != null) throw new Error(`row ${row.row} is not settled: ${problem}`);
    for (const cell of readRow(row, model.codes)) {
      if (cell.status === 'empty') continue;
      if (cell.status !== 'clear') throw new Error(`row ${row.row} day ${cell.day} is not clear`);
      const { printed, day, stamp } = cell;
      let mucus: unknown;
      if (cell.record == null && printed.code != null) {
        const { content } = await model.mucus(printed.code);
        mucus = { ...content, source: { ...content.source, ...sourceOf(printed, model.codes) } };
      }
      for (const { key, ...event } of model.write(formOf(cell, mucus))) values.push({ key: `${row.row}-${day}-${key}`, date: dateOf(row.startDate, day), grid: { row: row.row, column: day }, ...event });
      if (stamp === OTHER_STAMP) keptAside++;
    }
  }
  // a validated row was compared day by day: what it no longer shows was taken out
  return { values, keptAside, covers: rows.filter((r) => r.validated).map((r) => `${r.row}-`) };
}
