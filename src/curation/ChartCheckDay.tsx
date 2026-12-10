import { useState } from 'react';
import type { ProposedValueView } from 'hds-lib';
import type { ChartCycle, ChartDay } from 'hds-feminine-cycle-ui';
import { AskCard, boxMismatchText, conversationText as tx, dayText, StampSwatch, stampLabel, stampOf, ValueCorrectionEditor, type ChartDayRef, type ChartRowRef, type ConversationActions } from 'hds-forms-js/conversation';
import { useReaderUiText } from '../config';
import { ReasonBadge, type BoxReason } from './tones';
import { DayEditor, StateLine, type ChartCheckEnter, type ChartCheckReplace } from './ChartCheckEditor';
import { ACT, CARD, GHOST, NAV, SMALL, cx, lineText, refusalText, valuesOf, type ChartCheckAct, type ChartCheckItems } from './chartCheckParts';

export interface DayDetailProps {
  cycle: ChartCycle<any>;
  day: ChartDay<any>;
  dayRef: ChartDayRef | null;
  reason: BoxReason | null;
  pvs: Map<string, ProposedValueView>;
  lang?: string;
  contactName?: string;
  can: boolean;
  actions: ConversationActions | null;
  busy: boolean;
  refused: Record<string, string>;
  shownAt: (ids: string[]) => number;
  items: ChartCheckItems;
  onEnter?: ChartCheckEnter;
  onReplace?: ChartCheckReplace;
  onEditRowDay?: (cycle: ChartCycle<any>) => void;
  herNotation?: (events: any[]) => string;
  act: ChartCheckAct;
  onPrevious: (() => void) | null;
  onNext: (() => void) | null;
  onNextToTreat: (() => void) | null;
  onClose: () => void;
}

/**
 * The selected day: its day (changed only on a row's first day), whether she already has it (the same, or her version
 * beside), and always HDS's Creighton entry filled with what was read; a "?" box on HDS's `AskCard`, the box's sticker on
 * its own line (confirmed with `stampsShown`). Navigation: previous, next, next to treat.
 */
