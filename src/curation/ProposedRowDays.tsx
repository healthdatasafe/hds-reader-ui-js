import { useState } from 'react';
import type { QuestionView } from 'hds-lib';
import { anchorOn, dayToTime, isUsableBox, type QuestionAnswer } from 'hds-forms-js/conversation';
import { useReaderUiText } from '../config';

/**
 * Several rows' days saved in one act of hers (data-model 4.73.0 R3, "No day without her act": one act may save several
 * rows, each shown to her with its day and its box). Each listed row shows its box itself, cut from the picture and
 * outlined (HDS3's ruling, 2026-12-03): a row whose box cannot be shown is left out of the save, to be confirmed on its
 * own in `RowDays`. From Easy Monitor's list (custom-easy-monitor ab74276).
 */

type Box = [number, number, number, number];
export type BoxCropStatus = 'loading' | 'shown' | 'failed';

/** A row she may save in the list: open, still hers to change, with a pre-filled day the reader would not refuse. */
export interface ProposedRowDay { q: QuestionView; row: number; box: number | null; day: string }

/** The rows to list, top-down as given: each open row she may change whose pre-filled day `refused` does not refuse. */
export function proposedRowDays (rows: QuestionView[], opts: { suggest: (q: QuestionView) => string | null | undefined; canChange: (q: QuestionView) => boolean; refused: (q: QuestionView, day: string) => boolean }): ProposedRowDay[] {
  return rows.flatMap((q) => {
    if (q.state === 'answered' || !opts.canChange(q)) return [];
    const day = opts.suggest(q) ?? null;
    if (day == null || opts.refused(q, day)) return [];
    const c = q.item.content as any;
    const g = c?.context?.grid ?? c?.grid;
    return [{ q, row: typeof g?.row === 'number' ? g.row : 0, box: Number.isInteger(g?.column) ? g.column : null, day }];
  });
}

/** The asked box of a row's question, `[x, y, width, height]` in percent of its picture, as the Reader's anchors. */
export function rowBoxOf (q: QuestionView): unknown {
  const c = q.item.content as any;
  return anchorOn(c?.context?.anchor, c?.about)?.bbox;
}

/** The view around a box, in percent of the picture: one box's width on each side, a margin above and below. */
export function cropView (box: Box): { x: number; y: number; w: number; h: number } {
  const [bx, by, bw, bh] = box;
  const x = Math.max(0, bx - bw);
  const y = Math.max(0, by - bh * 0.15);
  return { x, y, w: Math.min(100, bx + bw * 2) - x, h: Math.min(100, by + bh * 1.15) - y };
}

/** A box shown itself: the picture cut around it, the box outlined. `onStatus` says when it is shown or cannot be. */
export function BoxCrop ({ url, box, label, maxWidth = 260, maxHeight = 300, onStatus }: { url: string | null; box: unknown; label: string; maxWidth?: number; maxHeight?: number; onStatus: (s: BoxCropStatus) => void }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  if (url == null || !isUsableBox(box) || failed) return null;
  const b = box as Box;
  const v = cropView(b);
  const scale = size == null ? 0 : Math.min(maxWidth / (v.w / 100 * size.w), maxHeight / (v.h / 100 * size.h));
  const width = size == null ? maxWidth : v.w / 100 * size.w * scale;
  const height = size == null ? 60 : v.h / 100 * size.h * scale;
  return (
    <div role='img' aria-label={label} className='relative mt-1 overflow-hidden rounded border border-reader-outline bg-reader-surface' style={{ width, height }}>
      <img
        src={url}
        alt=''
        onLoad={(e) => { const i = e.currentTarget; setSize({ w: i.naturalWidth, h: i.naturalHeight }); onStatus('shown'); }}
        onError={() => { setFailed(true); onStatus('failed'); }}
        style={size == null ? { visibility: 'hidden', position: 'absolute' } : { position: 'absolute', maxWidth: 'none', width: size.w * scale, height: size.h * scale, left: -v.x / 100 * size.w * scale, top: -v.y / 100 * size.h * scale }}
      />
      {size != null && <div aria-hidden='true' className='absolute rounded-sm ring-2 ring-red-600' style={{ left: (b[0] - v.x) / 100 * size.w * scale, top: (b[1] - v.y) / 100 * size.h * scale, width: b[2] / 100 * size.w * scale, height: b[3] / 100 * size.h * scale }} />}
    </div>
  );
}

