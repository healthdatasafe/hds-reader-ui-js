import { describe, it, expect } from 'vitest';
import { readerSession } from 'hds-lib';
import { deducedRowDay, draftSpan, rowAboveDated, rowEnd } from '../../src/curation/rowDates';
import * as curation from '../../src/curation';
import { fixture } from '../session/helpers';

// a dated grid as the Reader's conversation shows it: row questions on the marked box (column 1), values by box
const at = (day: string) => Date.parse(`${day}T12:00:00Z`) / 1000;
const q = (row: number, state: 'open' | 'answered', day?: string): any => ({ code: 'which-row-date', state, item: { id: `q${row}`, created: 1, modified: 1, content: { context: { anchor: { attachmentId: 'a', page: 1 }, grid: { row, column: 1 } } } }, answer: day == null ? undefined : { created: 2, content: { inReplyTo: `q${row}`, action: 'confirm', time: at(day), timePrecision: 'day' } } });
/** A conversation as hds-lib reads it: its questions, their answers, the values. */
const convOf = (questions: any[], proposedValues: any[]): any => ({ questions, answers: questions.flatMap((x) => (x.answer == null ? [] : [x.answer])), proposedValues });
const pv = (row: number, column: number, notRead = false): any => ({ candidateId: `c${row}-${column}`, state: 'open', item: { created: 1, content: { anchor: { attachmentId: 'a', page: 1 }, grid: { row, column }, ...(notRead ? { status: 'unmapped', reason: 'not-read' } : {}) } } });
const boxes = (row: number, n: number, lastNotRead = false) => Array.from({ length: n }, (_, i) => pv(row, i + 1, lastNotRead && i === n - 1));
const TODAY = '2026-12-01';

describe('row days pre-filled from the row above', () => {
  it('pre-fills row 2 the day after the last box of row 1, then row 3 from row 2', () => {
    const rows = [q(1, 'answered', '2024-08-14'), q(2, 'open'), q(3, 'open')];
    const conv: any = convOf(rows, [...boxes(1, 28), ...boxes(2, 31), ...boxes(3, 30)]);
    expect(deducedRowDay(conv, rows[1], TODAY)).toBe('2024-09-11');
    rows[1] = q(2, 'answered', '2024-09-11');
    expect(deducedRowDay(convOf(rows, conv.proposedValues), rows[2], TODAY)).toBe('2024-10-12');
  });
  it('none for a skipped row (HDS sets it aside), nor a day after today', () => {
    const rows = [q(1, 'answered', '2024-08-14'), { ...q(2, 'open'), state: 'skipped' }];
    expect(deducedRowDay(convOf(rows, [...boxes(1, 28), ...boxes(2, 31)]), rows[1], TODAY)).toBeNull();
    const late = [q(1, 'answered', '2026-11-20'), q(2, 'open')];
    expect(deducedRowDay(convOf(late, [...boxes(1, 28), ...boxes(2, 31)]), late[1], TODAY)).toBeNull();
    expect(deducedRowDay(convOf(late, [...boxes(1, 28), ...boxes(2, 31)]), late[1], '9999-12-31')).toBe('2026-12-18');
  });
  it('does not guess when the last box of the row above was not read', () => {
    const rows = [q(1, 'answered', '2024-08-14'), q(2, 'open')];
    expect(deducedRowDay(convOf(rows, boxes(1, 28, true)), rows[1], TODAY)).toBeNull();
  });
  it('offers the new day for an answered row whose row above changed', () => {
    const rows = [q(1, 'answered', '2024-08-14'), q(2, 'answered', '2026-11-29')];
    expect(deducedRowDay(convOf(rows, [...boxes(1, 28), ...boxes(2, 31)]), rows[1], '9999-12-31')).toBe('2024-09-11');
  });
  it('never dates a row by itself: no auto-dating helper (data-model 4.73.0 R3)', () => {
    expect('nextDeducedRow' in curation).toBe(false);
  });
  it('knows where a row would end and whether the row above is dated (HDS refuses a row running past today)', () => {
    const rows = [q(1, 'answered', '2024-08-14'), q(2, 'open')];
    const conv: any = convOf(rows, [...boxes(1, 28), ...boxes(2, 31)]);
    expect(rowEnd(conv, rows[1], '2024-09-11')).toBe('2024-10-11');
    expect(rowEnd(conv, rows[1], '2026-11-29')).toBe('2026-12-29');
    expect(rowAboveDated(conv, rows[1])).toBe(true);
    expect(rowAboveDated(conv, rows[0])).toBe(false);
  });
  it('gives the days the dated rows cover, for the title', () => {
    const conv: any = { questions: [q(1, 'answered', '2024-08-14'), q(2, 'answered', '2024-09-11'), q(3, 'open')], proposedValues: [...boxes(1, 28), ...boxes(2, 31)] };
    expect(draftSpan(conv)).toEqual({ from: '2024-08-14', to: '2024-10-11' });
    expect(draftSpan({ questions: [q(1, 'open')], proposedValues: [] } as any)).toBeNull();
  });
});

describe('rows whose question carries no answer (a Reader session)', () => {
  const plus = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
  const dated = (row: number, n: number, start: string) => Array.from({ length: n }, (_, i) => ({ ...pv(row, i + 1), item: { created: 1, content: { anchor: { attachmentId: 'a', page: 1 }, grid: { row, column: i + 1 }, proposal: { itemKey: 'body-vulva-bleeding', type: 'ratio/proportion', content: 0.5, time: at(plus(start, i)) } } } }));

  it('take the span from the dated values', () => {
    const answered = fixture('chart-row-date').entries.find((e) => e.seq === 7)!.responseJson as any;
    const conv = readerSession.toDocumentConversation(answered.results, 'doc-1');
    expect(conv.questions[0].answer).toBeNull();
    expect(draftSpan(conv)).toEqual({ from: '2026-01-05', to: '2026-01-08' });
  });
  it('keep the answered day when the question carries one, whatever the values say', () => {
    const rows = [q(1, 'answered', '2024-08-14')];
    expect(draftSpan(convOf(rows, dated(1, 28, '2025-03-01')))).toEqual({ from: '2024-08-14', to: '2024-09-10' });
  });
});
