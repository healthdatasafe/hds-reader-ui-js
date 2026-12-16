import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, useState } from 'react';
import { settings } from 'hds-lib';
import type { ChartDayRef, ChartSelection, ConversationChartDraft } from 'hds-forms-js/conversation';
import { Workspace } from '../../src/curation/Workspace';
import { Picture } from '../../src/curation/Picture';
import { ToneMark, stampOfDay } from '../../src/curation/tones';
import { PictureSync, pictureBoxesOf, reasonOf, stampOpenOf, toneOf, type PictureSyncConversation, type PictureSyncProps } from '../../src/curation/PictureSync';
import { ReaderUiProvider } from '../../src/config';
import { render, click, byLabel } from '../render';

const realMatchMedia = window.matchMedia;
beforeEach(() => {
  settings.setPreferredLocales(['en']);
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as any;
});
afterEach(() => { window.matchMedia = realMatchMedia; settings.setPreferredLocales(['en']); });

type Box = [number, number, number, number];
const ref = (candidateIds: string[], notReadIds: string[], page: number, bbox: Box | null, askIds: string[] = []): ChartDayRef => ({ candidateIds, notReadIds, askIds, anchor: { page, ...(bbox == null ? {} : { bbox }) }, attachmentId: null });
const pv = (candidateId: string, state: string, status?: string): any => ({ candidateId, state, item: { id: `i-${candidateId}`, content: status == null ? {} : { status } }, answer: null, writtenEventId: null, replacedBy: null });

// row 1 (page 1, dated): day 1 read clearly, day 2 unclear, day 3 confirmed, day 4 nothing read, day 5 a part not read,
// day 6 no box; row 2 (page 2, not dated yet): day 1
const conversation: PictureSyncConversation = {
  proposedValues: [pv('c1', 'open', 'clear'), pv('c2', 'open', 'check'),pv('c3', 'confirmed'), pv('c5', 'open', 'clear'), pv('n5', 'open'), pv('c21', 'open', 'clear')],
  questions: [{ code: 'which-row-date', answerable: true, answer: null, state: 'open', item: { id: 'q2', content: { context: { anchor: { page: 2, bbox: [0, 50, 100, 5] } } } } } as any]
};
const draft: ConversationChartDraft = {
  rows: [
    { id: 'r1', startDate: '2026-01-01', ref: { row: 1, questionId: 'q1', anchor: { page: 1, bbox: [0, 10, 100, 5] } }, days: [] },
    { id: 'r2', ref: { row: 2, questionId: 'q2', anchor: null }, days: [] }
  ],
  days: new Map([
    ['r1', new Map([
      [1, ref(['c1'], [], 1, [10, 10, 5, 5])],
      [2, ref(['c2'], [], 1, [20, 10, 5, 5])],
      [3, ref(['c3'], [], 1, [30, 10, 5, 5])],
      [4, ref([], [], 1, [40, 10, 5, 5])],
      [5, ref(['c5'], ['n5'], 1, [50, 10, 5, 5])],
      [6, ref(['c1'], [], 1, null)]
    ])],
    ['r2', new Map([[1, ref(['c21'], [], 2, [10, 50, 5, 5])]])]
  ])
};
const label = (row: number, day: number) => `R${row}D${day}`;

