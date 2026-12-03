import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act } from 'react';
import { settings } from 'hds-lib';
import { ProposedRowDays, cropView, proposedRowDays } from '../../src/curation/ProposedRowDays';
import { render, click } from '../render';

const box = (row: number): number[] => [10, row * 20, 4, 10];
const q = (row: number, state: 'open' | 'answered' = 'open', withBox = true): any => ({ code: 'which-row-date', state, item: { id: `q${row}`, content: { context: { grid: { row, column: 3 }, ...(withBox ? { anchor: { page: 1, bbox: box(row) } } : {}) } } } });
const days: Record<string, string> = { q1: '2025-01-29', q2: '2025-02-26', q3: '2025-03-27', q4: '2025-04-25' };
const base = { suggest: (x: any) => days[x.item.id], canChange: () => true, refused: () => false, pictureOf: () => 'chart.png', busy: false, lang: 'en' };
const saveButton = (root: ParentNode) => [...root.querySelectorAll('button')].find((b) => /^Save/.test(b.textContent ?? '')) as HTMLButtonElement | undefined;
const loadAll = (root: ParentNode) => act(() => { for (const img of root.querySelectorAll('img')) img.dispatchEvent(new Event('load')); });

beforeEach(() => { settings.setPreferredLocales(['en']); });

describe('proposed row days (R3: one act of hers, each row with its day and its box)', () => {
  it('lists open rows she may change whose pre-filled day is not refused, top-down', () => {
    const rows = [q(1, 'answered'), q(2), q(3), q(4), q(5)];
    const out = proposedRowDays(rows, { ...base, refused: (x) => x.item.id === 'q3', canChange: (x) => x.item.id !== 'q4' });
    expect(out.map((p) => [p.q.item.id, p.row, p.box, p.day])).toEqual([['q2', 2, 3, '2025-02-26']]);
  });
  it('frames a box with a box of context on each side, within the picture', () => {
    expect(cropView([40, 50, 4, 10])).toEqual({ x: 36, y: 48.5, w: 12, h: 13 });
    expect(cropView([1, 1, 4, 10])).toEqual({ x: 0, y: 0, w: 9, h: 12.5 });
    expect(cropView([98, 95, 4, 10])).toEqual({ x: 94, y: 93.5, w: 6, h: 6.5 });
  });
  it('shows nothing when no row is proposed', () => {
    const view = render(<ProposedRowDays {...base} rows={[q(1, 'answered')]} onSave={() => {}} />);
    expect(view.container.textContent).toBe('');
    view.unmount();
  });
  it('waits while a box loads; then saves the rows whose box is shown, as confirms of their day', () => {
    const onSave = vi.fn();
    const view = render(<ProposedRowDays {...base} rows={[q(1), q(2), q(3, 'open', false)]} onSave={onSave} />);
    expect(view.container.textContent).toContain('Row 1, box 3: January 29, 2025');
    expect(view.container.querySelectorAll('[role="img"]')).toHaveLength(2);
    expect(view.container.textContent).toContain('Box not shown: confirm this day on its row above.');
    expect(saveButton(view.container)).toBeUndefined();
    loadAll(view.container);
    const button = saveButton(view.container)!;
    expect(button.textContent).toBe('Save these 2 days');
    expect(button.disabled).toBe(false);
    click(button);
    expect(onSave.mock.calls[0][0].map((a: any) => [a.q.item.id, a.answer])).toEqual([
      ['q1', { action: 'confirm', time: Date.parse('2025-01-29T12:00:00Z') / 1000, timePrecision: 'day' }],
      ['q2', { action: 'confirm', time: Date.parse('2025-02-26T12:00:00Z') / 1000, timePrecision: 'day' }]
    ]);
    view.unmount();
  });
  it('leaves out a row whose picture failed to load, and has no button when no box can be shown', () => {
    const view = render(<ProposedRowDays {...base} rows={[q(1)]} onSave={() => {}} />);
    act(() => { view.container.querySelector('img')!.dispatchEvent(new Event('error')); });
    expect(view.container.textContent).toContain('Box not shown');
    expect(saveButton(view.container)).toBeUndefined();
    view.unmount();
  });
});
