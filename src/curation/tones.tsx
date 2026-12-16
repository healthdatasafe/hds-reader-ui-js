import { StampSwatch, stampLabel, stampOf } from 'hds-forms-js/conversation';
import { useReaderUiText } from '../config';

/**
 * A box's state on the picture and in the digital chart: done green, read with confidence blue, to check yellow, a
 * problem to settle orange, the one selected red. Said in words too (`workspace.tones.*`), never by colour alone.
 */
export type Tone = 'done' | 'sure' | 'check' | 'problem';
export const TONE_RGB: Record<Tone | 'selected', string> = { done: '22 163 74', sure: '37 99 235', check: '234 179 8', problem: '234 88 12', selected: '220 38 38' };
export const TONES = ['done', 'sure', 'check', 'problem', 'selected'] as const;

/**
 * The reasons a box can be shown with (`reasonOf`): `marked-unsure`, the chart marks it unsure (D110); `stamp-differs`
 * (0.17.0), its sticker and its writing differ (D97); `not-visible` (0.28.0, data-model 4.93.0), the box is outside the
 * photo: nothing was read there, no value, `skip` only.
 */
export const BOX_REASONS = ['marked-unsure', 'stamp-differs', 'not-visible'] as const;
export type BoxReason = typeof BOX_REASONS[number];
/** What a reason's mark shows in a cell, where a word does not fit. */
const REASON_GLYPH: Record<BoxReason, string> = { 'marked-unsure': '?', 'stamp-differs': '≠', 'not-visible': '∅' };

/** 0.17.0: a box's stamp (sticker), as hds-forms-js `stampOf` gives it. */
export interface BoxStamp { method: string; stamp: string }

/**
 * 0.17.0: the stamp a day of a chart draft holds (hds-forms-js `chartDraftOf`'s day `events`: a correction drawn as
 * corrected), or null.
 */
export function stampOfDay (events: ReadonlyArray<{ content?: unknown }> | null | undefined): BoxStamp | null {
  for (const e of events ?? []) {
    const s = stampOf({ content: e.content });
    if (s != null) return s;
  }
  return null;
}

/**
 * The small mark in a day's cell of the digital chart. 0.16.0: with `reason` (`reasonOf`), the reason too: its glyph under
 * the mark ("?" for `marked-unsure`, "≠" for `stamp-differs`), its words for a screen reader and on hover. 0.17.0: with
 * `stamp` (`stampOfDay`), the box's sticker as the method draws it (hds-forms-js `StampSwatch`), its name in words.
 */
export function ToneMark ({ tone, reason = null, stamp = null }: { tone: Tone | 'selected'; reason?: BoxReason | null; stamp?: BoxStamp | null }) {
  const t = useReaderUiText();
  const toneText = t(`workspace.tones.${tone}`);
  const words = [toneText, reason != null ? t(`reason.${reason}`) : null, stamp != null ? stampLabel(stamp.method, stamp.stamp) : null].filter((x): x is string => x != null).join(' · ');
  const bar = (
    <span className='hds-reader-ui-tone em-tone mt-0.5 block h-1.5 w-full rounded-full' style={{ background: `rgb(${TONE_RGB[tone]})` }} data-tone={tone}>
      <span className='sr-only'>{words}</span>
    </span>
  );
  if (reason == null && stamp == null) return bar;
  return (
    <span className='block' title={words} {...(reason != null ? { 'data-reason': reason } : {})}>
      {bar}
      <span aria-hidden='true' className='flex items-center justify-center gap-0.5 text-[10px] font-bold leading-none' style={{ color: `rgb(${TONE_RGB[tone]})` }}>
        {stamp != null && <StampSwatch method={stamp.method} stamp={stamp.stamp} size={10} named={false} />}
        {reason != null && <span>{REASON_GLYPH[reason]}</span>}
      </span>
    </span>
  );
}

/** 0.16.0: a reason as a badge in words (`reason.*`), beside a box's name or in its panel. */
export function ReasonBadge ({ reason, className = '' }: { reason: BoxReason; className?: string }) {
  const t = useReaderUiText();
  return (
    <span className={`hds-reader-ui-reason rounded bg-amber-100 px-1 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-200 ${className}`.trim()} data-reason={reason}>
      {t(`reason.${reason}`)}
    </span>
  );
}

/** The colours and their words, on one line. */
export function ToneLegend () {
  const t = useReaderUiText();
  return (
    <ul className='flex flex-wrap gap-x-3 gap-y-1 text-xs text-reader-text-muted' aria-label={t('workspace.tones.legend')}>
      {TONES.map((k) => (
        <li key={k} className='flex items-center gap-1'>
          <span aria-hidden='true' className='inline-block h-2.5 w-2.5 rounded-sm' style={{ background: `rgb(${TONE_RGB[k]})` }} />
          {t(`workspace.tones.${k}`)}
        </li>
      ))}
    </ul>
  );
}
