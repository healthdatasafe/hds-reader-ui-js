import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useReaderUi, useReaderUiText } from '../config';
import { sharedContext } from '../sharedContext';
import type { BoxReason, Tone } from './tones';

/**
 * A chart-checking page as one screen: three zones, the picture, the work panel and the digital chart, each scrolling on
 * its own, so a decent screen needs no page scroll. How they are arranged is the person's to choose, kept on this device
 * (`ReaderUiProvider` storage keys). Below 1024 px the zones stack. A part puts what it draws in a zone with `InZone`;
 * outside a workspace (a test, another page) it draws in place.
 */

export type Zone = 'picture' | 'work' | 'document';
export const LAYOUTS = ['columns', 'pictureTop', 'documentTop', 'workLeft'] as const;
/** Tasks on the left, photo above the digital chart. */
const DEFAULT_LAYOUT: Layout = 'workLeft';
export type Layout = typeof LAYOUTS[number];

const AREAS: Record<Layout, string> = {
  columns: '"picture work document"',
  pictureTop: '"picture work" "document work"',
  documentTop: '"document work" "picture work"',
  workLeft: '"work picture" "work document"'
};
/** The sizes, the same for every arrangement: the picture's width (three columns; 0 until dragged), the tasks' width, the top zone's share of the height. */
interface Sizes { pictureW: number; workW: number; topH: number }
const DEFAULT_SIZES: Sizes = { pictureW: 0, workW: 400, topH: 0.5 };
const GAP = 12;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
function savedSizes (key: string): Sizes {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (typeof v?.pictureW === 'number' && typeof v?.workW === 'number' && typeof v?.topH === 'number') return v;
  } catch { /* none kept */ }
  return DEFAULT_SIZES;
}
/** The grid's tracks for an arrangement and the sizes, in a grid `gridW` wide. */
function tracks (layout: Layout, s: Sizes, gridW: number): { columns: string; rows: string } {
  const workW = clamp(s.workW, 260, gridW - 2 * GAP - 400);
  if (layout === 'columns') {
    const pictureW = clamp(s.pictureW > 0 ? s.pictureW : Math.round((gridW - workW) * 0.42), 200, gridW - workW - 2 * GAP - 260);
    return { columns: `${pictureW}px ${workW}px minmax(0, 1fr)`, rows: 'minmax(0, 1fr)' };
  }
  const rows = `minmax(0, ${s.topH}fr) minmax(0, ${1 - s.topH}fr)`;
  return layout === 'workLeft' ? { columns: `${workW}px minmax(0, 1fr)`, rows } : { columns: `minmax(0, 1fr) ${workW}px`, rows };
}
const WIDE = '(min-width: 1024px)';

function savedLayout (key: string): Layout {
  try { const v = localStorage.getItem(key); return (LAYOUTS as readonly string[]).includes(v ?? '') ? v as Layout : DEFAULT_LAYOUT; } catch { return DEFAULT_LAYOUT; }
}

/** A box of the document the picture can be clicked on: `bbox` is `[x, y, width, height]` in percent of the picture. */
export interface PictureBox {
  key: string;
  bbox: [number, number, number, number];
  label: string;
  tone?: Tone | null;
  /** 0.16.0: why it is to settle, in words (`reason.*`), said after its tone */
  note?: string | null;
  /** Its codes settled (`done`) while its sticker is still to check (B-2026-12-14-42) */
  stampOpen?: boolean;
  /** 0.28.0 (data-model 4.93.0): outside the photo, nothing read there: drawn hatched and dashed, with no tone */
  notVisible?: boolean;
}
/**
 * What the picture zone shows for the task at hand: one picture (`url`), framed on `anchor` when it has a box; its boxes
 * clickable (`onPick`), `selectedKey` the one in hand. `id` names the state: a new one replaces the old.
 */
export interface PictureFocus {
  id: string;
  url: string;
  anchor: { page: number; bbox?: [number, number, number, number] } | null;
  label: string;
  /** 0.16.0: a badge after the label (the box in hand's reason, `ReasonBadge`) */
  reason?: BoxReason | null;
  boxes?: PictureBox[];
  selectedKey?: string | null;
  onPick?: (key: string) => void;
}
interface Ctx { targets: Record<Zone, HTMLElement | null>; widths: Record<Zone, number>; picture: PictureFocus | null; setPicture: (f: PictureFocus | null) => void }
const WorkspaceContext = sharedContext<Ctx | null>('WorkspaceContext', null);

/** True inside a workspace: a part leaves its own copy of the picture out, the picture zone shows it. */
export const useInWorkspace = (): boolean => useContext(WorkspaceContext) != null;
/** A zone's width in px (0 outside a workspace or before it is drawn). */
export const useZoneWidth = (zone: Zone): number => useContext(WorkspaceContext)?.widths[zone] ?? 0;

