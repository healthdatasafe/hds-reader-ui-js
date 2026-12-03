/**
 * A chart read scored box by box against what the paper holds (plan 148 H4). Written from HDS3's spec and parity vectors
 * (`tests/score/vectors.json`, synthetic), not from any Reader code.
 */

/** What a box says: bleeding letters, code, frequency, Peak. A missing part is nothing written. */
export interface ScoreParts { bleeding?: string[]; code?: string; frequency?: string; peak?: boolean }

/** A box of the draft: `grid` from 1. `partlyRead`: a part of it was not read. */
export interface DraftCell { grid: { row: number; column: number }; status: string; proposal?: ScoreParts; partlyRead?: boolean }

/** A box of the truth: `row` from 0, `column` from 1; `mustAsk`: why the reader should ask about it rather than read it. */
export interface TruthCell extends ScoreParts { row: number; column: number; mustAsk?: string[] }

export const VERDICTS = ['exact', 'partly (right parts)', 'WRONG', 'not-read', 'not-read (must ask)', 'absent'] as const;
export type Verdict = typeof VERDICTS[number];

export interface ChartScore {
  /** One verdict per truth box, in order */
  boxes: Verdict[];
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
  return { boxes, tally, outside };
}