describe('toneOf', () => {
  it('says a box\'s state from its values: sure, check, done, problem, or none', () => {
    const day = (c: string, d: number) => draft.days.get(c)!.get(d)!;
    expect(toneOf(day('r1', 1), true, conversation)).toBe('sure');
    expect(toneOf(day('r1', 2), true, conversation)).toBe('check');
    expect(toneOf(day('r1', 3), true, conversation)).toBe('done');
    expect(toneOf(day('r1', 4), true, conversation)).toBeNull();
    expect(toneOf(day('r1', 5), true, conversation)).toBe('problem');
    // a row not dated yet: every box read is a problem to settle
    expect(toneOf(day('r2', 1), false, conversation)).toBe('problem');
  });

  it('a "?" box asked (`askIds`) or a value not confirmable still open is a problem, never a value to check', () => {
    const conv = { proposedValues: [pv('a1', 'open', 'ask'), pv('x1', 'open', 'from-the-future'), pv('c1', 'open', 'clear'), pv('a2', 'skipped', 'ask'), pv('a3', 'confirmed', 'ask')], questions: [] } as any;
    expect(toneOf(ref([], [], 1, null, ['a1']), true, conv)).toBe('problem');
    expect(toneOf(ref(['c1', 'x1'], [], 1, null), true, conv)).toBe('problem');
    // answered: `Not sure`, nothing open; `Yes, as read`, drawn as a value done
    expect(toneOf(ref([], [], 1, null, ['a2']), true, conv)).toBe('done');
    expect(toneOf(ref(['a3'], [], 1, null), true, conv)).toBe('done');
    // a ref a host built without `askIds`
    expect(toneOf({ candidateIds: ['c1'], notReadIds: [], anchor: null, attachmentId: null } as any, true, conv)).toBe('sure');
  });

  it('a box whose codes are settled (handed over) stays done while its sticker is open, the sticker flagged apart (B-2026-12-14-42)', () => {
    const conv = { proposedValues: [pv('h1', 'skipped', 'clear'), pv('c1', 'open', 'clear'), pv('s1', 'open', 'check'), pv('s2', 'confirmed', 'check')], questions: [] } as any;
    const withStamp = (candidateIds: string[], stampIds: string[]): ChartDayRef => ({ ...ref(candidateIds, [], 1, [10, 10, 5, 5]), stampIds });
    expect(toneOf(withStamp(['h1'], ['s1']), true, conv)).toBe('done');
    expect(stampOpenOf(withStamp(['h1'], ['s1']), 'done', conv)).toBe(true);
    expect(stampOpenOf(withStamp(['h1'], ['s2']), 'done', conv)).toBe(false);
    // codes still open, or no codes at all: the sticker keeps the box one to check
    expect(toneOf(withStamp(['c1'], ['s1']), true, conv)).toBe('check');
    expect(toneOf(withStamp([], ['s1']), true, conv)).toBe('check');
    const handed: ConversationChartDraft = { rows: [{ id: 'r1', startDate: '2026-01-01', ref: { row: 1, questionId: 'q1', anchor: null }, days: [] }], days: new Map([['r1', new Map([[3, withStamp(['h1'], ['s1'])]])]]) } as any;
    expect(pictureBoxesOf(handed, conv, { label, stampOpenNote: 'Sticker to check' }).map((b) => [b.tone, b.stampOpen, b.note])).toEqual([['done', true, 'Sticker to check']]);
  });
});