const SEP = '\u0000';
const FIELD = '\u0001';
/**
 * What a focus shows, as one string: its id, picture, label, anchor, selected box and each box's key, place, label,
 * tone, note and open sticker. Two focuses with the same signature draw the same picture zone.
 */
function signatureOf (f: PictureFocus): string {
  const at = (b?: readonly number[]) => b?.join(',') ?? '';
  return [f.id, f.url, f.label, f.anchor == null ? '' : `${f.anchor.page}${FIELD}${at(f.anchor.bbox)}`, f.selectedKey ?? '',
    ...(f.boxes ?? []).map((b) => [b.key, at(b.bbox), b.label, b.tone ?? '', b.note ?? '', b.stampOpen === true ? 's' : '', b.notVisible === true ? 'v' : ''].join(FIELD))].join(SEP);
}

/**
 * Points the picture zone at a place on the document (a marked box); null: back to the whole photo. Cleared on unmount.
 * Set again whenever what it shows changes (its id, picture, label, anchor, selection, or a box's place, label, tone or note):
 * a label that follows the language needs no new id. `onPick` is the one of when it was last set.
 */
export function usePictureFocus (focus: PictureFocus | null): void {
  const set = useContext(WorkspaceContext)?.setPicture;
  const id = focus == null ? null : signatureOf(focus);
  const latest = useRef(focus);
  useEffect(() => { latest.current = focus; });
  // null from a part that set nothing is a no-op: two parts may each hold a focus in turn
  const had = useRef(false);
  useEffect(() => {
    if (id == null) { if (had.current) { had.current = false; set?.(null); } return; }
    had.current = true;
    set?.(latest.current);
  }, [set, id]);
  useEffect(() => () => { if (had.current) set?.(null); }, [set]);
}
/** The focus set by the task at hand, for the picture zone. */
export const usePictureShown = (): PictureFocus | null => useContext(WorkspaceContext)?.picture ?? null;

/** Draws its children in a zone of the workspace, or in place outside one. */
export function InZone ({ zone, children }: { zone: Zone; children: ReactNode }) {
  const ctx = useContext(WorkspaceContext);
  if (ctx == null) return <>{children}</>;
  const target = ctx.targets[zone];
  return target == null ? null : createPortal(children, target);
}

function useWide (): boolean {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(WIDE).matches);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const q = window.matchMedia(WIDE);
    const on = () => setWide(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return wide;
}

/** One small drawing per arrangement: where each zone sits. */
function LayoutIcon ({ layout }: { layout: Layout }) {
  const r = (x: number, y: number, w: number, h: number, k: string) => <rect key={k} x={x} y={y} width={w} height={h} rx={1} className={k === 'w' ? 'fill-current opacity-80' : k === 'p' ? 'fill-current opacity-30' : 'fill-current opacity-55'} />;
  const shapes: Record<Layout, ReactNode[]> = {
    columns: [r(1, 1, 7, 14, 'p'), r(9, 1, 6, 14, 'w'), r(16, 1, 7, 14, 'd')],
    pictureTop: [r(1, 1, 14, 6.5, 'p'), r(1, 8.5, 14, 6.5, 'd'), r(16, 1, 7, 14, 'w')],
    documentTop: [r(1, 1, 14, 6.5, 'd'), r(1, 8.5, 14, 6.5, 'p'), r(16, 1, 7, 14, 'w')],
    workLeft: [r(1, 1, 7, 14, 'w'), r(9, 1, 14, 6.5, 'p'), r(9, 8.5, 14, 6.5, 'd')]
  };
  return <svg viewBox='0 0 24 16' width='30' height='20' aria-hidden='true' focusable='false'>{shapes[layout]}</svg>;
}

