/**
 * A chart read scored box by box against what the paper holds (plan 148 H4). Written from HDS3's spec and parity vectors
 * (`tests/score/vectors.json`, synthetic), not from any Reader code.
 */

/**
 * What a box says: bleeding letters, code, frequency, Peak (the four parts compared), and an intercourse mark scored apart
 * (`'I'` proposed on a draft box, `true` on a truth box; set v3, plan 128 D118). A missing part is nothing written.
 */
export interface ScoreParts { bleeding?: string[]; code?: string; frequency?: string; peak?: boolean; intercourse?: 'I' | true }

/** A box of the draft: `grid` from 1. `partlyRead`: a part of it was not read. */
export interface DraftCell { grid: { row: number; column: number }; status: string; proposal?: ScoreParts; partlyRead?: boolean }

/** A box of the truth: `row` from 0, `column` from 1; `mustAsk`: why the reader should ask about it rather than read it. */
export interface TruthCell extends ScoreParts { row: number; column: number; mustAsk?: string[] }

export const VERDICTS = ['exact', 'partly (right parts)', 'WRONG', 'not-read', 'not-read (must ask)', 'absent'] as const;
export type Verdict = typeof VERDICTS[number];

/** An intercourse mark of the truth: read (`exact`), the box read without it (`held`), the box not read, no box; an I read where the truth has none is `WRONG` */
export const MARK_VERDICTS = ['exact', 'held', 'not-read', 'absent', 'WRONG'] as const;
export type MarkVerdict = typeof MARK_VERDICTS[number];

export interface ChartScore {
  /** One verdict per truth box, in order */
  boxes: Verdict[];
  /** The intercourse marks, scored apart from the four parts; only when the truth or the draft has one */
  intercourse?: { tally: Partial<Record<MarkVerdict, number>> };
  /** How many boxes each verdict has; a verdict with none is left out */
  tally: Partial<Record<Verdict, number>>;
  /** Draft boxes at no truth place whose status is not `empty`, in draft order; not in the tally */
  outside: Array<{ row: number; column: number }>;
}

const norm = (s: string | undefined): string => (s ?? '').toUpperCase().replace(/\s+/g, '');
/** The four parts as compared; '' for a missing one. */
const four = (p: ScoreParts | undefined): [string, string, string, string] =>
  [norm((p?.bleeding ?? []).join('')), norm(p?.code), norm(p?.frequency), p?.peak === true ? 'P' : ''];

/** Whether two boxes say the same: the four parts equal. */
export function sameParts (a: ScoreParts | undefined, b: ScoreParts | undefined): boolean {
  const fa = four(a);
  const fb = four(b);
  return fa.every((x, i) => x === fb[i]);
}

const place = (row: number, column: number): string => `${row}:${column}`;

/** The draft's boxes against the truth's. */
export function scoreChart (draft: { cells: readonly DraftCell[] }, truth: { cells: readonly TruthCell[] }): ChartScore {
  const at = new Map(draft.cells.map((c) => [place(c.grid.row, c.grid.column), c]));
  const verdict = (t: TruthCell): Verdict => {
    const d = at.get(place(t.row + 1, t.column));
    if (d == null) return 'absent';
    if (d.status === 'not-read') return (t.mustAsk ?? []).length > 0 ? 'not-read (must ask)' : 'not-read';
    if (sameParts(d.proposal, t)) return 'exact';
    if (d.partlyRead === true) {
      const want = four(t);
      if (four(d.proposal).every((x, i) => x === '' || x === want[i])) return 'partly (right parts)';
    }
    return 'WRONG';
  };
  const boxes = truth.cells.map(verdict);
  const tally: ChartScore['tally'] = {};
  for (const v of boxes) tally[v] = (tally[v] ?? 0) + 1;
  const known = new Set(truth.cells.map((t) => place(t.row + 1, t.column)));
  const outside = draft.cells.filter((c) => c.status !== 'empty' && !known.has(place(c.grid.row, c.grid.column))).map((c) => ({ row: c.grid.row, column: c.grid.column }));
  // the intercourse mark, apart (HDS3's bench rule, round 19): a truth mark read, held (its box read without it), not read,
  // absent; an I read on a truth box without one is WRONG
  const marks: MarkVerdict[] = truth.cells.filter((t) => t.intercourse === true).map((t) => {
    const d = at.get(place(t.row + 1, t.column));
    if (d == null) return 'absent';
    if (d.status === 'not-read') return 'not-read';
    return d.proposal?.intercourse === 'I' ? 'exact' : 'held';
  });
  for (const t of truth.cells) if (t.intercourse !== true && at.get(place(t.row + 1, t.column))?.proposal?.intercourse === 'I') marks.push('WRONG');
  const markTally: Partial<Record<MarkVerdict, number>> = {};
  for (const v of marks) markTally[v] = (markTally[v] ?? 0) + 1;
  return { boxes, tally, outside, ...(marks.length > 0 ? { intercourse: { tally: markTally } } : {}) };
}
