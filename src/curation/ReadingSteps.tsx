import { useEffect, useState } from 'react';
import { CONVERSATION_TEXTS, conversationText, errorText, noticeText, readingProgressText, statusText } from 'hds-forms-js/conversation';
import type { ConversationTextKey } from 'hds-forms-js/conversation';
import { useReaderUiText } from '../config';
import type { ReaderUiTextKey } from '../texts';
import type { ReadingStep } from './stepsOf';

/**
 * The Reader's steps while it works, with their times since the document was sent ("0:12"): presentational over
 * `ReadingStep[]` (`stepsFromConversationAlerts` for a CMC host, `stepsFromSessionRun` for a `useReaderRun` host). The
 * step under way carries a spinner and a running clock. A polite live region: a new step is read out, the clock never
 * (it is hidden from assistive technology, the steps' own times are not). While the reader still waits, its latest
 * hold says why (`daily-limit`, `busy`, `paused`…: the hds-forms-js `hold.<code>` text); an earlier hold, or a code
 * without a text, says only that it waits. While it reads, the step under way says how far it is when the step carries a
 * `progress` hds-forms-js can word ("Reading… · 3 of 12 rows read").
 */
export function ReadingSteps ({ steps, readerName, now }: {
  steps: readonly ReadingStep[];
  /** The reader's name in the hds-forms-js texts of a notice or an error ("{name} could not read…"). */
  readerName: string;
  /** The running clock's time, in seconds (default: the time now, moved every second while a step is under way). */
  now?: number;
}) {
  const t = useReaderUiText();
  const running = now == null && steps.some((s) => s.state === 'current');
  const [tick, setTick] = useState(() => Date.now() / 1000);
  useEffect(() => {
    if (!running) return;
    setTick(Date.now() / 1000);
    const id = setInterval(() => setTick(Date.now() / 1000), 1000);
    return () => clearInterval(id);
  }, [running]);
  if (steps.length === 0) return null;
  const origin = (steps.find((s) => s.kind === 'sent') ?? steps[0]).at;
  const since = (s: number) => { const d = Math.max(0, Math.round(s - origin)); return `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`; };
  const counted = (base: 'reader.steps.values' | 'reader.steps.questions', count: number) => t(`${base}_${count === 1 ? 'one' : 'other'}` as ReaderUiTextKey, { count });
  // while the reader still waits, the latest hold says why (hds-forms-js `hold.<code>`); an unknown code, the generic text
  const last = steps[steps.length - 1];
  const held = last.kind === 'waiting' && last.state === 'current' ? steps.map((s) => s.kind).lastIndexOf('on-hold') : -1;
  const holdText = (s: ReadingStep, i: number): string => {
    const key = `hold.${s.code}`;
    return i === held && s.code != null && Object.hasOwn(CONVERSATION_TEXTS, key) ? conversationText(key as ConversationTextKey) : statusText('on-hold');
  };
  const text = (s: ReadingStep, i: number): string => {
    switch (s.kind) {
      case 'sent': return t('reader.steps.sent');
      case 'started': return t('reader.steps.started');
      case 'values': return counted('reader.steps.values', s.count ?? 0);
      case 'questions': return counted('reader.steps.questions', s.count ?? 0);
      case 'notice': return noticeText(String(s.code), readerName);
      case 'on-hold': return holdText(s, i);
      case 'done': return t('reader.steps.done');
      case 'failed': return errorText(s.code ?? null, readerName);
      case 'waiting': return t('reader.steps.waiting');
      case 'working': {
        const p = readingProgressText(s.progress);
        return p == null ? t('reader.steps.working') : `${t('reader.steps.working')} · ${p}`;
      }
    }
  };
  return (
    <ol className='mt-2 space-y-0.5 text-sm' aria-label={t('reader.steps.title')} aria-live='polite' data-reader='steps'>
      {steps.map((s, i) => (
        <li key={`${i}-${s.kind}`} className='flex items-center gap-2' data-step={s.kind} data-state={s.state}>
          {s.state === 'current'
            ? <svg className='motion-safe:animate-spin text-reader-text-muted' viewBox='0 0 24 24' width='14' height='14' aria-hidden='true' focusable='false'><circle cx='12' cy='12' r='9' fill='none' stroke='currentColor' strokeOpacity='0.25' strokeWidth='3' /><path d='M21 12a9 9 0 0 0-9-9' fill='none' stroke='currentColor' strokeWidth='3' strokeLinecap='round' /></svg>
            : <span aria-hidden='true' className={s.state === 'failed' ? 'text-reader-error-text' : 'text-reader-accent-text'}>{s.state === 'failed' ? '✕' : '✓'}</span>}
          {s.state === 'current'
            ? <span className='tabular-nums text-reader-text-muted' aria-hidden='true' data-clock=''>{since(now ?? tick)}</span>
            : <span className='tabular-nums text-reader-text-muted'>{since(s.at)}</span>}
          <span>{text(s, i)}</span>
        </li>
      ))}
    </ol>
  );
}