/** The three zones under a one-line head (`head`: who, which chart, its state; the layout picker sits at its end). */
export function Workspace ({ head, picture, work, document }: { head: ReactNode; picture: ReactNode; work: ReactNode; document: ReactNode }) {
  const t = useReaderUiText();
  const { logger, storageKeys } = useReaderUi();
  const wide = useWide();
  const [layout, setLayout] = useState<Layout>(() => savedLayout(storageKeys.layout));
  const choose = (l: Layout) => { setLayout(l); try { localStorage.setItem(storageKeys.layout, l); } catch (e) { logger.warn(e); } };
  const [sizes, setSizes] = useState<Sizes>(() => savedSizes(storageKeys.sizes));
  // kept on this device as they change (a drag ends on the last size drawn)
  useEffect(() => { try { localStorage.setItem(storageKeys.sizes, JSON.stringify(sizes)); } catch (e) { logger.warn(e); } }, [sizes, storageKeys.sizes, logger]);
  // the zones themselves (state setters: stable callback refs)
  const [workZone, setWorkZone] = useState<HTMLElement | null>(null);
  const [pictureZone, setPictureZone] = useState<HTMLElement | null>(null);
  const [documentZone, setDocumentZone] = useState<HTMLElement | null>(null);
  const sections = useMemo<Partial<Record<Zone, HTMLElement | null>>>(() => ({ work: workZone, picture: pictureZone, document: documentZone }), [workZone, pictureZone, documentZone]);

  const [pictureEl, setPictureEl] = useState<HTMLElement | null>(null);
  const [workEl, setWorkEl] = useState<HTMLElement | null>(null);
  const [documentEl, setDocumentEl] = useState<HTMLElement | null>(null);
  const targets = useMemo(() => ({ picture: pictureEl, work: workEl, document: documentEl }), [pictureEl, workEl, documentEl]);
  const [widths, setWidths] = useState<Record<Zone, number>>({ picture: 0, work: 0, document: 0 });
  const [focus, setFocus] = useState<PictureFocus | null>(null);
  const setPicture = useCallback((f: PictureFocus | null) => setFocus(f), []);
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWidths({ picture: targets.picture?.clientWidth ?? 0, work: targets.work?.clientWidth ?? 0, document: targets.document?.clientWidth ?? 0 }));
    for (const el of Object.values(targets)) if (el != null) ro.observe(el);
    return () => ro.disconnect();
  }, [targets]);

  // the zones take the rest of the window below where they start
  const grid = useRef<HTMLDivElement | null>(null);
  const [top, setTop] = useState(0);
  const [box, setBox] = useState<{ w: number; h: number; zones: Partial<Record<Zone, { x: number; y: number; w: number; h: number }>> } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const g = grid.current?.getBoundingClientRect();
      setTop(Math.max(0, (g?.top ?? 0) + window.scrollY));
      if (g == null) return;
      const zones: Partial<Record<Zone, { x: number; y: number; w: number; h: number }>> = {};
      for (const [z, el] of Object.entries(sections) as Array<[Zone, HTMLElement | null | undefined]>) {
        const r = el?.getBoundingClientRect();
        if (r != null) zones[z] = { x: r.left - g.left, y: r.top - g.top, w: r.width, h: r.height };
      }
      setBox({ w: g.width, h: g.height, zones });
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (grid.current != null) ro?.observe(grid.current);
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, [wide, layout, sizes, sections]);

  // the borders between zones, dragged with the pointer or moved with the arrow keys
  const gridW = box?.w ?? 1200;
  const z = box?.zones ?? {};
  const handles: Array<{ key: string; vertical: boolean; at: { left: number; top: number; width: number; height: number }; label: string; value: number; set: (p: number) => Sizes; step: (d: number) => Sizes }> = [];
  if (box != null && wide) {
    const v = (key: string, x: number, label: string, value: number, set: (x: number) => Sizes, step: (d: number) => Sizes) => handles.push({ key, vertical: true, at: { left: x - 6, top: 0, width: 12, height: box.h }, label, value, set, step });
    const h = (key: string, y: number, left: number, width: number, value: number, set: (y: number) => Sizes, step: (d: number) => Sizes) => handles.push({ key, vertical: false, at: { left, top: y - 6, width, height: 12 }, label: t('workspace.resize.rows'), value, set, step });
    if (layout === 'columns' && z.picture != null && z.work != null) {
      v('picture', z.picture.x + z.picture.w + GAP / 2, t('workspace.resize.picture'), Math.round(z.picture.w), (x) => ({ ...sizes, pictureW: x - GAP / 2 }), (d) => ({ ...sizes, pictureW: z.picture!.w + d }));
      v('work', z.work.x + z.work.w + GAP / 2, t('workspace.resize.work'), Math.round(z.work.w), (x) => ({ ...sizes, workW: x - GAP / 2 - z.work!.x }), (d) => ({ ...sizes, workW: z.work!.w + d }));
    } else if (z.work != null) {
      const left = layout === 'workLeft';
      v('work', left ? z.work.x + z.work.w + GAP / 2 : z.work.x - GAP / 2, t('workspace.resize.work'), Math.round(z.work.w), (x) => ({ ...sizes, workW: left ? x - GAP / 2 : gridW - x - GAP / 2 }), (d) => ({ ...sizes, workW: z.work!.w + (left ? d : -d) }));
      const upper = layout === 'documentTop' ? z.document : z.picture;
      if (upper != null) h('rows', upper.y + upper.h + GAP / 2, upper.x, upper.w, Math.round(sizes.topH * 100), (y) => ({ ...sizes, topH: clamp(y / box.h, 0.15, 0.85) }), (d) => ({ ...sizes, topH: clamp(sizes.topH + d / box.h, 0.15, 0.85) }));
    }
  }
  const drag = useRef<string | null>(null);

  const ctx = useMemo<Ctx>(() => ({ targets, widths, picture: focus, setPicture }), [targets, widths, focus, setPicture]);
  const g = { areas: AREAS[layout], ...tracks(layout, sizes, gridW) };
  // em-*: the 0.1 hook classes, kept for Easy Monitor's CSS (deprecated: hds-reader-ui-*)
  const zoneClass = 'hds-reader-ui-zone em-zone relative min-h-0 min-w-0 overflow-auto rounded-xl border border-reader-border bg-reader-surface p-3 text-reader-text';
  return (
    <WorkspaceContext.Provider value={ctx}>
      <div className='flex flex-wrap items-center gap-x-4 gap-y-1'>
        <div className='flex min-w-0 grow flex-wrap items-baseline gap-x-3 gap-y-1'>{head}</div>
        {wide && (
          <div role='group' aria-label={t('workspace.layout')} className='flex gap-1 text-reader-accent-text'>
            {LAYOUTS.map((l) => (
              <button key={l} type='button' aria-pressed={layout === l} title={t(`workspace.layouts.${l}`)} aria-label={t(`workspace.layouts.${l}`)} onClick={() => choose(l)} className={`rounded-md border p-1 ${layout === l ? 'border-reader-accent bg-reader-selected' : 'border-transparent hover:bg-reader-hover'}`}>
                <LayoutIcon layout={l} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className='relative'>
        <div
          ref={grid}
          className={wide ? 'mt-2 grid gap-3' : 'mt-2 flex flex-col gap-3'}
          style={wide ? { gridTemplateAreas: g.areas, gridTemplateColumns: g.columns, gridTemplateRows: g.rows, height: `calc(100dvh - ${Math.ceil(top)}px - 1rem)`, minHeight: '32rem' } : undefined}
        >
          <section ref={setWorkZone} aria-label={t('workspace.zones.work')} className={wide ? zoneClass : `${zoneClass} order-1`} style={{ gridArea: 'work' }}>
            {work}
            <div ref={setWorkEl} />
          </section>
          <section ref={setPictureZone} aria-label={t('workspace.zones.picture')} className={wide ? `${zoneClass} flex flex-col` : `${zoneClass} order-2 max-h-[80vh]`} style={{ gridArea: 'picture' }}>
            {picture}
            <div ref={setPictureEl} />
          </section>
          <section ref={setDocumentZone} aria-label={t('workspace.zones.document')} className={wide ? zoneClass : `${zoneClass} order-3`} style={{ gridArea: 'document' }}>
            {document}
            <div ref={setDocumentEl} />
          </section>
        </div>
        {handles.map((hd) => (
          // WAI-ARIA window splitter: a focusable separator is a widget, the arrow keys move it
          <div
            key={`${layout}-${hd.key}`}
            role='separator'
            tabIndex={0}
            aria-orientation={hd.vertical ? 'vertical' : 'horizontal'}
            aria-label={hd.label}
            aria-valuenow={hd.value}
            aria-valuemin={0}
            aria-valuemax={hd.vertical ? Math.round(gridW) : 100}
            title={hd.label}
            className={`hds-reader-ui-splitter em-splitter group absolute z-10 mt-2 flex touch-none items-center justify-center ${hd.vertical ? 'cursor-col-resize' : 'cursor-row-resize'}`}
            style={hd.at}
            onPointerDown={(e) => { drag.current = hd.key; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer tracks */ } }}
            onPointerMove={(e) => {
              if (drag.current !== hd.key || grid.current == null) return;
              const r = grid.current.getBoundingClientRect();
              setSizes(hd.set(hd.vertical ? e.clientX - r.left : e.clientY - r.top));
            }}
            onPointerUp={() => { drag.current = null; }}
            onKeyDown={(e) => {
              const d = ({ ArrowLeft: -24, ArrowUp: -24, ArrowRight: 24, ArrowDown: 24 } as Record<string, number | undefined>)[e.key];
              if (d == null) return;
              e.preventDefault();
              const next = hd.step(d);
              setSizes(next);
            }}
            onDoubleClick={() => setSizes(DEFAULT_SIZES)}
          >
            <span aria-hidden='true' className={`rounded-full bg-reader-grip group-hover:bg-reader-accent group-focus-visible:bg-reader-accent ${hd.vertical ? 'h-10 w-1' : 'h-1 w-10'}`} />
          </div>
        ))}
      </div>
    </WorkspaceContext.Provider>
  );
}
