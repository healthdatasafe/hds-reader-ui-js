import { describe, expect, it } from 'vitest';
import { rowSendDays, rowStampItems } from '../../src/curation/ChartCheck';

// a row of the draft as hds-forms-js `chartDraftOf` gives it: each day its box's values, all open and dated
const pv = (state = 'open'): any => ({ state, item: { content: { status: 'clear', proposal: { time: 1700000000 } } } });
const day = (n: number): any => ({ day: n, events: [], relation: null, draft: { state: 'draft', ref: { candidateIds: [`c${n}`], notReadIds: [], askIds: [], stampIds: [] } } });
const row: any = { id: 'r1', row: 1, startDate: '2024-01-01', days: [day(1), day(2), day(3)] };

describe('a row\'s stickers sent at once, apart from its codes (B-2026-12-15-3)', () => {
  const stampPv = (state = 'open', time: number | null = 1700000000): any => ({ state, item: { content: { grid: { row: 1, column: 1 }, status: 'check', proposal: { itemKey: 'fertility-cycles-chart-stamp', time } } } });
  const stampDay = (n: number): any => ({ day: n, events: [], relation: null, draft: { state: 'draft', ref: { candidateIds: [`c${n}`], notReadIds: [], askIds: [], stampIds: [`s${n}`] } } });
  const stamped: any = { id: 'r1', row: 1, startDate: '2024-01-01', days: [stampDay(1), stampDay(2), stampDay(3)] };
  it('offers each open sticker of a dated row, whatever its codes, never one changed, refused for good or undated', () => {
    const codesSent = new Map([['c1', pv('skipped')], ['c2', pv('skipped')], ['c3', pv()]]);
    const all = new Map<string, any>([...codesSent, ['s1', stampPv()], ['s2', stampPv()], ['s3', stampPv()]]);
    expect(rowStampItems(stamped, all, new Set())).toEqual([{ day: 1, id: 's1' }, { day: 2, id: 's2' }, { day: 3, id: 's3' }]);
    const some = new Map<string, any>([...codesSent, ['s1', stampPv('corrected')], ['s2', stampPv()], ['s3', stampPv('open', null)]]);
    expect(rowStampItems(stamped, some, new Set())).toEqual([{ day: 2, id: 's2' }]);
    expect(rowStampItems(stamped, all, new Set(['s2'])).map((x) => x.id)).toEqual(['s1', 's3']);
    expect(rowStampItems({ ...stamped, startDate: null }, all, new Set())).toEqual([]);
    expect(rowStampItems(row, all, new Set())).toEqual([]);
  });
});

describe('a row sent at once (perki 2026-12-10: "remove once processed")', () => {
  it('offers every day still open, then none once sent; a day refused for good is settled on its own', () => {
    const pvs = new Map([['c1', pv()], ['c2', pv()], ['c3', pv()]]);
    expect(rowSendDays(row, pvs, new Set())).toHaveLength(3);
    const sent = new Map([['c1', pv('skipped')], ['c2', pv('skipped')], ['c3', pv('skipped')]]);
    expect(rowSendDays(row, sent, new Set())).toHaveLength(0);
    const partly = new Map([['c1', pv('skipped')], ['c2', pv('skipped')], ['c3', pv()]]);
    expect(rowSendDays(row, partly, new Set(['c3']))).toHaveLength(0);
    expect(rowSendDays(row, pvs, new Set(['c2'])).map((d) => d.day)).toEqual([1, 3]);
  });
});
