import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { readerSession, settings } from 'hds-lib';
import type { DraftView } from 'hds-lib';
import type { ConversationActions } from 'hds-forms-js/conversation';
import { ChartCheck } from '../../src/curation/ChartCheck';
import { Workspace } from '../../src/curation/Workspace';
import { Picture } from '../../src/curation/Picture';
import type { ChartCheckItems } from '../../src/curation/chartCheckParts';
import { render, click } from '../render';
import { ABOUT, fakeModel, noon, twoRowView } from '../session/helpers';

// synthetic data only: invented values on an invented grid, never a real chart
const items: ChartCheckItems = { forKey: () => null, forEvent: () => null };
const extraction = { engine: 'hds-reader', backend: 'vision', kbVersion: '1.4.0', engineVersion: '0.54.1' };
const anchor = (row: number, column: number) => ({ attachmentId: 'att-1', page: 1, bbox: [column * 2, row * 10, 2, 8] });
const value = (id: string, column: number, proposal: Record<string, unknown>, status: string): any => ({
  candidateId: id,
  grid: { row: 1, column },
  anchor: anchor(1, column),
  printed: { label: String(column), value: 'M' },
  proposal: { ...proposal, time: noon(`2026-01-0${4 + column}`), clientData: { hdsTimePrecision: 'day' } },
  status,
  extraction,
  state: 'open'
});
const bleeding = { itemKey: 'body-vulva-bleeding', type: 'ratio/proportion', content: 0.55 };
const stamp = { itemKey: 'fertility-cycles-chart-stamp', type: 'fertility-chart-stamp/method', content: { method: 'creighton', stamp: 'green' } };

/** One dated row: day 1 read clearly, day 2 to check, day 3 read clearly with a green sticker. */
function datedView (): DraftView {
  return {
    documentId: ABOUT,
    values: [value('g-1', 1, bleeding, 'clear'), value('g-2', 2, bleeding, 'check'), value('g-3', 3, bleeding, 'clear'), value('s-3', 3, stamp, 'check')],
    questions: [{ questionId: 'q-row-1', code: 'which-row-date', state: 'answered', answerable: true, context: { grid: { row: 1, column: 1 }, anchor: anchor(1, 1) } }],
    notices: []
  } as any;
}

const conversationOf = (view: DraftView) => readerSession.toDocumentConversation(view, ABOUT, { at: 50 }) as any;
function fakeActions (): ConversationActions & { confirm: ReturnType<typeof vi.fn>; correct: ReturnType<typeof vi.fn>; dismiss: ReturnType<typeof vi.fn> } {
  return {
    confirm: vi.fn(async () => ({ ok: true as const })),
    correct: vi.fn(async () => ({ ok: true as const })),
    dismiss: vi.fn(async () => ({ ok: true as const })),
    answer: vi.fn(async () => ({ ok: true as const }))
  } as any;
}
const tones = (root: Element) => [...root.querySelectorAll('.hdsfc-cell')].map((cell) => cell.querySelector('[data-tone]')?.getAttribute('data-tone') ?? null);
const press = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); };

let restore: () => void;
const realMatchMedia = window.matchMedia;
beforeEach(() => {
  settings.setPreferredLocales(['en']);
  restore = fakeModel();
  // the notation picker needs the model's converters: without them it says so, and the tests leave it out
  vi.spyOn(console, 'error').mockImplementation(() => {});
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as any;
});
afterEach(() => { restore(); vi.restoreAllMocks(); window.matchMedia = realMatchMedia; });