describe('reasonOf', () => {
  it('says `marked-unsure` while a "?" box of it is open, nothing once answered or for a reason not known', () => {
    const ask = (id: string, state: string, reason: string): any => ({ ...pv(id, state, 'ask'), item: { id: `i-${id}`, content: { status: 'ask', reason } } });
    const conv = { proposedValues: [ask('a1', 'open', 'marked-unsure'), ask('a2', 'skipped', 'marked-unsure'), ask('a3', 'open', 'from-the-future'), pv('c1', 'open', 'check')], questions: [] } as any;
    expect(reasonOf(ref([], [], 1, null, ['a1']), conv)).toBe('marked-unsure');
    expect(reasonOf(ref([], [], 1, null, ['a2']), conv)).toBeNull();
    expect(reasonOf(ref([], [], 1, null, ['a3']), conv)).toBeNull();
    expect(reasonOf(ref(['c1'], [], 1, null), conv)).toBeNull();
  });

  it('is on the picture\'s box (its words after its tone) and beside the name of the box in hand', () => {
    const conv = { proposedValues: [{ ...pv('a1', 'open', 'ask'), item: { id: 'i-a1', content: { status: 'ask', reason: 'marked-unsure' } } }], questions: [] } as any;
    const askDraft: ConversationChartDraft = {
      rows: [{ id: 'r1', startDate: '2026-01-01', ref: { row: 1, questionId: 'q1', anchor: null }, days: [] }],
      days: new Map([['r1', new Map([[7, ref([], [], 1, [70, 10, 5, 5], ['a1'])]])]])
    } as any;
    expect(pictureBoxesOf(askDraft, conv, { label, note: (r) => `<${r}>` }).map((b) => [b.key, b.tone, b.reason, b.note])).toEqual([['r1:7', 'problem', 'marked-unsure', '<marked-unsure>']]);
    const view = render(<Workspace head={null} picture={<Picture fallback={null} />} work={<PictureSync url='data:image/png;base64,AAAA' draft={askDraft} conversation={conv} selected={{ cycleId: 'r1', day: 7 }} label='chart.png' onPick={() => {}} />} document={null} />);
    expect([...view.container.querySelectorAll('button[title]')].map((b) => b.getAttribute('title'))).toContain('Row 1, day 7 · Selected · Marked "?"');
    expect(view.container.querySelector('[data-reason="marked-unsure"]')?.textContent).toBe('Marked "?"');
    view.unmount();
  });

  it('a box\'s stamp (`stampIds`, D97) is a value to check; `stamp-differs` makes the box to settle with its reason', () => {
    const ask = (id: string, reason: string): any => ({ ...pv(id, 'open', 'ask'), item: { id: `i-${id}`, content: { status: 'ask', reason } } });
    const conv = { proposedValues: [pv('c1', 'open', 'clear'), pv('s1', 'open', 'check'), pv('s2', 'confirmed', 'check'), ask('d1', 'stamp-differs'), ask('d2', 'stamp-differs')], questions: [] } as any;
    const withStamp = (candidateIds: string[], stampIds: string[]): ChartDayRef => ({ ...ref(candidateIds, [], 1, null), stampIds } as any);
    expect(toneOf(withStamp(['c1'], ['s1']), true, conv)).toBe('check');
    expect(toneOf(withStamp([], ['s1']), true, conv)).toBe('check');
    expect(toneOf(withStamp(['c1'], ['s2']), true, conv)).toBe('sure');
    const differs = ref([], [], 1, null, ['d1', 'd2']);
    expect(toneOf(differs, true, conv)).toBe('problem');
    expect(reasonOf(differs, conv)).toBe('stamp-differs');
  });

  it('stampOfDay reads a day\'s stamp from the draft; ToneMark draws it with "≠" for `stamp-differs`', () => {
    expect(stampOfDay([{ content: 0.35 }, { content: { method: 'creighton', stamp: 'green' } }])).toEqual({ method: 'creighton', stamp: 'green' });
    expect(stampOfDay([{ content: 0.35 }])).toBeNull();
    expect(stampOfDay(undefined)).toBeNull();
    const view = render(<ToneMark tone='problem' reason='stamp-differs' stamp={{ method: 'creighton', stamp: 'green' }} />);
    const mark = view.container.querySelector('[data-reason="stamp-differs"]')!;
    expect(mark.getAttribute('title')).toMatch(/^To settle · Sticker and writing differ · \S/);
    expect(mark.querySelector('[data-stamp-swatch="green"]')).not.toBeNull();
    expect(mark.textContent).toContain('≠');
    view.unmount();
  });

  it('ToneMark draws a yellow or yellow + baby sticker as any other (D116)', () => {
    for (const stamp of ['yellow', 'yellow-baby']) {
      expect(stampOfDay([{ content: { method: 'creighton', stamp } }])).toEqual({ method: 'creighton', stamp });
      const view = render(<ToneMark tone='problem' reason='stamp-differs' stamp={{ method: 'creighton', stamp }} />);
      const mark = view.container.querySelector('[data-reason="stamp-differs"]')!;
      expect(mark.getAttribute('title')).toMatch(/^To settle · Sticker and writing differ · \S/);
      expect(mark.querySelector(`[data-stamp-swatch="${stamp}"]`)).not.toBeNull();
      view.unmount();
    }
  });

  it('ToneMark says the reason in a cell: "?" under the mark, its words for a screen reader and on hover', () => {
    const view = render(<><ToneMark tone='problem' reason='marked-unsure' /><ToneMark tone='check' /></>);
    const marked = view.container.querySelector('[data-reason="marked-unsure"]')!;
    expect(marked.getAttribute('title')).toBe('To settle · Marked "?"');
    expect(marked.textContent).toBe('To settle · Marked "?"?');
    expect(view.container.querySelectorAll('[data-reason]')).toHaveLength(1);
    view.unmount();
  });
});

