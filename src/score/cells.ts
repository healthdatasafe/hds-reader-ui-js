import type { DraftView } from 'hds-lib';
import { bleedingOf } from '../creighton/draft';
import { notationOf } from '../creighton/notation';
import type { DraftCell, ScoreParts, TruthCell } from './rule';

/** The engine's intercourse part (plan 128 D118): scored apart, never in the code's notation */
const INTERCOURSE_ITEM = 'fertility-sexual-activity';
const isIntercourse = (p: DraftPart): boolean => p.proposal?.itemKey === INTERCOURSE_ITEM;

/**
 * A session's draft and a truth chart as the boxes `scoreChart` takes.
 *
 * A `DraftView` holds values, not boxes. Two things of a box are therefore known only this far:
 * - a box read as empty has no value, so it is not listed (never `empty`): at a truth box it scores `absent`;
 * - a box is `partlyRead` when a `not-read` value stands beside read ones on the same `grid` (hds-forms-js `isPartlyRead`).
 */

/** A value of the draft, as far as its box is concerned. */
export interface DraftPart {
  candidateId: string;
  status?: string;
  reason?: string;
  state?: string;
  replaces?: string;
  grid?: { row?: unknown; column?: unknown };
  anchor?: { page?: unknown };
  proposal?: { itemKey?: unknown; content?: unknown };
}

export interface DraftBox { row: number; column: number; parts: DraftPart[] }

/**
 * The draft's boxes (its values grouped by `grid`), in draft order, of one page (default 1, the truth's). A value the
 * Reader replaced is not part of its box: its dated replacement is. 0.28.0 (data-model 4.93.0): a box outside the photo
 * (reason `not-visible`) is no box of the draft: nothing was read there, so at a truth box it scores `absent`.
 */
export function boxesOf (view: DraftView | null | undefined, page = 1): DraftBox[] {
  const values = ((view?.values ?? []) as unknown as DraftPart[])
    .filter((v) => Number.isInteger(v?.grid?.row) && Number.isInteger(v?.grid?.column) && v.state !== 'replaced' && v.reason !== 'not-visible' && (typeof v.anchor?.page === 'number' ? v.anchor.page : 1) === page);
  const replaced = new Set(values.map((v) => v.replaces).filter((x): x is string => typeof x === 'string'));
  const boxes = new Map<string, DraftBox>();
  for (const v of values) {
    if (replaced.has(v.candidateId)) continue;
    const row = v.grid!.row as number;
    const column = v.grid!.column as number;
    const key = `${row}:${column}`;
    const box = boxes.get(key) ?? { row, column, parts: [] };
    box.parts.push(v);
    boxes.set(key, box);
  }
  return [...boxes.values()];
}

/** A proposal as the notation reads it. */
export const eventOf = (p: { itemKey?: unknown; content?: unknown } | undefined): Array<{ streamIds: string[]; content: unknown }> =>
  typeof p?.itemKey === 'string' ? [{ streamIds: [p.itemKey], content: p.content }] : [];

/** Values in the paper's notation ("L 6C X1 P"); '' for none, '?' for one it cannot say. */
export function notationOfValues (events: Array<{ streamIds: string[]; content: unknown }>): string {
  if (events.length === 0) return '';
  try { return notationOf(events); } catch { return '?'; }
}

/** A code as written, in its four parts; a stamp in brackets and an intercourse mark (I) are left out. */
export function partsOfNotation (text: string | null | undefined): ScoreParts {
  const parts: ScoreParts = {};
  const code: string[] = [];
  for (const token of (text ?? '').replace(/\([^)]*\)/g, ' ').toUpperCase().split(/[\s,;]+/)) {
    if (token === '' || token === 'I') continue;
    if (token === 'P') parts.peak = true;
    else if (/^(X\d*|AD)$/.test(token)) parts.frequency = (parts.frequency ?? '') + token;
    else if (bleedingOf(token) != null) parts.bleeding = [...(parts.bleeding ?? []), token];
    else code.push(token);
  }
  if (code.length > 0) parts.code = code.join('');
  return parts;
}

const notRead = (p: DraftPart): boolean => p.status === 'unmapped' && p.reason === 'not-read';

/** A box as `scoreChart` takes it. */
export function cellOfBox (box: DraftBox): DraftCell {
  const grid = { row: box.row, column: box.column };
  const read = box.parts.filter((p) => !notRead(p));
  if (read.length === 0) return { grid, status: 'not-read' };
  const marked = read.some(isIntercourse);
  return {
    grid,
    status: read.some((p) => p.status !== 'clear') ? 'check' : 'clear',
    proposal: { ...partsOfNotation(notationOfValues(read.filter((p) => !isIntercourse(p)).flatMap((p) => eventOf(p.proposal)))), ...(marked ? { intercourse: 'I' as const } : {}) },
    ...(read.length < box.parts.length ? { partlyRead: true } : {})
  };
}

/** The draft's boxes as `scoreChart` takes them. */
export const draftCellsOf = (view: DraftView | null | undefined, page = 1): DraftCell[] => boxesOf(view, page).map(cellOfBox);

/**
 * A truth chart's written boxes (`fixtures/practice-charts/truth.json`: `row` from 1, `cycleDay` = the column, `raw` as
 * written) as `scoreChart` takes them. A box with nothing written is left out: a value read there is `outside`.
 */
export function truthCellsOf (chart: { rows: ReadonlyArray<{ row: number; days: ReadonlyArray<{ cycleDay: number; raw: string; mustAsk?: string[] }> }> }): TruthCell[] {
  return chart.rows.flatMap((r) => r.days
    .map((d) => ({ row: r.row - 1, column: d.cycleDay, ...partsOfNotation(d.raw), ...(d.mustAsk != null ? { mustAsk: d.mustAsk } : {}) }))
    .filter((c) => c.bleeding != null || c.code != null || c.frequency != null || c.peak != null));
}
