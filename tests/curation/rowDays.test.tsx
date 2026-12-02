import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act } from 'react';
import { readerSession, settings } from 'hds-lib';
import { RowDays } from '../../src/curation/RowDays';
import { datedRowDays } from '../../src/curation/rowDates';
import { render, click, byLabel } from '../render';
import { fixture } from '../session/helpers';

const at = (day: string) => Date.parse(`${day}T12:00:00Z`) / 1000;
const q = (row: number, state: 'open' | 'answered', day?: string): any => ({ code: 'which-row-date', state, item: { id: `q${row}`, content: { context: { grid: { row, column: 1 } } } }, answer: day == null ? undefined : { content: { action: 'confirm', time: at(day) } } });
const base = { busy: false, focusedId: null, onFocus: () => {}, canChange: () => true, lang: 'en' };
const buttonText = (root: ParentNode, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text) ?? null;

beforeEach(() => { settings.setPreferredLocales(['en']); });

describe('the row days', () => {
  it('show an answered day, "(auto)" when the host says it was deduced, and a pencil to change it', () => {
    const view = render(<RowDays {...base} rows={[q(1, 'answered', '2024-08-14')]} suggest={() => null} isAuto={() => true} onAnswer={() => {}} />);
    expect(view.container.textContent).toContain('Row 1 day: August 14, 2024(auto)');
    click(byLabel(view.container, "Change row 1's day"));
    expect((view.container.querySelector('input[type="date"]') as HTMLInputElement).value).toBe('2024-08-14');
    click(buttonText(view.container, 'Cancel'));
    expect(view.container.querySelector('input')).toBeNull();
    view.unmount();
  });
  it('answer as HDS\'s QuestionCard does: the suggested day at noon UTC, or a skip', () => {
    const onAnswer = vi.fn();
    const rows = [q(2, 'open')];
    const view = render(<RowDays {...base} rows={rows} suggest={() => '2024-09-11'} onAnswer={onAnswer} />);
    click(buttonText(view.container, 'Confirm'));
    expect(onAnswer).toHaveBeenLastCalledWith(rows[0], { action: 'confirm', time: at('2024-09-11'), timePrecision: 'day' });
    click(buttonText(view.container, 'Skip'));
    expect(onAnswer).toHaveBeenLastCalledWith(rows[0], { action: 'skip' });
    view.unmount();
  });
  it('say what the host refuses or hints, and keep the save button off on a refusal', () => {
    const view = render(<RowDays {...base} rows={[q(2, 'open')]} suggest={() => '2024-09-11'} refuse={() => 'refused'} hint={() => 'hinted'} onAnswer={() => {}} />);
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('refused');
    expect(view.container.textContent).not.toContain('hinted');
    expect((buttonText(view.container, 'Confirm') as HTMLButtonElement).disabled).toBe(true);
    view.unmount();
  });
  it('label the save button "Confirm" on the suggested day, "OK" on a typed day or without a suggestion', () => {
    const onAnswer = vi.fn();
    const rows = [q(2, 'open')];
    const view = render(<RowDays {...base} rows={rows} suggest={() => '2024-09-11'} onAnswer={onAnswer} />);
    expect(buttonText(view.container, 'Confirm')).not.toBeNull();
    const input = view.container.querySelector('input[type="date"]') as HTMLInputElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '2024-09-12');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(buttonText(view.container, 'Confirm')).toBeNull();
    click(buttonText(view.container, 'OK'));
    expect(onAnswer).toHaveBeenLastCalledWith(rows[0], { action: 'confirm', time: at('2024-09-12'), timePrecision: 'day' });
    view.unmount();
    const none = render(<RowDays {...base} rows={[q(3, 'open')]} suggest={() => null} onAnswer={() => {}} />);
    expect(buttonText(none.container, 'OK')).not.toBeNull();
    none.unmount();
    act(() => { settings.setPreferredLocales(['fr']); });
    const fr = render(<RowDays {...base} rows={[q(2, 'open')]} suggest={() => '2024-09-11'} onAnswer={() => {}} />);
    expect(buttonText(fr.container, 'Confirmer')).not.toBeNull();
    fr.unmount();
  });
  it('in a Reader session (no answer on the question), show the day the row\'s dated values give', () => {
    // the session's draft once row 1 is answered: its undated values replaced by dated ones (2026-01-05, column 1)
    const answered = fixture('chart-row-date').entries.find((e) => e.seq === 7)!.responseJson as any;
    const conv = readerSession.toDocumentConversation(answered.results, 'doc-1');
    const rows = conv.questions.filter((x) => x.code === 'which-row-date');
    expect(rows.map((x) => [x.state, x.answer])).toEqual([['answered', null]]);
    expect(datedRowDays(conv)).toEqual({ 'q-row-1': '2026-01-05' });
    const without = render(<RowDays {...base} rows={rows} suggest={() => null} onAnswer={() => {}} />);
    expect(without.container.textContent).toContain('Row 1 day: unknown');
    without.unmount();
    const view = render(<RowDays {...base} rows={rows} conversation={conv} suggest={() => null} onAnswer={() => {}} />);
    expect(view.container.textContent).toContain('Row 1 day: January 5, 2026');
    click(byLabel(view.container, "Change row 1's day"));
    expect((view.container.querySelector('input[type="date"]') as HTMLInputElement).value).toBe('2026-01-05');
    view.unmount();
  });
  it('the day of the asked box, when the row is asked on another column than 1', () => {
    const answered = structuredClone(fixture('chart-row-date').entries.find((e) => e.seq === 7)!.responseJson as any);
    answered.results.questions[0].context.grid.column = 3;
    const conv = readerSession.toDocumentConversation(answered.results, 'doc-1');
    expect(datedRowDays(conv)).toEqual({ 'q-row-1': '2026-01-07' });
    expect(datedRowDays(null)).toEqual({});
  });
  it('with a CMC conversation (the answer on the question), keep the answered day even if the values say otherwise', () => {
    const answered = fixture('chart-row-date').entries.find((e) => e.seq === 7)!.responseJson as any;
    const conv = readerSession.toDocumentConversation(answered.results, 'doc-1');
    const row = { ...q(1, 'answered', '2024-08-14'), item: { ...q(1, 'answered').item, id: 'q-row-1' } };
    const view = render(<RowDays {...base} rows={[row]} conversation={conv} suggest={() => null} onAnswer={() => {}} />);
    expect(view.container.textContent).toContain('Row 1 day: August 14, 2024');
    view.unmount();
  });
  it('say the date printed under the asked box, and a discrepancy the host finds, typing or answered (C-8)', () => {
    const seen: Array<string | null> = [];
    const gap = (_q: any, day: string | null) => { seen.push(day); return day === '2024-09-29' ? { box: 1, read: '27.10', given: '29.09' } : null; };
    const open = render(<RowDays {...base} rows={[q(2, 'open')]} suggest={() => '2024-10-27'} printed={() => '27.10'} discrepancy={gap} onAnswer={() => {}} />);
    expect(open.container.textContent).toContain('Printed on the chart: 27.10');
    expect(open.container.querySelector('[role="status"]')).toBeNull();
    const input = open.container.querySelector('input[type="date"]') as HTMLInputElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '2024-09-29');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(open.container.querySelector('[role="status"]')?.textContent).toBe('Box 1: read on the chart 27.10, you gave: 29.09');
    expect((buttonText(open.container, 'OK') as HTMLButtonElement).disabled).toBe(false);
    open.unmount();
    const answered = render(<RowDays {...base} rows={[q(1, 'answered', '2024-09-29')]} suggest={() => null} discrepancy={() => ({ read: '27.10', given: '29.09' })} onAnswer={() => {}} />);
    expect(answered.container.querySelector('[role="status"]')?.textContent).toBe('Read on the chart: 27.10, you gave: 29.09');
    answered.unmount();
    expect(seen).toContain('2024-10-27');
    act(() => { settings.setPreferredLocales(['fr']); });
    const fr = render(<RowDays {...base} rows={[q(1, 'answered', '2024-09-29')]} suggest={() => null} discrepancy={() => ({ read: '27.10', given: '29.09' })} onAnswer={() => {}} />);
    expect(fr.container.querySelector('[role="status"]')?.textContent).toBe('Lu sur le tableau : 27.10, vous avez indiqué : 29.09');
    fr.unmount();
  });
  it('speak French when hds-lib does', () => {
    act(() => { settings.setPreferredLocales(['fr']); });
    const view = render(<RowDays {...base} rows={[q(3, 'open')]} suggest={() => null} onAnswer={() => {}} />);
    expect(view.container.textContent).toContain('Jour ligne 3 :');
    expect(buttonText(view.container, 'Passer')).not.toBeNull();
    view.unmount();
  });
});
