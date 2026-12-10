import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useReaderUi, useReaderUiText } from '../config';
import { usePictureShown, type PictureFocus } from './Workspace';
import { ReasonBadge, TONE_RGB } from './tones';
import { useDragPan } from './dragPan';
import { PhotoViewer } from './PhotoViewer';

export interface PictureProps {
  /** What the zone shows while no box is in hand; left out, a `PhotoViewer` of `url` (null: nothing) */
  fallback?: ReactNode;
  /** The whole photo for the default fallback */
  url?: string | null;
  /** Its name, for a screen reader */
  alt?: string;
}

/**
 * The picture zone: the one picture of the task at hand, framed on its box, every box clickable; else the host's
 * `fallback`, or by default the whole photo (`url`) in a `PhotoViewer` (zoom, turn, drag-pan).
 */
export function Picture ({ fallback, url = null, alt = '' }: PictureProps) {
  const focus = usePictureShown();
  if (focus == null) return <>{fallback !== undefined ? fallback : url != null ? <PhotoViewer src={url} alt={alt} fill /> : null}</>;
  return <MarkedPicture key={focus.url} focus={focus} />;
}

const SCALES = [1, 1.5, 2, 3, 4];
function savedIntensity (key: string): number {
  try { const v = Number(localStorage.getItem(key)); return Number.isFinite(v) && v >= 0 && v <= 100 && localStorage.getItem(key) != null ? v : 35; } catch { return 35; }
}

/**
 * The picture at a chosen zoom, the box in hand framed and brought into view; a click on a box selects it (its digital day
 * and its task follow). `bbox` in percent of the picture as displayed, after its EXIF orientation.
 */
function MarkedPicture ({ focus }: { focus: PictureFocus }) {
  const t = useReaderUiText();
  const { storageKeys } = useReaderUi();
  const [zoom, setZoom] = useState(2);
  const scale = SCALES[zoom];
  // how strongly the selected box is covered (on the picture only the selected box is marked; the states are shown in the
  // digital chart), kept on this device
  const [intensity, setIntensity] = useState(() => savedIntensity(storageKeys.intensity));
  useEffect(() => { try { localStorage.setItem(storageKeys.intensity, String(intensity)); } catch { /* a convenience only */ } }, [intensity, storageKeys.intensity]);
  const fill = (rgb: string, k = 1) => `rgb(${rgb} / ${Math.min(1, (intensity / 100) * k)})`;
  const frame = useRef<HTMLDivElement | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  useDragPan(scroller);
  const bbox = focus.anchor?.bbox ?? null;
  const bboxKey = bbox?.join(',') ?? '';
  useEffect(() => { if (bboxKey !== '') frame.current?.scrollIntoView?.({ block: 'center', inline: 'center' }); }, [bboxKey, scale]);
  const at = (b: [number, number, number, number]) => ({ left: `${b[0]}%`, top: `${b[1]}%`, width: `${b[2]}%`, height: `${b[3]}%` });
  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <div className='mb-2 flex flex-wrap items-center gap-2' role='toolbar' aria-label={t('workspace.viewer.tools')}>
        <span className='grow text-sm font-medium'>{focus.label}{focus.reason != null && <ReasonBadge reason={focus.reason} className='ml-2' />}</span>
        <label className='flex items-center gap-1 text-xs text-reader-text-muted'>
          {t('workspace.intensity')}
          <input type='range' min={0} max={100} step={5} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} className='w-20' />
        </label>
        <button type='button' className='rounded-md border border-reader-outline px-2 py-0.5 text-sm' onClick={() => setZoom(Math.max(0, zoom - 1))} disabled={zoom === 0} aria-label={t('workspace.viewer.zoomOut')}>−</button>
        <span className='text-xs text-reader-text-muted' aria-live='polite'>{Math.round(scale * 100)} %</span>
        <button type='button' className='rounded-md border border-reader-outline px-2 py-0.5 text-sm' onClick={() => setZoom(Math.min(SCALES.length - 1, zoom + 1))} disabled={zoom === SCALES.length - 1} aria-label={t('workspace.viewer.zoomIn')}>+</button>
      </div>
      <div ref={scroller} className='min-h-0 flex-1 cursor-grab select-none overflow-auto rounded border border-reader-outline'>
        <div className='relative' style={{ width: `${scale * 100}%` }}>
          <img src={focus.url} alt={focus.label} className='block w-full' draggable={false} />
          {(focus.boxes ?? []).map((b) => {
            const sel = focus.selectedKey === b.key;
            const rgb = sel ? TONE_RGB.selected : b.tone != null ? TONE_RGB[b.tone] : null;
            const toneText = sel ? t('workspace.tones.selected') : b.tone != null ? t(`workspace.tones.${b.tone}`) : null;
            const label = [b.label, toneText, b.note].filter((x) => x != null && x !== '').join(' · ');
            return (
              <button
                key={b.key}
                type='button'
                aria-label={label}
                title={label}
                aria-current={sel || undefined}
                onClick={() => focus.onPick?.(b.key)}
                className='absolute rounded-sm hover:outline hover:outline-2 hover:outline-sky-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700'
                style={{ ...at(b.bbox), ...(sel && rgb != null ? { background: fill(rgb), boxShadow: `inset 0 0 0 2px rgb(${rgb})` } : {}) }}
              />
            );
          })}
          {bbox != null && <div ref={frame} aria-hidden='true' className='pointer-events-none absolute rounded-sm ring-2 ring-red-600' style={at(bbox)} />}
        </div>
      </div>
    </div>
  );
}
