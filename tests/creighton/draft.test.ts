import { describe, it, expect, vi } from 'vitest';
import { dateOf, readCell, readRow, rowProblem, validDate, type Codes, type Row } from '../../src/creighton/draft';
import { restoreChart } from '../../src/creighton/chartDraft';
import { toValues, type Model } from '../../src/creighton/mapping';

const codes: Codes = { known: new Set(['0', '2', '4', '2W', '6C', '8CK', '10KL', '10WL', '6B', '6']), offered: new Set(['0', '2', '4', '2W', '6C', '8CK', '10KL', '10WL', '6B']) };
// HDS's forms write an item's value as its content, a checkbox item (activity/plain) with none (hds-forms-js formDataToActions)
const write: Model['write'] = (values) => Object.entries(values).filter(([, v]) => v != null && v !== false).map(([k, v]) => ({ key: k, streamIds: [k], type: `t/${k}`, content: v === true ? null : v }));
const model: Model = {
  codes,
  mucus: async (code) => ({ content: { vectors: { v: 1 }, source: { key: 'creighton', sourceData: code } } }),
  write
};
const today = '2024-12-31';
const row = (texts: string[], o: Partial<Row> = {}): Row => ({ row: 1, startDate: '2024-06-01', texts, confirmed: [], validated: true, ...o });
const status = (texts: string[], o: Partial<Row> = {}) => readRow(row(texts, o), codes).map((c) => c.status);

describe('a day as the paper shows it', () => {
  it('reads code, frequency, bleeding, peak and intercourse, in any order and case', () => {
    expect(readCell('p vl 6c x2 i', codes)).toEqual({ printed: { raw: 'p vl 6c x2 i', code: '6C', frequency: 'X2', bleeding: ['VL'], peak: true, intercourse: true, other: [] }, reasons: [] });
    expect(readCell('H', codes).reasons).toEqual([]);
    expect(readCell('10KL AD', codes).printed).toMatchObject({ code: '10KL', frequency: 'AD' });
  });
  it('takes a bare number as a code, never as a count', () => {
    expect(readCell('2 x1', codes).printed.code).toBe('2');
  });
  it.each([
    ['9ZZ X1', 'code-not-offered'], ['6 X1', 'code-not-enterable'], ['8CK 6C X1', 'two-codes'], ['8CK', 'frequency-missing'], ['8CK X4', 'frequency-invalid'], ['8CK X1 X2', 'frequency-invalid'], ['X1', 'frequency-invalid'],
    ['L', 'bleeding-without-code'], ['VL', 'bleeding-without-code'], ['B', 'bleeding-without-code'], ['H 8CK X1', 'bleeding-combination'], ['H M', 'bleeding-combination'], ['8CK X1 ?', 'other-text'], ['8C K X1', 'code-not-offered']
  ])('%s is a question, not a value', (text, reason) => {
    expect(readCell(text, codes).reasons).toContain(reason);
    expect(status([text])).toEqual(['check']);
  });
  it('never takes an empty day for a dry one', () => {
    expect(status(['', '  ', '0 X1'])).toEqual(['empty', 'empty', 'clear']);
  });
  it('lets a person settle a missing frequency, and nothing else', () => {
    expect(status(['8CK'], { confirmed: [1] })).toEqual(['clear']);
    for (const t of ['9ZZ X1', '8CK 6C X1', 'L', '8CK ?', 'H 8CK X1']) expect(status([t], { confirmed: [1] }), t).toEqual(['check']);
  });
  it('asks when a cycle shows two peaks', () => {
    expect(status(['8CK X1 P', '10KL X1 P'], { confirmed: [1, 2] })).toEqual(['check', 'check']);
  });
});

describe('a row', () => {
  it('has a real first date, asked, never in the future', () => {
    expect(['2024-02-29', '1999-12-31'].every((d) => validDate(d, today))).toBe(true);
    expect(['2023-02-29', '2024-13-01', '01/06/2024', '', '2025-01-01', '0202-01-01'].some((d) => validDate(d, today))).toBe(false);
    expect([dateOf('2024-02-28', 2), dateOf('2024-12-30', 3)]).toEqual(['2024-02-29', '2025-01-01']);
  });
  it('is settled only when every day of it is', () => {
    const p = (r: Row, others: Row[] = []) => rowProblem(r, codes, others, today);
    expect(p(row(['H', '8CK X1']))).toBeNull();
    expect(p(row(['H'], { startDate: '' }))).toBe('no-date');
    expect(p(row(['', '']))).toBe('nothing');
    expect(p(row(['H', '8CK ?']))).toBe('doubt');
    expect(p(row(['', '', 'H'], { startDate: '2024-12-30' }))).toBe('future');
    expect(p(row(['H']), [row(['H'], { row: 2, startDate: '2024-06-01' })])).toBe('overlap');
    expect(p(row(['H']), [row(['', 'H'], { row: 2, startDate: '2024-06-01' })])).toBeNull();
  });
});

