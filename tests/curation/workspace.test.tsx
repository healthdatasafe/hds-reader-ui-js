import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, useState } from 'react';
import { settings } from 'hds-lib';
import { Workspace, InZone, useInWorkspace, usePictureFocus, type PictureFocus } from '../../src/curation/Workspace';
import { Picture } from '../../src/curation/Picture';
import { ReaderUiProvider } from '../../src/config';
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
  it('keeps the overlay intensity under its key', () => {
    screen(false);
    const view = render(<Workspace head={null} picture={<Picture fallback={null} />} work={<Task onPick={() => {}} />} document={null} />);
    expect(localStorage.getItem('curation-overlay-intensity')).toBe('35');
    view.unmount();
  });
});