describe('ChartCheck', () => {
  it('draws each day of the chart with its tone', () => {
    const view = render(<ChartCheck conversation={conversationOf(datedView())} actions={fakeActions()} items={items} today='2026-02-01' />);
    const drawn = tones(view.container);
    expect(drawn.slice(0, 3)).toEqual(['sure', 'check', 'check']);
    expect(drawn.slice(3).every((x) => x == null)).toBe(true);
    expect(view.container.querySelector('.hds-reader-ui-chart-check')).not.toBeNull();
    // the legend says them in words
    expect(view.container.querySelector('ul[aria-label="Box colours"]')).not.toBeNull();
    view.unmount();
  });

  it('is locked until every row is dated, then offers the day check', () => {
    const open = vi.fn();
    const conversation = conversationOf(twoRowView());
    const view = render(<ChartCheck conversation={conversation} actions={fakeActions()} items={items} today='2026-02-01' onOpenInitial={open} />);
    const note = view.container.querySelector('[data-chart-locked]');
    expect(note?.textContent).toContain('Fill the initial data first');
    expect(view.container.querySelector('[data-next-to-treat]')).toBeNull();
    // row 2 not dated: its boxes are to settle
    expect(tones(view.container)).toContain('problem');
    click(note!.querySelector('button'));
    expect(open).toHaveBeenCalledTimes(1);
    view.unmount();
    const dated = render(<ChartCheck conversation={conversationOf(datedView())} actions={fakeActions()} items={items} today='2026-02-01' />);
    expect(dated.container.querySelector('[data-chart-locked]')).toBeNull();
    expect(dated.container.querySelector('[data-next-to-treat]')).not.toBeNull();
    dated.unmount();
  });

  it('a host may lock or unlock it itself', () => {
    const view = render(<ChartCheck conversation={conversationOf(datedView())} actions={fakeActions()} items={items} today='2026-02-01' locked />);
    expect(view.container.querySelector('[data-chart-locked]')).not.toBeNull();
    view.unmount();
  });

  it('"Next to treat" opens the days to check in turn', () => {
    const view = render(<ChartCheck conversation={conversationOf(datedView())} actions={fakeActions()} items={items} today='2026-02-01' />);
    click(view.container.querySelector('[data-next-to-treat]'));
    const day = () => view.container.querySelector('[data-chart-day]')?.getAttribute('data-chart-day')?.split(':').pop();
    expect(day()).toBe('1');
    expect(view.container.querySelector('[data-chart-day] p')?.textContent).toContain('R1 - D1');
    click(view.container.querySelector('[data-chart-day] [data-next-to-treat]'));
    expect(day()).toBe('2');
    click(view.container.querySelector('[data-chart-day] [data-next-to-treat]'));
    expect(day()).toBe('3');
    // close: back to the button
    click(view.container.querySelector('[data-chart-day] button[aria-label="Cancel"]'));
    expect(view.container.querySelector('[data-chart-day]')).toBeNull();
    view.unmount();
  });

  it('a day\'s panel confirms its codes through `actions`, and its sticker with `stampsShown`', async () => {
    const actions = fakeActions();
    const view = render(<ChartCheck conversation={conversationOf(datedView())} actions={actions} items={items} today='2026-02-01' />);
    click(view.container.querySelector('[data-next-to-treat]'));
    click(view.container.querySelector('[data-chart-day] [data-next-to-treat]'));
    click(view.container.querySelector('[data-chart-day] [data-next-to-treat]'));
    expect(view.container.querySelector('[data-chart-day]')?.getAttribute('data-chart-day')).toMatch(/:3$/);
    // the sticker, in the entry among the method's stickers (no line of its own), the one read chosen
    expect(view.container.querySelector('[data-chart-stamp]')).toBeNull();
    const stampField = view.container.querySelector('[data-day-stamp]');
    expect(stampField?.querySelector('legend')?.textContent).toBe('Sticker');
    const checked = stampField!.querySelector('input:checked')!.closest('label')!;
    expect(checked.querySelector('[data-stamp-swatch="green"]')).not.toBeNull();
    // "Validate": the codes as read, the sticker with itself shown
    await press(view.container.querySelector('[data-chart-day] [data-day-main]'));
    const calls = actions.confirm.mock.calls;
    expect(calls.map((c) => c[0])).toEqual([['g-3'], ['s-3']]);
    expect(calls[0][3]).toBeUndefined();
    const [, shownAt, note, stampsShown] = calls[1];
    expect(typeof shownAt).toBe('number');
    expect(note).toBeUndefined();
    expect(stampsShown).toEqual(['s-3']);
    view.unmount();
  });

  it('a sticker changed in the entry is sent as a correction, with itself shown; "No sticker" sets it aside', async () => {
    const actions = fakeActions();
    const view = render(<ChartCheck conversation={conversationOf(datedView())} actions={actions} items={items} today='2026-02-01' />);
    click(view.container.querySelector('[data-next-to-treat]'));
    click(view.container.querySelector('[data-chart-day] [data-next-to-treat]'));
    click(view.container.querySelector('[data-chart-day] [data-next-to-treat]'));
    const other = [...view.container.querySelectorAll('[data-day-stamp] label')].find((l) => l.querySelector('[data-stamp-swatch="red"]'))!;
    click(other.querySelector('input'));
    await press(view.container.querySelector('[data-chart-day] [data-day-main]'));
    expect(actions.correct).toHaveBeenCalledTimes(1);
    const [id, correction, , , stampsShown] = actions.correct.mock.calls[0];
    expect(id).toBe('s-3');
    expect(correction).toEqual({ itemKey: 'fertility-cycles-chart-stamp', type: 'fertility-chart-stamp/method', content: { method: 'creighton', stamp: 'red' } });
    expect(stampsShown).toEqual(['s-3']);
    view.unmount();
    const again = fakeActions();
    const view2 = render(<ChartCheck conversation={conversationOf(datedView())} actions={again} items={items} today='2026-02-01' />);
    click(view2.container.querySelector('[data-next-to-treat]'));
    click(view2.container.querySelector('[data-chart-day] [data-next-to-treat]'));
    click(view2.container.querySelector('[data-chart-day] [data-next-to-treat]'));
    const none = [...view2.container.querySelectorAll('[data-day-stamp] label')].find((l) => l.textContent === 'No sticker')!;
    click(none.querySelector('input'));
    await press(view2.container.querySelector('[data-chart-day] [data-day-main]'));
    expect(again.dismiss.mock.calls.map((c) => c[0])).toEqual([['s-3']]);
    view2.unmount();
  });

  it('shows a box\'s I in the entry, confirmed with the day only as shown, set aside when unticked', async () => {
    const withI = () => { const v = datedView() as any; v.values.push(value('i-1', 1, { itemKey: 'fertility-sexual-activity', type: 'reproductive-sexuality/detailed', content: 'unspecified' }, 'check')); return v; };
    const actions = fakeActions();
    const view = render(<ChartCheck conversation={conversationOf(withI())} actions={actions} items={items} today='2026-02-01' />);
    click(view.container.querySelector('[data-next-to-treat]'));
    const field = view.container.querySelector('[data-chart-day] [data-day-intercourse]');
    expect(field?.textContent).toContain('Intercourse (I) on this day');
    expect((field!.querySelector('input[type="checkbox"]') as HTMLInputElement).checked).toBe(true);
    await press(view.container.querySelector('[data-chart-day] [data-day-main]'));
    expect(actions.confirm.mock.calls[0][0]).toEqual(['g-1', 'i-1']);
    view.unmount();
    const again = fakeActions();
    const view2 = render(<ChartCheck conversation={conversationOf(withI())} actions={again} items={items} today='2026-02-01' />);
    click(view2.container.querySelector('[data-next-to-treat]'));
    click(view2.container.querySelector('[data-chart-day] [data-day-intercourse] input[type="checkbox"]'));
    await press(view2.container.querySelector('[data-chart-day] [data-day-main]'));
    expect(again.confirm.mock.calls[0][0]).toEqual(['g-1']);
    expect(again.dismiss.mock.calls.map((c) => c[0])).toEqual([['i-1']]);
    view2.unmount();
  });

  it('flags a validated sticker on its day, green, while the day\'s codes are still open', () => {
    const v = datedView() as any;
    v.values = v.values.map((x: any) => (x.candidateId === 's-3' ? { ...x, state: 'confirmed' } : x));
    const view = render(<ChartCheck conversation={conversationOf(v)} actions={fakeActions()} items={items} today='2026-02-01' />);
    const cells = [...view.container.querySelectorAll('.hdsfc-cell')];
    expect(cells[2].querySelector('[data-stamp-done]')?.textContent).toBe('Sticker validated');
    expect(cells[0].querySelector('[data-stamp-done]')).toBeNull();
    view.unmount();
  });

  it('a day handed over is done on the chart and the picture, its sticker still open flagged apart (B-2026-12-14-42)', () => {
    // her row sent at once: the codes answered `skip` (handed over) and drawn as sent, the stickers never part of it (D97)
    const v = datedView() as any;
    v.values = v.values.map((x: any) => (x.candidateId.startsWith('g-') ? { ...x, state: 'skipped' } : x));
    const actions = { ...fakeActions(), handOver: { name: 'Ana', sent: new Set(['g-1', 'g-2', 'g-3']) } };
    const view = render(
      <Workspace
        head={null}
        picture={<Picture url='data:image/png;base64,AAAA' alt='whole photo' />}
        work={<ChartCheck conversation={conversationOf(v)} actions={actions} items={items} today='2026-02-01' pictureUrl='data:image/png;base64,AAAA' />}
        document={null}
      />
    );
    expect(tones(view.container).slice(0, 3)).toEqual(['done', 'done', 'done']);
    const cells = [...view.container.querySelectorAll('.hdsfc-cell')];
    expect(cells[2].querySelector('[data-stamp-open]')?.textContent).toBe('Sticker to check');
    expect(cells[0].querySelector('[data-stamp-open]')).toBeNull();
    const boxes = [...view.container.querySelectorAll('section button[style]')].map((b) => b.getAttribute('aria-label') ?? '').filter((l) => l.includes('Day '));
    expect(boxes.every((l) => l.includes('Done') && !l.includes('To check'))).toBe(true);
    expect(boxes[2]).toContain('Sticker to check');
    // nothing left to send at once on the row, and its sticker is still reached by "Next to treat"
    expect(view.container.querySelector('[data-chart-row-sends]')).toBeNull();
    click(view.container.querySelector('[data-next-to-treat]'));
    expect(view.container.querySelector('[data-chart-day]')?.getAttribute('data-chart-day')).toMatch(/:3$/);
    view.unmount();
  });

  it('"Validate" confirms the day\'s codes as read, never its sticker, then moves on', async () => {
    const actions = fakeActions();
    const view = render(<ChartCheck conversation={conversationOf(datedView())} actions={actions} items={items} today='2026-02-01' />);
    click(view.container.querySelector('[data-next-to-treat]'));
    const main = view.container.querySelector('[data-chart-day] [data-day-main]');
    expect(main?.textContent).toBe('Validate');
    expect(view.container.querySelector('[data-day-state]')?.textContent).toBe('New');
    await press(main);
    expect(actions.confirm).toHaveBeenCalledTimes(1);
    expect(actions.confirm.mock.calls[0][0]).toEqual(['g-1']);
    expect(actions.confirm.mock.calls[0][3]).toBeUndefined();
    // moved to the next day to treat
    expect(view.container.querySelector('[data-chart-day]')?.getAttribute('data-chart-day')).toMatch(/:2$/);
    view.unmount();
  });

  it('a refusal is said on the day and marked on the chart', async () => {
    const actions = fakeActions();
    actions.confirm.mockImplementation(async () => ({ ok: true, refused: [{ candidateId: 'g-1', reason: 'changed-since-shown' }] }));
    const view = render(<ChartCheck conversation={conversationOf(datedView())} actions={actions} items={items} today='2026-02-01' />);
    click(view.container.querySelector('[data-next-to-treat]'));
    await press(view.container.querySelector('[data-day-main]'));
    expect(view.container.querySelector('[role="status"]')?.textContent).toContain('1 value was not saved');
    expect(view.container.querySelector('[data-chart-refused]')).not.toBeNull();
    // still on day 1, saying why
    expect(view.container.querySelector('[data-chart-day] [role="alert"]')).not.toBeNull();
    view.unmount();
  });

  it('read-only without actions: a day opens, nothing to decide', () => {
    const view = render(<ChartCheck conversation={conversationOf(datedView())} actions={null} items={items} today='2026-02-01' />);
    click(view.container.querySelector('[data-next-to-treat]'));
    expect(view.container.querySelector('[data-day-main]')).toBeNull();
    expect(view.container.querySelector('[data-stamp-confirm]')).toBeNull();
    expect(view.container.querySelector('[data-day-state]')?.textContent).toBe('Nothing to do');
    view.unmount();
  });

  it('drives the picture: every box read on it, the day in hand framed, a box picked selects its day', () => {
    const view = render(
      <Workspace
        head={null}
        picture={<Picture url='data:image/png;base64,AAAA' alt='whole photo' />}
        work={<ChartCheck conversation={conversationOf(datedView())} actions={fakeActions()} items={items} today='2026-02-01' pictureUrl='data:image/png;base64,AAAA' />}
        document={null}
      />
    );
    const boxes = () => [...view.container.querySelectorAll('section button[style]')].filter((b) => b.getAttribute('aria-label')?.includes('Day '));
    expect(boxes().length).toBe(3);
    click(boxes()[1]);
    expect(view.container.querySelector('[data-chart-day]')?.getAttribute('data-chart-day')).toMatch(/:2$/);
    expect(boxes()[1].getAttribute('aria-current')).toBe('true');
    view.unmount();
  });

  it('speaks French', () => {
    settings.setPreferredLocales(['fr']);
    const view = render(<ChartCheck conversation={conversationOf(datedView())} actions={fakeActions()} items={items} today='2026-02-01' />);
    expect(view.container.querySelector('[data-next-to-treat]')?.textContent).toBe('Suivant à traiter');
    click(view.container.querySelector('[data-next-to-treat]'));
    expect(view.container.querySelector('[data-day-main]')?.textContent).toBe('Valider');
    expect(view.container.querySelector('[data-chart-day] p')?.textContent).toContain('L1 - J1');
    view.unmount();
    settings.setPreferredLocales(['en']);
  });
});