describe('a box outside the photo (0.28.0, data-model 4.93.0)', () => {
  const nv = (id: string, state: string): any => ({ ...pv(id, state), item: { id: `i-${id}`, content: { status: 'unmapped', reason: 'not-visible' } } });
  const conv = { proposedValues: [nv('v1', 'open'), nv('v2', 'open'), nv('v3', 'skipped'), pv('c1', 'open', 'clear')], questions: [] } as any;
  const hidden = (ids: string[], bbox: Box | null): ChartDayRef => ({ ...ref([], [], 1, bbox), notVisibleIds: ids } as any);
  const nvDraft: ConversationChartDraft = {
    rows: [{ id: 'r1', startDate: '2026-01-01', ref: { row: 1, questionId: 'q1', anchor: null }, days: [] }],
    days: new Map([['r1', new Map([[1, ref(['c1'], [], 1, [10, 10, 5, 5])], [34, hidden(['v1'], [96, 10, 4, 5])], [35, hidden(['v2'], null)]])]])
  } as any;

  it('has the reason `not-visible` while open, no tone of a value', () => {
    expect(reasonOf(hidden(['v1'], null), conv)).toBe('not-visible');
    expect(reasonOf(hidden(['v3'], null), conv)).toBeNull();
    expect(toneOf(hidden(['v1'], null), true, conv)).toBeNull();
  });

  it('is drawn hatched with its reason when its anchor has a bbox, never without one', () => {
    expect(pictureBoxesOf(nvDraft, conv, { label, note: (r) => `<${r}>` }).map((b) => [b.key, b.tone, b.reason, b.note, b.notVisible ?? false])).toEqual([
      ['r1:1', 'sure', null, null, false], ['r1:34', null, 'not-visible', '<not-visible>', true]
    ]);
    const view = render(<Workspace head={null} picture={<Picture fallback={null} />} work={<PictureSync url='data:image/png;base64,AAAA' draft={nvDraft} conversation={conv} selected={null} label='chart.png' onPick={() => {}} />} document={null} />);
    const box = byLabel(view.container, 'Row 1, day 34 · Not visible on the photo') as HTMLElement;
    expect(box).not.toBeNull();
    expect(box.hasAttribute('data-not-visible')).toBe(true);
    expect(box.style.border).toContain('dashed');
    expect(view.container.querySelectorAll('[data-not-visible]')).toHaveLength(1);
    expect([...view.container.querySelectorAll('button[title]')].some((b) => b.getAttribute('title')?.startsWith('Row 1, day 35'))).toBe(false);
    view.unmount();
  });

  it('speaks French', () => {
    settings.setPreferredLocales(['fr']);
    const view = render(<Workspace head={null} picture={<Picture fallback={null} />} work={<PictureSync url='data:image/png;base64,AAAA' draft={nvDraft} conversation={conv} selected={{ cycleId: 'r1', day: 34 }} label='chart.png' onPick={() => {}} />} document={null} />);
    expect(view.container.querySelector('[data-reason="not-visible"]')?.textContent).toBe('Non visible sur la photo');
    view.unmount();
  });
});

describe('pictureBoxesOf', () => {
  it('makes one box per anchored day, with its tone, label and page', () => {
    const boxes = pictureBoxesOf(draft, conversation, { label });
    expect(boxes.map((b) => [b.key, b.label, b.tone, b.page])).toEqual([
      ['r1:1', 'R1D1', 'sure', 1], ['r1:2', 'R1D2', 'check', 1], ['r1:3', 'R1D3', 'done', 1], ['r1:4', 'R1D4', null, 1], ['r1:5', 'R1D5', 'problem', 1], ['r2:1', 'R2D1', 'problem', 2]
    ]);
    expect(boxes[0].selection).toEqual({ cycleId: 'r1', day: 1 });
  });
  it('keeps only the given page\'s anchors', () => {
    expect(pictureBoxesOf(draft, conversation, { label, page: 1 }).map((b) => b.key)).toEqual(['r1:1', 'r1:2', 'r1:3', 'r1:4', 'r1:5']);
    expect(pictureBoxesOf(draft, conversation, { label, page: 2 }).map((b) => b.key)).toEqual(['r2:1']);
    expect(pictureBoxesOf(draft, conversation, { label, page: 3 })).toEqual([]);
  });
});

/** A host: its selection shared by the picture and a stand-in for the digital chart. */
function Host ({ onPick, initial = null, ...props }: Partial<PictureSyncProps> & { onPick?: (s: ChartSelection) => void; initial?: ChartSelection | null }) {
  const [selected, setSelected] = useState<ChartSelection | null>(initial);
  const work = (
    <>
      <PictureSync url='data:image/png;base64,AAAA' draft={draft} conversation={conversation} selected={selected} label='chart.png' onPick={(s) => { onPick?.(s); setSelected(s); }} {...props} />
      <button type='button' onClick={() => setSelected({ cycleId: 'r1', day: 2 })}>chart day 2</button>
    </>
  );
  return <Workspace head={null} picture={<Picture fallback={<p>whole photo</p>} />} work={work} document={null} />;
}
const button = (root: ParentNode, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text) ?? null;
const frame = (root: ParentNode) => root.querySelector('.ring-red-600');

