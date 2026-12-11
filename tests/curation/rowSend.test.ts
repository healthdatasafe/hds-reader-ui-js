import { describe, expect, it } from 'vitest';
import { rowSendDays } from '../../src/curation/ChartCheck';

// a row of the draft as hds-forms-js `chartDraftOf` gives it: each day its box's values, all open and dated
const pv = (state = 'open'): any => ({ state, item: { content: { status: 'clear', proposal: { time: 1700000000 } } } });
const day = (n: number): any => ({ day: n, events: [], relation: null, draft: { state: 'draft', ref: { candidateIds: [`c${n}`], notReadIds: [], askIds: [], stampIds: [] } } });
const row: any = { id: 'r1', row: 1, startDate: '2024-01-01', days: [day(1), day(2), day(3)] };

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
