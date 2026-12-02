import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act } from 'react';
import { settings } from 'hds-lib';
import { RowDays } from '../../src/curation/RowDays';
import { render, click, byLabel } from '../render';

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
    click(buttonText(view.container, 'OK'));
    expect(onAnswer).toHaveBeenLastCalledWith(rows[0], { action: 'confirm', time: at('2024-09-11'), timePrecision: 'day' });
    click(buttonText(view.container, 'Skip'));
    expect(onAnswer).toHaveBeenLastCalledWith(rows[0], { action: 'skip' });
    view.unmount();
  });
  it('say what the host refuses or hints, and keep OK off on a refusal', () => {
    const view = render(<RowDays {...base} rows={[q(2, 'open')]} suggest={() => '2024-09-11'} refuse={() => 'refused'} hint={() => 'hinted'} onAnswer={() => {}} />);
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('refused');
    expect(view.container.textContent).not.toContain('hinted');
    expect((buttonText(view.container, 'OK') as HTMLButtonElement).disabled).toBe(true);
    view.unmount();
  });
  it('speak French when hds-lib does', () => {
    act(() => { settings.setPreferredLocales(['fr']); });
    const view = render(<RowDays {...base} rows={[q(3, 'open')]} suggest={() => null} onAnswer={() => {}} />);
    expect(view.container.textContent).toContain('Jour ligne 3 :');
    expect(buttonText(view.container, 'Passer')).not.toBeNull();
    view.unmount();
  });
});
