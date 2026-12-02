import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import { settings } from 'hds-lib';
import { Workspace, usePictureFocus } from '../../src/curation/Workspace';
import { Picture } from '../../src/curation/Picture';
import { RowDays } from '../../src/curation/RowDays';
import { ToneLegend, ToneMark } from '../../src/curation/tones';
import { render } from '../render';

/**
 * hds-style's dark mode is a class on <html> (`palette-dark`, with `palette-patient` for the patient teal) that redefines
 * the `--hds-*` tokens. The components follow it only if every colour they carry is a `reader-*` colour, read from a
 * `--hds-reader-ui-*` variable that falls back to an `--hds-*` token: a stock neutral (`stone-*`, `white`) stays light.
 */

// vitest runs from the package root
const tokens = readFileSync(join(cwd(), 'css', 'tokens.css'), 'utf8');
/** `reader-<role>` → its definition in tokens.css */
const defined = new Map([...tokens.matchAll(/--color-(reader-[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));

const realMatchMedia = window.matchMedia;
const screen = (wide: boolean) => {
  window.matchMedia = ((query: string) => ({ matches: wide, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as any;
};
beforeEach(() => {
  localStorage.clear();
  settings.setPreferredLocales(['en']);
  document.documentElement.classList.add('palette-patient', 'palette-dark');
});
afterEach(() => {
  window.matchMedia = realMatchMedia;
  document.documentElement.classList.remove('palette-patient', 'palette-dark');
});

const at = (day: string) => Date.parse(`${day}T12:00:00Z`) / 1000;
const q = (row: number, state: 'open' | 'answered', day?: string): any => ({ code: 'which-row-date', state, item: { id: `q${row}`, content: { context: { grid: { row, column: 1 } } } }, answer: day == null ? undefined : { content: { action: 'confirm', time: at(day) } } });

function Task () {
  usePictureFocus({ id: 'day-1', url: 'data:image/png;base64,AAAA', anchor: { page: 1, bbox: [10, 10, 5, 5] }, label: 'Row 1, day 1', boxes: [{ key: 'a', bbox: [10, 10, 5, 5], label: 'Day 1', tone: 'check' }], selectedKey: 'a' });
  return (
    <RowDays
      rows={[q(1, 'answered', '2024-08-14'), q(2, 'open'), q(3, 'open')]}
      busy={false} focusedId='q1' onFocus={() => {}} canChange={() => true} lang='en' isAuto={() => true}
      suggest={(r) => r.item.id === 'q2' ? '2024-09-11' : null}
      refuse={(r) => r.item.id === 'q2' ? 'refused' : null}
      hint={(r) => r.item.id === 'q3' ? 'hinted' : null}
      onAnswer={() => {}}
    />
  );
}
const workspace = () => (
  <Workspace
    head={<h1>Chart</h1>}
    picture={<Picture fallback={<p>whole photo</p>} />}
    work={<Task />}
    document={<><ToneLegend /><ToneMark tone='done' /></>}
  />
);
/** Every class on the page, without its variants (`hover:`, `disabled:`…). */
const classes = (root: Element): string[] => [...root.querySelectorAll('[class]')].flatMap((el) => [...el.classList]).map((c) => c.split(':').pop()!);
const COLOUR = /^(text|bg|border|ring|outline|fill|stroke|divide|placeholder)-/;
const SIZE_OR_ALIGN = /^text-(xs|sm|base|lg|[2-9]?xl|left|right|center|justify)$/;

describe('under hds-style dark mode', () => {
  it('colours the workspace, the picture and the row days with reader-* colours only, no stock neutral', () => {
    screen(false);
    const view = render(workspace());
    // all three zones drew: the picture marked, the row days, the legend
    expect(view.container.querySelector('img')).not.toBeNull();
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('refused');
    expect(view.container.textContent).toContain('hinted');
    const all = classes(view.container);
    expect(all.filter((c) => /-(stone|gray|slate|zinc|neutral)-\d+$/.test(c) || /-(white|black)$/.test(c))).toEqual([]);
    // every text colour is a reader-* one
    const textColours = all.filter((c) => c.startsWith('text-') && !SIZE_OR_ALIGN.test(c));
    expect(textColours.length).toBeGreaterThan(0);
    expect(textColours.filter((c) => !c.startsWith('text-reader-'))).toEqual([]);
    // the zones carry the text colour, the secondary texts the muted one
    for (const zone of view.container.querySelectorAll('section')) expect(zone.classList.contains('text-reader-text')).toBe(true);
    const zoomLevel = [...view.container.querySelectorAll('span')].find((s) => s.textContent === '200 %');
    expect(zoomLevel?.classList.contains('text-reader-text-muted')).toBe(true);
    // the tone legend (the row days' list has no label)
    expect(view.container.querySelector('ul[aria-label]')?.classList.contains('text-reader-text-muted')).toBe(true);
    view.unmount();
  });
  it('every reader-* colour used reads a --hds-reader-ui-* variable that falls back to an hds-style token', () => {
    screen(true);
    const view = render(workspace());
    const used = new Set(classes(view.container).filter((c) => COLOUR.test(c)).map((c) => c.replace(COLOUR, '')).filter((c) => c.startsWith('reader-')));
    expect([...used]).toEqual(expect.arrayContaining(['reader-text', 'reader-text-muted', 'reader-surface', 'reader-border', 'reader-outline', 'reader-input', 'reader-error-text', 'reader-warning-text']));
    for (const role of used) {
      const def = defined.get(role);
      expect(def, role).toBeDefined();
      expect(def).toContain(`var(--hds-reader-ui-${role.slice('reader-'.length)}`);
      expect(def).toMatch(/var\(--hds-(?!reader-ui-)[a-z-]+,/);
    }
    view.unmount();
  });
});

describe('the hook classes', () => {
  it('carry hds-reader-ui-* beside the deprecated em-* on the same elements', () => {
    screen(true);
    const view = render(workspace());
    for (const name of ['zone', 'splitter', 'tone']) {
      const legacy = view.container.querySelectorAll(`.em-${name}`);
      expect(legacy.length, name).toBeGreaterThan(0);
      for (const el of legacy) expect(el.classList.contains(`hds-reader-ui-${name}`)).toBe(true);
      expect(view.container.querySelectorAll(`.hds-reader-ui-${name}`).length).toBe(legacy.length);
    }
    view.unmount();
  });
});
