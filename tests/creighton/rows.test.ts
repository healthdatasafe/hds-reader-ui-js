import { describe, it, expect } from 'vitest';
import { noonOf } from '../../src/creighton/load';
import { chartOf, summarize } from '../../src/creighton/rows';

const tz = 'America/Sao_Paulo';
let n = 0;
const ev = (date: string, stream: string, content: any = null, key?: string) => ({ id: `e${n++}`, time: noonOf(date, tz), streamIds: [stream], content, clientData: key == null ? undefined : { sourceKey: `t:document:d1:${key}` } });
const mucus = (date: string, code: string, key?: string, f = 'X1') => ev(date, 'body-vulva-mucus-inspect', { vectors: {}, source: { key: 'creighton', sourceData: code, annotations: { frequency: f } } }, key);
const bleed = (date: string, v: number, key?: string) => ev(date, 'body-vulva-bleeding', v, key);
const peak = (date: string, key?: string) => ev(date, 'fertility-cycles-peak-day', null, key);
const shape = (events: any[]) => chartOf(events, tz).rows.map((r, i) => [r.startDate, r.basis, chartOf(events, tz).model.cycles[i].days.length]);
const daysOf = (events: any[]) => chartOf(events, tz).model.cycles[0].days;

describe('rows of a chart', () => {
  it('begin where the paper rows begin, even when their first days are empty', () => {
    expect(shape([bleed('2024-03-03', 0.75, '1-3-b'), mucus('2024-03-05', '6C', '1-5-m'), bleed('2024-03-29', 0.55, '2-1-b')])).toEqual([['2024-03-01', 'charted', 5], ['2024-03-29', 'charted', 1]]);
  });
  it('begin at a recorded cycle start, never at bleeding alone', () => {
    expect(shape([bleed('2024-03-01', 0.75), mucus('2024-03-10', '6C'), bleed('2024-03-29', 0.75)])).toEqual([['2024-03-01', 'other', 29]]);
    expect(shape([bleed('2024-03-01', 0.75), ev('2024-03-29', 'fertility-cycles-start'), bleed('2024-03-29', 0.75)])).toEqual([['2024-03-01', 'other', 1], ['2024-03-29', 'recorded', 1]]);
  });
  it('never run on for ever', () => {
    const { rows } = chartOf([mucus('2024-01-01', '2', '1-1-m'), mucus('2024-06-01', '2')], tz);
    expect(rows.map((r) => [r.startDate, r.endDate, r.basis])).toEqual([['2024-01-01', '2024-01-01', 'charted'], ['2024-06-01', '2024-06-01', 'other']]);
  });
  it('are the tables of the chart, each ended and on no day twice', () => {
    const { rows, model } = chartOf([bleed('2024-03-03', 0.75, '1-3-b'), mucus('2024-03-28', '2', '1-28-m'), bleed('2024-03-29', 0.55, '2-1-b')], tz);
    expect(model.cycles.map((c) => [c.startDate, c.endDate, c.open])).toEqual(rows.map((r) => [r.startDate, r.endDate, false]));
    expect(model.unplaced).toEqual([]);
  });
  it('put each observation on its own day, with its code and letters', () => {
    const days = daysOf([bleed('2024-03-01', 0.75, '1-1-b'), bleed('2024-03-02', 0.2, '1-2-b'), mucus('2024-03-02', '6C', '1-2-m', 'X2'), ev('2024-03-03', 'body-vulva-bleeding-browndark', null, '1-3-b'), mucus('2024-03-03', '6B', '1-3-m'), bleed('2024-03-04', 0.08)]);
    expect(days.map((d) => [d.date, d.code, d.bleeding.map((b) => b.letter)])).toEqual([['2024-03-01', undefined, ['H']], ['2024-03-02', { code: '6C', frequency: 'X2' }, ['VL']], ['2024-03-03', { code: '6B', frequency: 'X1' }, ['B']], ['2024-03-04', undefined, [undefined]]]);
  });
  it('draw a Peak only where one was recorded, and count from it', () => {
    const days = ['2024-03-01', '2024-03-02', '2024-03-03', '2024-03-04'];
    const events = [mucus(days[0], '10KL', '1-1-m'), mucus(days[1], '2', '1-2-m'), mucus(days[2], '2', '1-3-m'), mucus(days[3], '2', '1-4-m')];
    expect(daysOf(events).some((d) => d.peak != null || d.count != null)).toBe(false);
    expect(daysOf([...events, peak(days[0], '1-1-p')]).map((d) => [d.peak, d.count])).toEqual([['recorded', undefined], [undefined, 1], [undefined, 2], [undefined, 3]]);
  });
  it('say that an observation is in another method, and never turn it into a code', () => {
    const [day] = daysOf([ev('2024-03-01', 'body-vulva-mucus-inspect', { vectors: { a: 1 }, source: { key: 'billings', sourceData: '8CK' } })]);
    expect([day.code, day.otherCodes, day.otherMethods]).toEqual([undefined, [], ['billings']]);
  });
  it('leave out what is trashed or elsewhere, and draw an empty day as empty', () => {
    expect(chartOf([{ ...bleed('2024-03-01', 0.75), trashed: true }, ev('2024-03-01', 'symptom', 1)], tz)).toMatchObject({ rows: [], model: { cycles: [], unplaced: [] } });
    expect(daysOf([bleed('2024-03-01', 0.75, '1-1-b'), bleed('2024-03-03', 0.75, '1-3-b')])[1].input).toBeUndefined();
  });
  it('say what is on no day: a month, a prediction, after today', () => {
    const { rows, model } = chartOf([bleed('2024-03-01', 0.75, '1-1-b'), { ...bleed('2024-02-01', 0.75), clientData: { hdsTimePrecision: 'month' } }, { ...bleed('2024-03-02', 0.75), clientData: { hdsBasis: 'predicted' } }, bleed('2024-03-09', 0.75)], tz, '2024-03-05');
    expect(rows).toEqual([{ startDate: '2024-03-01', endDate: '2024-03-01', basis: 'charted' }]);
    expect(model.unplaced.map((u) => u.reason).sort()).toEqual(['after-today', 'no-day', 'predicted']);
  });
  it('show the stamp as charted in place of the drawn one, the last word when there are two', () => {
    const stamp = (date: string, name: string, method = 'creighton', modified = 1) => ({ ...ev(date, 'fertility-cycles-chart-stamp', { method, stamp: name }, '1-1-s'), type: 'fertility/chart-stamp-v1', modified });
    const day = (...events: any[]) => daysOf(events)[0];
    const drawn = day(mucus('2024-03-01', '2', '1-1-m'));
    const yellow = day(mucus('2024-03-01', '2', '1-1-m'), stamp('2024-03-01', 'yellow-baby'));
    expect([drawn.stamp, yellow.stamp?.id, yellow.input?.baby, yellow.code?.code]).toEqual([undefined, 'yellow-baby', true, '2']);
    expect(yellow.input?.fill).not.toBe(drawn.input?.fill);
    expect(day(stamp('2024-03-01', 'yellow', 'creighton', 5), stamp('2024-03-01', 'green', 'creighton', 2)).stamp?.id).toBe('yellow');
    expect(day(bleed('2024-03-01', 0.75), stamp('2024-03-01', 'red')).input?.baby).toBeUndefined();
    expect(day(stamp('2024-03-01', 'green')).input).toBeDefined();
    // one that is not ours to draw changes nothing
    for (const s of [stamp('2024-03-01', 'blue'), stamp('2024-03-01', 'yellow', 'billings')]) {
      const other = day(mucus('2024-03-01', '2', '1-1-m'), s);
      expect([other.stamp, other.input]).toEqual([undefined, drawn.input]);
    }
    expect(summarize([stamp('2024-03-01', 'green')], tz)).toEqual({ rows: 1, days: 1 });
  });
  it('begin where the paper rows begin for values saved from a Reader check (hdsSourceGrid beside hdsSourceAnchor, no sourceKey)', () => {
    const saved = (date: string, row: number, column: number, anchor = true) => ({ ...bleed(date, 0.55), clientData: { hdsSourceGrid: { row, column }, ...(anchor ? { hdsSourceAnchor: { attachmentId: 'att-1', page: 1, bbox: [0, 0, 1, 1] } } : {}) } });
    const events = [saved('2024-03-01', 1, 1), saved('2024-03-05', 1, 5), saved('2024-03-10', 1, 10), saved('2024-03-11', 2, 1), saved('2024-03-13', 2, 3)];
    expect(chartOf(events, tz).rows.map((r) => [r.startDate, r.endDate, r.basis])).toEqual([['2024-03-01', '2024-03-10', 'charted'], ['2024-03-11', '2024-03-13', 'charted']]);
    // without the anchor the grid is not read: the days run on in one row
    const bare = [saved('2024-03-01', 1, 1, false), saved('2024-03-10', 1, 10, false), saved('2024-03-11', 2, 1, false)];
    expect(chartOf(bare, tz).rows.map((r) => [r.startDate, r.endDate, r.basis])).toEqual([['2024-03-01', '2024-03-11', 'other']]);
  });
  it('are counted without the empty days', () => {
    expect(summarize([bleed('2024-03-01', 0.75, '1-1-b'), bleed('2024-03-04', 0.75, '1-4-b'), bleed('2024-03-29', 0.75, '2-1-b')], tz)).toEqual({ rows: 2, days: 3 });
  });
});