describe('a stamp', () => {
  it('belongs to the day: a day with a stamp and no text is not empty, and nothing is asked about its colour', () => {
    expect(status(['', '2 X1', ''], { stamps: ['yellow', 'red'] })).toEqual(['clear', 'clear', 'empty']);
    expect(rowProblem(row([''], { stamps: ['red'] }), codes, [], today)).toBeNull();
    expect(rowProblem(row([''], { stamps: ['red'] }), codes, [row(['H'], { row: 2 })], today)).toBe('overlap');
  });
  it('is written as charted, whatever the code says; one HDS has no name for is counted and left', async () => {
    const { values, keptAside } = await toValues([row(['2 X1', '', '2 X1'], { stamps: ['yellow-baby', 'red', 'other'] })], model, today);
    const stamps = values.filter((v) => v.key.endsWith('chart-stamp'));
    expect(stamps.map((v) => [v.key, v.date, v.type, v.content])).toEqual([
      ['1-1-fertility-cycles-chart-stamp', '2024-06-01', 't/fertility-cycles-chart-stamp', { method: 'creighton', stamp: 'yellow-baby' }],
      ['1-2-fertility-cycles-chart-stamp', '2024-06-02', 't/fertility-cycles-chart-stamp', { method: 'creighton', stamp: 'red' }]
    ]);
    expect([values.length, keptAside]).toEqual([4, 1]);
  });
  it('is never worked out from a code', async () => {
    expect((await toValues([row(['H', '8CK X1', '2 X1'])], model, today)).values.some((v) => v.key.endsWith('chart-stamp'))).toBe(false);
  });
  it('is kept with the draft, and only if it is one', () => {
    const kept = { rows: [{ row: 1, startDate: '2024-06-01', texts: ['H'], stamps: ['red'], confirmed: [], validated: true }] };
    expect(restoreChart(kept)?.rows[0]).toMatchObject({ stamps: ['red'], validated: false });
    expect(restoreChart({ rows: [{ ...kept.rows[0], stamps: ['purple'] }] })).toBeNull();
  });
});

describe('what is written', () => {
  it('is each validated value on its own day, with the code as charted', async () => {
    const { values, keptAside } = await toValues([row(['H', 'VL 6C X2 I', '', '10KL AD P'])], model, today);
    expect(values.map((x) => [x.key, x.date, x.content])).toEqual([
      ['1-1-body-vulva-bleeding', '2024-06-01', 0.75],
      ['1-2-body-vulva-mucus-inspect', '2024-06-02', { vectors: { v: 1 }, source: { key: 'creighton', sourceData: '6C', annotations: { frequency: 'X2' } } }],
      ['1-2-body-vulva-bleeding', '2024-06-02', 0.2],
      ['1-2-fertility-sexual-activity', '2024-06-02', 'unspecified'],
      ['1-4-body-vulva-mucus-inspect', '2024-06-04', { vectors: { v: 1 }, source: { key: 'creighton', sourceData: '10KL', annotations: { frequency: 'AD' } } }],
      ['1-4-fertility-cycles-peak-day', '2024-06-04', null]
    ]);
    // the intercourse mark is written (sexual activity, protection not stated; plan 128 D118), nothing kept aside
    expect(keptAside).toBe(0);
    // the box of the paper's grid it was typed from, as HDS writes it for a read chart (hdsSourceGrid)
    expect(values.map((x) => x.grid)).toEqual([{ row: 1, column: 1 }, { row: 1, column: 2 }, { row: 1, column: 2 }, { row: 1, column: 2 }, { row: 1, column: 4 }, { row: 1, column: 4 }]);
  });
  it('writes every bleeding letter to the item the HDS notation names', async () => {
    const { values } = await toValues([row(['H', 'M', 'L 6C X1', 'VL 6C X1', 'B 6C X1'])], model, today);
    expect(values.filter((x) => /bleeding/.test(x.key)).map((x) => [x.streamIds[0], x.content])).toEqual([['body-vulva-bleeding', 0.75], ['body-vulva-bleeding', 0.55], ['body-vulva-bleeding', 0.35], ['body-vulva-bleeding', 0.2], ['body-vulva-bleeding-browndark', null]]);
  });
  it('never includes a cycle start (OQ-07), nor an unvalidated row', async () => {
    const { values } = await toValues([row(['H', 'M']), row(['H'], { row: 2, startDate: '2024-07-01', validated: false })], model, today);
    expect(values).toHaveLength(2);
    expect(values.some((x) => /cycles-start/.test(x.key) || x.streamIds.includes('fertility-cycles-start'))).toBe(false);
  });
  it('refuses a row marked validated that is not settled', async () => {
    for (const r of [row(['8CK ?']), row(['H'], { startDate: '' }), row(['H P', '8CK X1 P'])]) await expect(toValues([r], model, today)).rejects.toThrow('not settled');
  });
});

