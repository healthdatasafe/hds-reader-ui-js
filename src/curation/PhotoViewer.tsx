import { useRef, useState, type ReactNode } from 'react';
import { useReaderUiText } from '../config';
import { useDragPan } from './dragPan';

/** The zoom steps, from the photo at its frame's width. */
export const PHOTO_SCALES = [1, 1.5, 2, 3] as const;

export interface PhotoViewerProps {
  /** The photo's URL (an object URL of the host's copy); left out when the host draws it itself (`image`) */
  src?: string | null;
  /** The photo's name, for a screen reader */
  alt: string;
  /** The host's own image (one fetched with its credentials), drawn in place of an `<img>` of `src`; full width */
  image?: ReactNode;
  /** A lower frame on wide screens, its height dragged at its corner, so what is below stays in sight */
  compact?: boolean;
  /** The frame takes its zone's height (inside a `Workspace` picture zone) */
  fill?: boolean;
}

/**
 * A photo to read: zoom −/+ on fixed steps, a quarter turn, back to the original, the zoom in %, dragged to pan. On screen
 * only: the photo itself is never changed. `Picture`'s default fallback while no box is in hand.
 */
export function PhotoViewer ({ src = null, alt, image, compact = false, fill = false }: PhotoViewerProps) {
  const t = useReaderUiText();
  const [zoom, setZoom] = useState(0);
  const [turn, setTurn] = useState(0);
  const scale = PHOTO_SCALES[zoom];
  const scroller = useRef<HTMLDivElement | null>(null);
  useDragPan(scroller);
  const button = 'rounded-md border border-reader-outline px-2 py-0.5 text-sm disabled:opacity-40';
  const frame = fill ? 'min-h-0 flex-1' : compact ? 'max-h-[85vh] lg:h-[38vh] lg:max-h-[80vh] lg:resize-y' : 'max-h-[85vh]';
  return (
    <div className={fill ? 'flex min-h-0 flex-1 flex-col' : undefined} data-photo-viewer=''>
      <div className='mb-2 flex flex-wrap items-center gap-2' role='toolbar' aria-label={t('workspace.viewer.tools')}>
        <button type='button' className={button} onClick={() => setZoom(Math.max(0, zoom - 1))} disabled={zoom === 0} aria-label={t('workspace.viewer.zoomOut')}>−</button>
        <span className='text-xs text-reader-text-muted' aria-live='polite'>{Math.round(scale * 100)} %</span>
        <button type='button' className={button} onClick={() => setZoom(Math.min(PHOTO_SCALES.length - 1, zoom + 1))} disabled={zoom === PHOTO_SCALES.length - 1} aria-label={t('workspace.viewer.zoomIn')}>+</button>
        <button type='button' className={button} onClick={() => setTurn((turn + 90) % 360)}>{t('workspace.viewer.rotate')}</button>
        {(zoom !== 0 || turn !== 0) && <button type='button' className={button} onClick={() => { setZoom(0); setTurn(0); }}>{t('workspace.viewer.reset')}</button>}
      </div>
      <div ref={scroller} className={`cursor-grab select-none overflow-auto rounded border border-reader-outline ${frame}`}>
        <div style={{ width: `${scale * 100}%`, transform: turn === 0 ? undefined : `rotate(${turn}deg)`, transformOrigin: 'center' }} data-turn={turn}>
          {image ?? (src != null ? <img src={src} alt={alt} className='block w-full' draggable={false} /> : null)}
        </div>
      </div>
    </div>
  );
}
