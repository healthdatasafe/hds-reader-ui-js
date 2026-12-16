import { describe, expect, it } from 'vitest';
import type { DraftView } from 'hds-lib';
import { boxesOf, draftCellsOf, partsOfNotation, scoreChart, truthCellsOf, type DraftCell, type TruthCell } from '../../src/score';
import truth from '../../fixtures/practice-charts/truth.json';
import live from '../../fixtures/session/live-s-creighton-0003.json';
// HDS3's parity vectors (plan 128 h4-score-vectors, _macro a1da9123), as received. Synthetic.
import vectors from './vectors.json';

const viewOf = (values: unknown[]): DraftView => ({ documentId: 'd', values, questions: [], notices: [] }) as unknown as DraftView;
const mucus = (code: string, frequency?: string) => ({ itemKey: 'body-vulva-mucus-inspect', type: 'vulva-mucus-inspect/9d-vector', content: { vectors: {}, source: { key: 'creighton', sourceData: code, ...(frequency ? { annotations: { frequency } } : {}) } } });
const value = (id: string, row: number, column: number, proposal: unknown, extra: Record<string, unknown> = {}) => ({ candidateId: id, grid: { row, column }, anchor: { page: 1 }, proposal, status: 'check', state: 'open', ...extra });
const notRead = (id: string, row: number, column: number) => ({ candidateId: id, grid: { row, column }, anchor: { page: 1 }, status: 'unmapped', reason: 'not-read', state: 'open' });

describe('scoreChart: HDS3\'s parity vectors', () => {
  it('has all the cases', () => { expect(vectors.cases).toHaveLength(26); });
  it.each(vectors.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(scoreChart(c.draft as { cells: DraftCell[] }, c.truth as { cells: TruthCell[] })).toEqual(c.expected);
  });
});

describe('scoreChart: the intercourse mark, apart (set v3, HDS3\'s round 19 rule)', () => {
  const cell = (column: number, proposal: Record<string, unknown>, status = 'clear'): DraftCell => ({ grid: { row: 1, column }, status, proposal: proposal as any });
  it('scores each truth mark read, held, not read or absent, and an I read where the truth has none as WRONG; the four parts as before', () => {
    const truth = { cells: [
      { row: 0, column: 1, code: '2', intercourse: true },
      { row: 0, column: 2, code: '2', intercourse: true },
      { row: 0, column: 3, code: '2', intercourse: true },
      { row: 0, column: 4, code: '2', intercourse: true },
      { row: 0, column: 5, code: '2' }
    ] as TruthCell[] };
    const draft = { cells: [cell(1, { code: '2', intercourse: 'I' }), cell(2, { code: '2' }), { grid: { row: 1, column: 3 }, status: 'not-read' }, cell(5, { code: '2', intercourse: 'I' })] };
    const score = scoreChart(draft, truth);
    expect(score.boxes).toEqual(['exact', 'exact', 'not-read', 'absent', 'exact']);
    expect(score.intercourse?.tally).toEqual({ exact: 1, held: 1, 'not-read': 1, absent: 1, WRONG: 1 });
  });
  it('adds nothing to a chart with no mark', () => {
    expect('intercourse' in scoreChart({ cells: [cell(1, { code: '2' })] }, { cells: [{ row: 0, column: 1, code: '2' }] })).toBe(false);
  });
  it('reads the engine\'s intercourse part on a box, never into its code', () => {
    const view: any = { values: [
      { candidateId: 'a', grid: { row: 1, column: 1 }, status: 'clear', proposal: { itemKey: 'body-vulva-bleeding', content: 0.2 } },
      { candidateId: 'b', grid: { row: 1, column: 1 }, status: 'check', proposal: { itemKey: 'fertility-sexual-activity', content: 'unspecified' } }
    ] };
    expect(draftCellsOf(view)).toEqual([{ grid: { row: 1, column: 1 }, status: 'check', proposal: { bleeding: ['VL'], intercourse: 'I' } }]);
  });
});

describe('partsOfNotation', () => {
  it('splits a code as written', () => {
    expect(partsOfNotation('L 6C X1')).toEqual({ bleeding: ['L'], code: '6C', frequency: 'X1' });
    expect(partsOfNotation(' 10kl x2  P (Peak)')).toEqual({ code: '10KL', frequency: 'X2', peak: true });
    expect(partsOfNotation('2 AD I')).toEqual({ code: '2', frequency: 'AD' });
    expect(partsOfNotation('VL')).toEqual({ bleeding: ['VL'] });
    expect(partsOfNotation('')).toEqual({});
  });
});