describe('a draft kept earlier', () => {
  it('comes back as typed, with nothing counted as checked', () => {
    const kept = { rows: [row(['H', '8CK'], { confirmed: [2] })] };
    expect(restoreChart(JSON.parse(JSON.stringify(kept)))).toEqual({ rows: [{ ...kept.rows[0], validated: false }] });
  });
  it.each([[null], [undefined], ['x'], [{}], [{ rows: [] }], [{ rows: [{}] }], [{ rows: [row(['a'.repeat(41)])] }], [{ rows: [row(Array(61).fill(''))] }], [{ rows: [row(['H'], { row: 2 })] }], [{ rows: [{ ...row(['H']), texts: [1] }] }]])('is ignored when it is not one: %j', (x) => {
    expect(restoreChart(x)).toBeNull();
  });
});

describe('a day entered with HDS\'s notation picker', () => {
  const record = { 'body-vulva-mucus-inspect': { vectors: { v: 2 }, source: { key: 'creighton', sourceData: '0' } }, 'body-vulva-bleeding': 0.2 };
  it('is HDS\'s record: written as the picker gave it, never converted again from its text', async () => {
    const mucus = vi.fn(model.mucus);
    const { values } = await toValues([row(['VL 0 P'], { records: [record] })], { ...model, mucus }, today);
    expect(values.map((x) => [x.key, x.content])).toEqual([['1-1-body-vulva-mucus-inspect', record['body-vulva-mucus-inspect']], ['1-1-body-vulva-bleeding', 0.2], ['1-1-fertility-cycles-peak-day', null]]);
    expect(mucus).not.toHaveBeenCalled();
    expect(status(['VL 0'], { records: [record] })).toEqual(['clear']);
  });
  it('asks no frequency with a code the method says has none (notFor), but keeps one the paper carries (0.30.0, B-2026-12-21-2)', async () => {
    const bare: Codes = { ...codes, bare: new Set(['0']) };
    expect(readCell('0', bare).reasons).toEqual([]);
    expect(readCell('0', codes).reasons).toEqual(['frequency-missing']);
    expect(readCell('0 X1', bare).reasons).toEqual([]);
    const { values } = await toValues([row(['0 X1'])], { ...model, codes: bare }, today);
    expect(values[0].content.source).toEqual({ key: 'creighton', sourceData: '0', annotations: { frequency: 'X1' } });
    const alone = await toValues([row(['0'])], { ...model, codes: bare }, today);
    expect(alone.values[0].content.source).toEqual({ key: 'creighton', sourceData: '0' });
  });
  it('is trusted only while it says what its text says; otherwise the text is read', async () => {
    const altered = { ...record, 'body-vulva-mucus-inspect': { vectors: { v: 2 }, source: { key: 'creighton', sourceData: '10KL' } } };
    const { values } = await toValues([row(['VL 0 X1'], { records: [altered] })], model, today);
    expect(values[0].content).toEqual({ vectors: { v: 1 }, source: { key: 'creighton', sourceData: '0', annotations: { frequency: 'X1' } } });
    expect(status(['L'], { records: [{ 'body-vulva-bleeding': 0.75 }] })).toEqual(['check']);
    // a brown bleeding the text does not show: the record goes, and "0" read from the text asks its frequency again
    expect(status(['VL 0'], { records: [{ ...record, 'body-vulva-bleeding-browndark': true }] })).toEqual(['check']);
    expect(readRow(row(['VL 0'], { records: [{ ...record, 'body-vulva-bleeding-browndark': true }] }), codes)[0].record).toBeUndefined();
  });
  it('is kept with the draft, and only if it holds the notation\'s items', () => {
    const kept = { rows: [{ ...row(['VL 0']), records: [record] }] };
    expect(restoreChart(JSON.parse(JSON.stringify(kept)))?.rows[0].records).toEqual([record]);
    expect(restoreChart({ rows: [{ ...kept.rows[0], records: [{ 'body-weight': 60 }] }] })).toBeNull();
    expect(restoreChart({ rows: [{ ...kept.rows[0], records: [{ 'fertility-cycles-start': true }] }] })).toBeNull();
    expect(restoreChart({ rows: [{ ...kept.rows[0], records: ['x'] }] })).toBeNull();
  });
});
