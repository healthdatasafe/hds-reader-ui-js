import { useReaderUiText } from '../config';

/**
 * A box's state on the picture and in the digital chart: done green, read with confidence blue, to check yellow, a
 * problem to settle orange, the one selected red. Said in words too (`workspace.tones.*`), never by colour alone.
 */
export type Tone = 'done' | 'sure' | 'check' | 'problem';
export const TONE_RGB: Record<Tone | 'selected', string> = { done: '22 163 74', sure: '37 99 235', check: '234 179 8', problem: '234 88 12', selected: '220 38 38' };
export const TONES = ['done', 'sure', 'check', 'problem', 'selected'] as const;

/** The small mark in a day's cell of the digital chart. */
export function ToneMark ({ tone }: { tone: Tone | 'selected' }) {
  const t = useReaderUiText();
  return (
    <span className='hds-reader-ui-tone em-tone mt-0.5 block h-1.5 w-full rounded-full' style={{ background: `rgb(${TONE_RGB[tone]})` }} data-tone={tone}>
      <span className='sr-only'>{t(`workspace.tones.${tone}`)}</span>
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