describe('a session\'s draft and a truth chart as boxes', () => {
  const view = viewOf([
    value('b', 1, 1, { itemKey: 'body-vulva-bleeding', content: 0.35 }), value('m', 1, 1, mucus('6C', 'X1')),
    value('p', 1, 2, mucus('10KL', 'X2')), notRead('pn', 1, 2),
    notRead('n', 1, 3),
    value('r', 1, 4, mucus('8C', 'X2'), { state: 'replaced' }), value('r2', 1, 4, mucus('8C', 'X1'), { replaces: 'r' }),
    value('k', 1, 5, { itemKey: 'fertility-cycles-peak-day', content: null }),
    value('two', 1, 6, mucus('4', 'X1'), { anchor: { page: 2 } })
  ]);

  it('groups a draft\'s values by box', () => {
    expect(draftCellsOf(view)).toEqual([
      { grid: { row: 1, column: 1 }, status: 'check', proposal: { bleeding: ['L'], code: '6C', frequency: 'X1' } },
      { grid: { row: 1, column: 2 }, status: 'check', proposal: { code: '10KL', frequency: 'X2' }, partlyRead: true },
      { grid: { row: 1, column: 3 }, status: 'not-read' },
      { grid: { row: 1, column: 4 }, status: 'check', proposal: { code: '8C', frequency: 'X1' } },
      { grid: { row: 1, column: 5 }, status: 'check', proposal: { peak: true } }
    ]);
    // another page is another chart
    expect(boxesOf(view, 2).map((b) => b.column)).toEqual([6]);
    expect(draftCellsOf(null)).toEqual([]);
  });

  it('leaves out a box outside the photo (0.28.0, data-model 4.93.0): no box, so a truth box there scores absent', () => {
    const outside = viewOf([value('b', 1, 1, { itemKey: 'body-vulva-bleeding', content: 0.35 }), { candidateId: 'v', grid: { row: 1, column: 2 }, anchor: { page: 1 }, printed: { label: '2' }, status: 'unmapped', reason: 'not-visible', state: 'open' }]);
    expect(boxesOf(outside).map((b) => b.column)).toEqual([1]);
    expect(scoreChart({ cells: draftCellsOf(outside) }, { cells: [{ row: 0, column: 2, code: '2' }] }).boxes).toEqual(['absent']);
  });

  it('scores a draft against a truth chart, its empty boxes left out', () => {
    const cells = truthCellsOf({ rows: [{ row: 1, days: [
      { cycleDay: 1, raw: 'L 6C X1' }, { cycleDay: 2, raw: '10KL X2 P' }, { cycleDay: 3, raw: '2 X2', mustAsk: ['overwritten'] },
      { cycleDay: 4, raw: '8C X2' }, { cycleDay: 5, raw: '' }, { cycleDay: 7, raw: '2W X3' }
    ] }] });
    expect(cells[2]).toEqual({ row: 0, column: 3, code: '2', frequency: 'X2', mustAsk: ['overwritten'] });
    expect(scoreChart({ cells: draftCellsOf(view) }, { cells })).toEqual({
      boxes: ['exact', 'partly (right parts)', 'not-read (must ask)', 'WRONG', 'absent'],
      tally: { exact: 1, 'partly (right parts)': 1, 'not-read (must ask)': 1, WRONG: 1, absent: 1 },
      outside: [{ row: 1, column: 5 }]
    });
  });

  it('reads the live recording\'s draft and every practice truth', () => {
    const draft = live.entries.map((e: any) => e.responseJson?.results).filter((r: any) => r?.values?.length > 0).at(-1) as unknown as DraftView;
    const cells = draftCellsOf(draft);
    expect(cells).toHaveLength(91);
    expect(cells.filter((c) => c.status === 'not-read')).toHaveLength(9);
    expect(cells.every((c) => c.status === 'not-read' || (c.proposal != null && JSON.stringify(c.proposal) !== '{}' && c.proposal.code !== '?'))).toBe(true);
    expect(truth).toHaveLength(20);
    for (const chart of truth) {
      const t = truthCellsOf(chart);
      expect(t.length).toBeGreaterThan(0);
      // a draft holding exactly the truth scores exact everywhere
      const same: DraftCell[] = t.map(({ row, column, ...proposal }) => ({ grid: { row: row + 1, column }, status: 'check', proposal }));
      expect(scoreChart({ cells: same }, { cells: t })).toMatchObject({ tally: { exact: t.length }, outside: [] });
    }
  });
});