describe('PictureSync', () => {
  it('draws every anchored box, toned and said in words, and frames none while nothing is in hand', () => {
    const view = render(<Host />);
    expect(byLabel(view.container, 'Row 1, day 1 · Read with confidence')).not.toBeNull();
    expect(byLabel(view.container, 'Row 1, day 2 · To check')).not.toBeNull();
    expect(byLabel(view.container, 'Row 1, day 3 · Done')).not.toBeNull();
    expect(byLabel(view.container, 'Row 1, day 4')).not.toBeNull();
    expect(byLabel(view.container, 'Row 1, day 5 · To settle')).not.toBeNull();
    expect(byLabel(view.container, 'Row 2, day 1 · To settle')).not.toBeNull();
    expect(frame(view.container)).toBeNull();
    expect(view.container.textContent).toContain('chart.png');
    view.unmount();
  });
  it('picture → chart: a click on a box gives its day, which the picture then shows selected', () => {
    const onPick = vi.fn();
    const view = render(<Host onPick={onPick} />);
    click(byLabel(view.container, 'Row 1, day 3 · Done'));
    expect(onPick).toHaveBeenCalledWith({ cycleId: 'r1', day: 3 });
    expect(byLabel(view.container, 'Row 1, day 3 · Selected')).not.toBeNull();
    expect(frame(view.container)).not.toBeNull();
    view.unmount();
  });
  it('chart → picture: the host\'s selection frames its box and names it', () => {
    const view = render(<Host />);
    click(button(view.container, 'chart day 2'));
    expect(byLabel(view.container, 'Row 1, day 2 · Selected')).not.toBeNull();
    expect(byLabel(view.container, 'Row 1, day 1 · Read with confidence')).not.toBeNull();
    expect((frame(view.container) as HTMLElement).style.left).toBe('20%');
    expect(view.container.querySelector('[role="toolbar"]')?.textContent).toContain('Row 1, day 2');
    view.unmount();
  });
  it('frames the row in hand when no box is, by its question id or row id', () => {
    const byQuestion = render(<Host focusedRow='q2' />);
    expect((frame(byQuestion.container) as HTMLElement).style.top).toBe('50%');
    byQuestion.unmount();
    const byRow = render(<Host focusedRow='r1' />);
    expect((frame(byRow.container) as HTMLElement).style.top).toBe('10%');
    byRow.unmount();
  });
  it('with `page`, draws only that page\'s boxes and frames nothing on another page', () => {
    const view = render(<Host page={1} focusedRow='q2' />);
    expect(byLabel(view.container, 'Row 1, day 1 · Read with confidence')).not.toBeNull();
    expect(byLabel(view.container, 'Row 2, day 1 · To settle')).toBeNull();
    expect(frame(view.container)).toBeNull();
    view.unmount();
    const two = render(<Host page={2} initial={{ cycleId: 'r1', day: 1 }} />);
    expect(byLabel(two.container, 'Row 2, day 1 · To settle')).not.toBeNull();
    expect(byLabel(two.container, 'Row 1, day 1 · Selected')).toBeNull();
    expect(frame(two.container)).toBeNull();
    two.unmount();
  });
  it('shows the whole photo when there is no picture to point into', () => {
    const view = render(<Host url={null} />);
    expect(view.container.textContent).toContain('whole photo');
    view.unmount();
  });
  it('follows the language with no new id, and takes the host\'s wording', () => {
    const view = render(<Host initial={{ cycleId: 'r1', day: 1 }} />);
    expect(view.container.querySelector('[role="toolbar"]')?.textContent).toContain('Row 1, day 1');
    act(() => { settings.setPreferredLocales(['pt-BR']); });
    expect(byLabel(view.container, 'Linha 1, dia 1 · Selecionado')).not.toBeNull();
    expect(view.container.querySelector('[role="toolbar"]')?.textContent).toContain('Linha 1, dia 1');
    act(() => { settings.setPreferredLocales(['fr']); });
    expect(byLabel(view.container, 'Ligne 1, jour 2 · À vérifier')).not.toBeNull();
    view.unmount();
    const own = render(<ReaderUiProvider strings={{ 'workspace.box': 'L{{row}} J{{day}}' }}><Host /></ReaderUiProvider>);
    expect(byLabel(own.container, 'L1 J2 · À vérifier')).not.toBeNull();
    own.unmount();
    const fn = render(<Host boxLabel={label} />);
    expect(byLabel(fn.container, 'R1D2 · À vérifier')).not.toBeNull();
    fn.unmount();
  });
});