/**
 * The list "Proposed days, to check before saving", each row with its day and its box cut from the picture, and one button
 * that saves the rows whose box is shown. Nothing when no row is proposed. `pictureOf` gives the picture a row's box is on
 * (null while it loads); `onSave` gets the rows to confirm, top-down, as `RowDays` would answer each: the host sends them
 * in that order and stops at the first refusal.
 */
export function ProposedRowDays ({ rows, suggest, canChange, refused, pictureOf, busy, onSave, lang }: {
  rows: QuestionView[];
  suggest: (q: QuestionView) => string | null | undefined;
  canChange: (q: QuestionView) => boolean;
  /** Whether the reader would refuse this day for the row (hds-lib `rowDayRefusal` not null) */
  refused: (q: QuestionView, day: string) => boolean;
  pictureOf: (q: QuestionView) => string | null;
  busy: boolean;
  onSave: (answers: Array<{ q: QuestionView; answer: QuestionAnswer }>) => void;
  lang?: string;
}) {
  const t = useReaderUiText();
  const [crops, setCrops] = useState<Record<string, BoxCropStatus>>({});
  const proposed = proposedRowDays(rows, { suggest, canChange, refused });
  if (proposed.length === 0) return null;
  const long = (day: string) => new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(dayToTime(day) * 1000);
  const cropOf = (q: QuestionView): BoxCropStatus => (!isUsableBox(rowBoxOf(q)) ? 'failed' : pictureOf(q) == null ? 'loading' : crops[q.item.id] ?? 'loading');
  const savable = proposed.filter((p) => cropOf(p.q) === 'shown');
  const loading = proposed.some((p) => cropOf(p.q) === 'loading');
  return (
    <div className='mt-3 rounded-md border border-reader-outline bg-reader-surface p-2' data-reader='proposed-days'>
      <p className='text-sm font-medium'>{t('reader.proposedTitle')}</p>
      <ul className='mt-1 text-sm'>
        {proposed.map((p) => {
          const text = p.box == null ? t('reader.proposedRowNoBox', { n: p.row, date: long(p.day) }) : t('reader.proposedRow', { n: p.row, box: p.box, date: long(p.day) });
          return (
            <li key={p.q.item.id} className='mt-2'>
              {text}
              {cropOf(p.q) === 'failed'
                ? <p className='text-xs text-reader-text-muted'>{t('reader.proposedNoCrop')}</p>
                : <BoxCrop url={pictureOf(p.q)} box={rowBoxOf(p.q)} label={text} onStatus={(st) => setCrops((prev) => (prev[p.q.item.id] === st ? prev : { ...prev, [p.q.item.id]: st }))} />}
            </li>
          );
        })}
      </ul>
      {savable.length > 0 && (
        <button
          type='button'
          disabled={busy || loading}
          onClick={() => onSave(savable.map((p) => ({ q: p.q, answer: { action: 'confirm', time: dayToTime(p.day), timePrecision: 'day' } })))}
          className='mt-2 rounded-md bg-reader-accent px-3 py-1 text-sm font-medium text-reader-on-accent hover:bg-reader-accent-hover disabled:bg-reader-disabled disabled:text-reader-text-muted'
        >
          {t(savable.length === 1 ? 'reader.proposedSave_one' : 'reader.proposedSave_other', { count: savable.length })}
        </button>
      )}
    </div>
  );
}
