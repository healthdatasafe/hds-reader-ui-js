import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, useState } from 'react';
import { settings } from 'hds-lib';
import { Workspace, InZone, useInWorkspace, usePictureFocus, type PictureFocus } from '../../src/curation/Workspace';
import { Picture } from '../../src/curation/Picture';
import { ReaderUiProvider, useReaderUiText } from '../../src/config';
import { render, click, byLabel } from '../render';

const realMatchMedia = window.matchMedia;
const screen = (wide: boolean) => {
  window.matchMedia = ((query: string) => ({ matches: wide, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as any;
};

beforeEach(() => { localStorage.clear(); settings.setPreferredLocales(['en']); });
afterEach(() => { window.matchMedia = realMatchMedia; });

function Part () {
  const inside = useInWorkspace();
  return <InZone zone='document'><p data-testid='part'>{inside ? 'inside' : 'alone'}</p></InZone>;
}

describe('the workspace', () => {
  it('stacks its three zones on a small screen, with no layout picker and no splitter', () => {
    screen(false);
    const view = render(<Workspace head={<h1>Chart</h1>} picture={<p>photo</p>} work={<p>tasks</p>} document={<Part />} />);
    const zones = [...view.container.querySelectorAll('section')].map((s) => s.getAttribute('aria-label'));
    expect(zones).toEqual(['Tasks', 'Photo', 'Digital chart']);
    expect(byLabel(view.container, 'Layout')).toBeNull();
    expect(view.container.querySelector('[role="separator"]')).toBeNull();
    // a part draws in its zone
    expect(byLabel(view.container, 'Digital chart')?.textContent).toContain('inside');
    view.unmount();
  });
  it('draws a part in place outside a workspace', () => {
    const view = render(<Part />);
    expect(view.container.textContent).toBe('alone');
    view.unmount();
  });
  it('keeps the chosen layout on the device, under the default key', () => {
    screen(true);
    const view = render(<Workspace head={null} picture={null} work={null} document={null} />);
    const columns = byLabel(view.container, 'Three columns');
    expect(byLabel(view.container, 'Tasks on the left')?.getAttribute('aria-pressed')).toBe('true');
    click(columns);
    expect(columns?.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('monitor-chart-layout')).toBe('columns');
    view.unmount();
  });
  it('moves a splitter with the arrow keys (WAI-ARIA window splitter), the sizes kept under the host\'s keys', () => {
    screen(true);
    const view = render(<ReaderUiProvider storagePrefix='t-'><Workspace head={null} picture={null} work={null} document={null} /></ReaderUiProvider>);
    const splitters = view.container.querySelectorAll('[role="separator"]');
    expect(splitters.length).toBe(2);
    const work = byLabel(view.container, 'Tasks width (arrow keys; double-click: default sizes)') as HTMLElement;
    expect(work.getAttribute('tabindex')).toBe('0');
    expect(work.getAttribute('aria-orientation')).toBe('vertical');
    act(() => { work.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
    expect(JSON.parse(localStorage.getItem('t-chart-sizes') ?? 'null')).toMatchObject({ workW: 24 });
    expect(localStorage.getItem('monitor-chart-sizes')).toBeNull();
    view.unmount();
  });
  it('logs through the host\'s logger when the device keeps nothing', () => {
    screen(true);
    const warn = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('full'); } });
    const view = render(<ReaderUiProvider logger={{ warn }}><Workspace head={null} picture={null} work={null} document={null} /></ReaderUiProvider>);
    expect(warn).toHaveBeenCalled();
    view.unmount();
    vi.unstubAllGlobals();
  });
});

describe('the picture zone', () => {
  const focus = (onPick: (k: string) => void): PictureFocus => ({
    id: 'day-1',
    url: 'data:image/png;base64,AAAA',
    anchor: { page: 1, bbox: [10, 10, 5, 5] },
    label: 'Row 1, day 1',
    boxes: [{ key: 'a', bbox: [10, 10, 5, 5], label: 'Day 1', tone: 'check' }, { key: 'b', bbox: [20, 10, 5, 5], label: 'Day 2', tone: 'done' }],
    selectedKey: 'a',
    onPick
  });
  function Task ({ onPick }: { onPick: (k: string) => void }) {
    const [on, setOn] = useState(true);
    usePictureFocus(on ? focus(onPick) : null);
    return <button type='button' onClick={() => setOn(false)}>release</button>;
  }
  it('shows the host\'s photo until a task points it at a box, then its boxes, said in words', () => {
    screen(false);
    const onPick = vi.fn();
    const view = render(<Workspace head={null} picture={<Picture fallback={<p>whole photo</p>} />} work={<Task onPick={onPick} />} document={null} />);
    expect(byLabel(view.container, 'Day 1 · Selected')).not.toBeNull();
    expect(byLabel(view.container, 'Day 2 · Done')).not.toBeNull();
    click(byLabel(view.container, 'Day 2 · Done'));
    expect(onPick).toHaveBeenCalledWith('b');
    // zoom: 200 % first, then up and down
    expect(view.container.textContent).toContain('200 %');
    click(byLabel(view.container, 'Zoom in'));
    expect(view.container.textContent).toContain('300 %');
    click(view.container.querySelector('button:not([aria-label])'));
    expect(view.container.textContent).toContain('whole photo');
    view.unmount();
  });
  it('works across two copies of the module (a dev server serving the source loads it twice)', async () => {
    screen(false);
    vi.resetModules();
    const copy = await import('../../src/curation/Workspace');
    expect(copy.usePictureFocus).not.toBe(usePictureFocus);
    function CopyTask () {
      copy.usePictureFocus(focus(() => {}));
      return <p>{copy.useInWorkspace() ? 'inside' : 'alone'}</p>;
    }
    const view = render(<Workspace head={null} picture={<Picture fallback={<p>whole photo</p>} />} work={<CopyTask />} document={null} />);
    expect(view.container.textContent).toContain('inside');
    expect(byLabel(view.container, 'Day 2 · Done')).not.toBeNull();
    view.unmount();
  });
  it('is set again when only the language changes: a label that follows it needs no new id', () => {
    screen(false);
    function Localized () {
      const t = useReaderUiText();
      const box = t('workspace.box', { row: 1, day: 1 });
      usePictureFocus({ id: 'same', url: 'data:image/png;base64,AAAA', anchor: { page: 1, bbox: [10, 10, 5, 5] }, label: box, boxes: [{ key: 'a', bbox: [10, 10, 5, 5], label: box, tone: 'check' }] });
      return null;
    }
    const view = render(<Workspace head={null} picture={<Picture fallback={null} />} work={<Localized />} document={null} />);
    expect(view.container.querySelector('[role="toolbar"]')?.textContent).toContain('Row 1, day 1');
    act(() => { settings.setPreferredLocales(['pt-BR']); });
    expect(view.container.querySelector('[role="toolbar"]')?.textContent).toContain('Linha 1, dia 1');
    expect(byLabel(view.container, 'Linha 1, dia 1 · A conferir')).not.toBeNull();
    view.unmount();
  });
  it('is set again when a box\'s tone or place changes under the same id', () => {
    screen(false);
    const at = (tone: 'check' | 'done', x: number): PictureFocus => ({ id: 'same', url: 'data:image/png;base64,AAAA', anchor: null, label: 'chart', boxes: [{ key: 'a', bbox: [x, 10, 5, 5], label: 'Day 1', tone }] });
    function Fixed ({ focus: f }: { focus: PictureFocus }) { usePictureFocus(f); return null; }
    const view = render(<Workspace head={null} picture={<Picture fallback={null} />} work={<Fixed focus={at('check', 10)} />} document={null} />);
    expect(byLabel(view.container, 'Day 1 · To check')).not.toBeNull();
    view.rerender(<Workspace head={null} picture={<Picture fallback={null} />} work={<Fixed focus={at('done', 30)} />} document={null} />);
    expect((byLabel(view.container, 'Day 1 · Done') as HTMLElement).style.left).toBe('30%');
    view.unmount();
  });
  it('is set again when only a box\'s note changes under the same id and tone', () => {
    screen(false);
    const at = (note: string | null): PictureFocus => ({ id: 'same', url: 'data:image/png;base64,AAAA', anchor: null, label: 'chart', boxes: [{ key: 'a', bbox: [10, 10, 5, 5], label: 'Day 1', tone: 'done', note }] });
    function Fixed ({ focus: f }: { focus: PictureFocus }) { usePictureFocus(f); return null; }
    const view = render(<Workspace head={null} picture={<Picture fallback={null} />} work={<Fixed focus={at(null)} />} document={null} />);
    expect(byLabel(view.container, 'Day 1 · Done')).not.toBeNull();
    view.rerender(<Workspace head={null} picture={<Picture fallback={null} />} work={<Fixed focus={at('Sticker to check')} />} document={null} />);
    expect(byLabel(view.container, 'Day 1 · Done · Sticker to check')).not.toBeNull();
    view.unmount();
  });
  it('has no intensity slider: the overlay keeps its fixed intensity (perki 2026-12-10)', () => {
    screen(false);
    const view = render(<Workspace head={null} picture={<Picture fallback={null} />} work={<Task onPick={() => {}} />} document={null} />);
    expect(view.container.querySelector('input[type="range"]')).toBeNull();
    expect(view.container.textContent).not.toContain('Intensity');
    view.unmount();
  });
});
