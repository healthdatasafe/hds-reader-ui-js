import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { settings } from 'hds-lib';
import { PhotoViewer, PHOTO_SCALES } from '../../src/curation/PhotoViewer';
import { Picture } from '../../src/curation/Picture';
import { Workspace, usePictureFocus } from '../../src/curation/Workspace';
import { render, click, byLabel } from '../render';

// an invented picture, never a real chart
const SRC = 'data:image/png;base64,AAAA';
const realMatchMedia = window.matchMedia;
beforeEach(() => {
  settings.setPreferredLocales(['en']);
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as any;
});
afterEach(() => { window.matchMedia = realMatchMedia; settings.setPreferredLocales(['en']); });

const level = (root: Element) => root.querySelector('[aria-live="polite"]')?.textContent;
const button = (root: Element, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text) ?? null;
const turned = (root: Element) => root.querySelector('[data-turn]') as HTMLElement;

describe('PhotoViewer', () => {
  it('zooms on fixed steps, within its bounds', () => {
    const view = render(<PhotoViewer src={SRC} alt='Synthetic chart' />);
    const out = byLabel(view.container, 'Zoom out') as HTMLButtonElement;
    const inn = byLabel(view.container, 'Zoom in') as HTMLButtonElement;
    expect(level(view.container)).toBe('100 %');
    expect(out.disabled).toBe(true);
    for (let i = 1; i < PHOTO_SCALES.length; i++) click(inn);
    expect(level(view.container)).toBe(`${PHOTO_SCALES[PHOTO_SCALES.length - 1] * 100} %`);
    expect(inn.disabled).toBe(true);
    expect(turned(view.container).style.width).toBe('300%');
    click(out);
    expect(level(view.container)).toBe('200 %');
    expect(out.disabled).toBe(false);
    expect(view.container.querySelector('img')?.getAttribute('alt')).toBe('Synthetic chart');
    view.unmount();
  });

  it('turns a quarter at a time, back to straight after four', () => {
    const view = render(<PhotoViewer src={SRC} alt='Synthetic chart' />);
    const turn = button(view.container, 'Turn a quarter')!;
    click(turn);
    expect(turned(view.container).dataset.turn).toBe('90');
    expect(turned(view.container).style.transform).toBe('rotate(90deg)');
    click(turn); click(turn); click(turn);
    expect(turned(view.container).dataset.turn).toBe('0');
    expect(turned(view.container).style.transform).toBe('');
    view.unmount();
  });

  it('offers "back to the original" only once zoomed or turned, and resets both', () => {
    const view = render(<PhotoViewer src={SRC} alt='Synthetic chart' />);
    expect(button(view.container, 'Back to the original')).toBeNull();
    click(byLabel(view.container, 'Zoom in'));
    click(button(view.container, 'Turn a quarter'));
    click(button(view.container, 'Back to the original'));
    expect(level(view.container)).toBe('100 %');
    expect(turned(view.container).dataset.turn).toBe('0');
    expect(button(view.container, 'Back to the original')).toBeNull();
    view.unmount();
  });

  it('draws the host\'s own image in place of `src`, and speaks French', () => {
    settings.setPreferredLocales(['fr']);
    const view = render(<PhotoViewer alt='x' image={<canvas data-host-image='' />} />);
    expect(view.container.querySelector('[data-host-image]')).not.toBeNull();
    expect(view.container.querySelector('img')).toBeNull();
    expect(button(view.container, "Tourner d'un quart de tour")).not.toBeNull();
    view.unmount();
  });
});

function Focused () {
  usePictureFocus({ id: 'box', url: SRC, anchor: { page: 1, bbox: [10, 10, 5, 5] }, label: 'Row 1, day 1' });
  return null;
}

describe('Picture', () => {
  const page = (picture: React.ReactNode, work: React.ReactNode = null) => <Workspace head={null} picture={picture} work={work} document={null} />;
  it('shows a PhotoViewer of `url` when the host gives no fallback', () => {
    const view = render(page(<Picture url={SRC} alt='Synthetic chart' />));
    expect(view.container.querySelector('[data-photo-viewer]')).not.toBeNull();
    expect(button(view.container, 'Turn a quarter')).not.toBeNull();
    view.unmount();
  });
  it('keeps the host\'s fallback, null included', () => {
    const own = render(page(<Picture url={SRC} fallback={<p data-own=''>whole photo</p>} />));
    expect(own.container.querySelector('[data-own]')).not.toBeNull();
    expect(own.container.querySelector('[data-photo-viewer]')).toBeNull();
    own.unmount();
    const none = render(page(<Picture url={SRC} fallback={null} />));
    expect(none.container.querySelector('[data-photo-viewer]')).toBeNull();
    none.unmount();
  });
  it('gives way to the box in hand', () => {
    const view = render(page(<Picture url={SRC} alt='Synthetic chart' />, <Focused />));
    expect(view.container.querySelector('[data-photo-viewer]')).toBeNull();
    expect(view.container.querySelector('img')?.getAttribute('alt')).toBe('Row 1, day 1');
    view.unmount();
  });
});