export function DayDetail ({ cycle, day, dayRef, reason, pvs, lang, contactName, can, actions, busy, refused, shownAt, items, onEnter, onReplace, onEditRowDay, herNotation, act, onPrevious, onNext, onNextToTreat, onClose }: DayDetailProps) {
  const t = useReaderUiText();
  const read = (dayRef?.candidateIds ?? []).map((id) => pvs.get(id)).filter((pv): pv is ProposedValueView => pv != null);
  const notReadPvs = (dayRef?.notReadIds ?? []).map((id) => pvs.get(id)).filter((pv): pv is ProposedValueView => pv != null);
  const open = read.filter((pv) => pv.state === 'open' && pv.item.content.proposal != null);
  const notReadIds = notReadPvs.filter((pv) => pv.state === 'open').map((pv) => pv.candidateId);
  const dated = cycle.startDate != null && day.date != null;
  const title = [cycle.title, tx('chart.day', { n: day.day })].filter(Boolean).join(' · ');
  const texts = [...new Set([...read.map((pv) => pv.candidateId), ...notReadIds].filter((id) => refused[id] != null && pvs.get(id)?.state === 'open').map((id) => refusalText(refused[id], contactName)))];
  const ids = [...open.map((pv) => pv.candidateId), ...notReadIds];
  const hers = (day.events ?? []).filter((e: any) => typeof e?.id === 'string');
  // the box the chart marks "?" (hds-forms-js `AskCard`): one answer covers this box's asks
  const askPvs = (dayRef?.askIds ?? []).map((id) => pvs.get(id)).filter((pv): pv is ProposedValueView => pv != null && pv.state === 'open');
  const askAt = shownAt(askPvs.map((pv) => pv.candidateId));
  // "Enter this day" on a "?" box with no reading: the day's own entry, typed values sent as entries pointing at the box
  const [entering, setEntering] = useState<string[] | null>(null);
  const editIds = entering != null ? [...entering, ...ids] : ids;
  const editAt = shownAt(editIds);
  // the box's sticker: confirmed or changed only with it in `stampsShown`
  const stampPvs = (dayRef?.stampIds ?? []).map((id) => pvs.get(id)).filter((pv): pv is ProposedValueView => pv != null);
  const openStamps = stampPvs.filter((pv) => pv.state === 'open').map((pv) => pv.candidateId);
  const stampAt = shownAt(openStamps);
  const [stampCorrecting, setStampCorrecting] = useState<string | null>(null);
  const settled = open.length === 0 && notReadIds.length === 0 && entering == null;
  const rowNumber = (cycle.ref as ChartRowRef | undefined)?.row ?? cycle.row ?? 0;
  const herText = hers.length > 0 ? herNotation?.(hers) ?? '' : '';
  return (
    <section className={cx(CARD, 'space-y-2')} aria-label={title} data-chart-day={`${cycle.id}:${day.day}`}>
      {/* R{row} - D{box}  {date}, the pencil on a row's first day */}
      <div className='flex items-center gap-2'>
        <p className='grow text-sm font-semibold'>
          {t('workspace.dayLine', { row: rowNumber, day: day.day })}<span className='ml-2 font-normal'>{day.date != null ? dayText(day.date, lang) : t('workspace.dayUndated')}</span>
          {reason != null && <ReasonBadge reason={reason} className='ml-2' />}
          {day.day === 1 && onEditRowDay != null && (
            <button type='button' className='ml-1 rounded p-1 align-middle text-reader-accent-text hover:bg-reader-hover' aria-label={t('workspace.editRowDay')} title={t('workspace.editRowDay')} onClick={() => onEditRowDay(cycle)}>
              <svg viewBox='0 0 20 20' width='14' height='14' aria-hidden='true' focusable='false'><path d='M13.6 3.2a1.8 1.8 0 0 1 2.6 2.6l-9 9-3.6 1 1-3.6 9-9Z' fill='none' stroke='currentColor' strokeWidth='1.6' strokeLinejoin='round' /></svg>
            </button>
          )}
        </p>
        <button type='button' className={GHOST} aria-label={tx('cancel')} onClick={onClose}>×</button>
      </div>
      <div className='flex items-center gap-1 whitespace-nowrap'>
        <button type='button' className={NAV} disabled={onPrevious == null} onClick={() => onPrevious?.()}>‹ {tx('chart.previous')}</button>
        <button type='button' className={NAV} disabled={onNext == null} onClick={() => onNext?.()}>{tx('chart.next')} ›</button>
        {onNextToTreat != null && <button type='button' className={`${NAV} ml-auto font-medium text-reader-accent-text`} data-next-to-treat='' onClick={onNextToTreat}>{t('workspace.nextToTreat')} »</button>}
      </div>
      {texts.map((x) => <p key={x} className='text-sm text-reader-error-text' role='alert'>{x}</p>)}
      {/* a box whose written date is not the day its row gives it, in HDS's words */}
      {[...new Set(notReadPvs.filter((pv) => pv.state === 'open').map((pv) => boxMismatchText(pv.item.content as any, lang)).filter((x): x is string => x != null))].map((x) => <p key={x} className='text-sm text-reader-warning-text' data-reader='box-mismatch'>{x}</p>)}
      {askPvs.length > 0 && entering == null && (
        <div data-chart-ask=''>
          <AskCard
            asks={askPvs} can={can && actions != null} writes={can} undatedNote={false}
            onConfirm={(ask, stamps) => { if (actions != null) act(ask, () => (stamps.length > 0 ? actions.confirm(ask, askAt, undefined, stamps) : actions.confirm(ask, askAt))); }}
            onCorrect={(id, correction, stamps) => { if (actions != null) act([id], () => (stamps.length > 0 ? actions.correct(id, correction, askAt, undefined, stamps) : actions.correct(id, correction, askAt))); }}
            onSkip={(ask) => { if (actions != null) act(ask, () => actions.dismiss(ask, 'skip', askAt)); }}
            onEnter={actions != null && onEnter != null && dated ? (ask) => setEntering(ask) : null}
          />
        </div>
      )}
      {/* the box's sticker: its swatch on its own line, never in the codes' confirm */}
      {stampPvs.length > 0 && (
        <div className='space-y-2' data-chart-day-stamps=''>
          {stampPvs.map((pv) => {
            const s = stampOf(pv.item.content.proposal);
            const id = pv.candidateId;
            const answerable = actions != null && openStamps.includes(id);
            return (
              <div key={id} data-chart-stamp={id}>
                <p className='flex flex-wrap items-center gap-2 text-sm'>
                  <span>{tx('stamp.line', { stamp: s != null ? stampLabel(s.method, s.stamp) : lineText(pv.item.content) })}</span>
                  {s != null && <StampSwatch method={s.method} stamp={s.stamp} named={false} size={24} />}
                </p>
                {pv.state === 'confirmed' && <p className={SMALL}>{tx('state.confirmed')}</p>}
                {pv.state === 'corrected' && <p className={SMALL}>{tx('state.corrected')}</p>}
                {answerable && stampCorrecting === id && pv.item.content.proposal != null && (
                  <ValueCorrectionEditor
                    proposal={pv.item.content.proposal}
                    busy={busy}
                    onSubmit={(correction) => { act([id], () => actions!.correct(id, correction, stampAt, undefined, [id])); }}
                    onCancel={() => setStampCorrecting(null)}
                  />
                )}
                {answerable && stampCorrecting !== id && (
                  <div className='flex flex-wrap gap-1'>
                    <button type='button' className={ACT} disabled={!can || !dated} data-stamp-confirm={id} onClick={() => { act([id], () => actions!.confirm([id], stampAt, undefined, [id])); }}>{tx('stamp.confirm')}</button>
                    <button type='button' className={NAV} disabled={!can || !dated} data-stamp-change={id} onClick={() => setStampCorrecting(id)}>{tx('ask.changeStamp')}</button>
                    <button type='button' className={NAV} disabled={!can} data-stamp-skip={id} onClick={() => { act([id], () => actions!.dismiss([id], 'skip', stampAt)); }}>{tx('stamp.skip')}</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {(askPvs.length === 0 || ids.length > 0 || entering != null) && (actions != null
        ? (
          <DayEditor
            key={`${ids.join(',')}|${settled ? 'settled' : 'open'}|${entering?.join(',') ?? ''}`}
            read={open} notReadIds={entering != null ? [...entering, ...notReadIds] : notReadIds} date={day.date ?? null} hers={hers.length > 0} same={day.relation === 'same' || (settled && hers.length > 0)} herText={herText}
            initial={settled ? (hers.length > 0 ? valuesOf(hers, items) : valuesOf(read.map((pv) => ({ ...pv.item.content.proposal, streamIds: [] })), items)) : undefined} settled={settled}
            onEnter={onEnter} onReplace={onReplace} can={can && dated} busy={busy} act={act} at={editAt} actions={actions} skipIds={editIds} items={items}
          />
          )
        : <StateLine state={hers.length > 0 && day.relation !== 'differs' ? 'same' : hers.length > 0 ? 'changed' : 'done'} herText={herText} />)}
    </section>
  );
}
