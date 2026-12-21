import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cmcConversation } from 'hds-lib';
import type { DocumentConversation, ProposedValueView } from 'hds-lib';
import { buildCycleChart, canChart, CycleChart, daysToCheck, nextToCheck, registry } from 'hds-feminine-cycle-ui';
import type { ChartCycle, ChartDay, ChartEvent } from 'hds-feminine-cycle-ui';
import { chartDraftOf, confirmsValues, conversationText as tx, dayText, shownAtOf, StampSwatch, stampLabel, stampOf, type ChartDayRef, type ChartDraftEvent, type ChartRowRef, type ConversationActions, type ConversationOutcome } from 'hds-forms-js/conversation';
import { useReaderUiText } from '../config';
import { InZone, usePictureFocus, type PictureBox } from './Workspace';
import { notVisibleOf, reasonOf } from './PictureSync';
import { TONE_RGB, ToneLegend, ToneMark, type Tone } from './tones';
import { DayDetail } from './ChartCheckDay';
import type { ChartCheckEnter, ChartCheckReplace } from './ChartCheckEditor';
import { CARD, GHOST, OUTLINE, PRIMARY, bandOf, cx, frequencyMissing, localToday, type ChartCheckItems } from './chartCheckParts';

export type { ChartCheckItems } from './chartCheckParts';
export type { ChartCheckEntry, ChartCheckEnter, ChartCheckReplace } from './ChartCheckEditor';

const METHOD = 'creighton';
type Selected = { cycleId: string; day: number };
const CONFIRMABLE = new Set(['clear', 'check']);
// refusals that mean the data changed meanwhile: the value is shown again, not settled
const MEANWHILE = new Set(['changed-since-shown', 'answered', 'replaced', 'unknown-candidate']);

/**
 * The days of a row that can go at once: read in full, not recorded, every value open, confirmable and dated, never a box
 * with a part asked on its own card. A day sent is no longer open; a day whose send was refused for good (`settle`) is
 * left to settle on its own (perki 2026-12-10, "remove once processed": once a row's send is done, its button goes,
 * refusals included; from Easy-Monitor, Loïc's PR #9).
 */
export function rowSendDays (c: ChartCycle<any>, pvs: ReadonlyMap<string, ProposedValueView>, settle: ReadonlySet<string>): Array<ChartDay<any>> {
  return c.days.filter((d) => {
    const r = (d.draft?.ref as ChartDayRef | undefined) ?? null;
    if (r == null || d.draft?.state !== 'draft' || d.events.length > 0 || d.relation != null || r.notReadIds.length > 0 || (r.askIds ?? []).length > 0 || r.candidateIds.length === 0) return false;
    return r.candidateIds.every((id) => {
      const pv = pvs.get(id);
      return pv != null && pv.state === 'open' && !settle.has(id) && CONFIRMABLE.has(pv.item.content.status) && typeof pv.item.content.proposal?.time === 'number';
    });
  });
}

/**
 * The stickers of a row that can go at once (B-2026-12-15-3), apart from its codes (a row's send never covers a sticker, D97),
 * as hds-forms-js `ChartReview`'s sticker strip: a dated row's open stamps, each dated, whatever its codes are (open, sent,
 * handed over, confirmed). Never one changed or set aside (no longer open), nor one refused for good (`settle`): that one
 * stays on its day.
 */
export function rowStampItems (c: ChartCycle<any>, pvs: ReadonlyMap<string, ProposedValueView>, settle: ReadonlySet<string>): Array<{ day: number; id: string }> {
  if (c.startDate == null) return [];
  return c.days.flatMap((d) => ((d.draft?.ref as ChartDayRef | undefined)?.stampIds ?? []).filter((id) => {
    const pv = pvs.get(id);
    return pv != null && pv.state === 'open' && !settle.has(id) && pv.item.content.proposal != null && !cmcConversation.isUndatedGridValue(pv.item.content);
  }).map((id) => ({ day: d.day, id })));
}

export interface ChartCheckProps {
  /** The document's conversation (an HDS one, or a Reader session's `run.conversation`) */
  conversation: DocumentConversation;
  /** Where every decision goes (hds-forms-js `ConversationActions`, as `ChartReview` takes them); null: read-only */
  actions: ConversationActions | null;
  /** What the HDS model says of an item (`getHDSModel().itemsDefs`) */
  items: ChartCheckItems;
  /** Her records over the chart's span, drawn beside what was read */
  recorded?: ChartEvent[];
  /** The day of one of her records, `YYYY-MM-DD`, in her zone */
  dayOf?: (event: ChartEvent) => string | null | undefined;
  /** Today in her zone, `YYYY-MM-DD`; default today on this device */
  today?: string;
  /** The picture the anchors point into (an object URL of the copy); null: the picture zone is left to the host */
  pictureUrl?: string | null;
  /** A row-date question the host's work zone has in hand: the picture shows its marked box until a day is selected */
  rowFocus?: { id: string; anchor: { page: number; bbox?: [number, number, number, number] } | null; label: string } | null;
  /** Told when a day is selected (the host then lets go of its row focus) */
  onSelectDay?: () => void;
  lang?: string;
  /** The Reader's name, in hds-forms-js's refusals */
  contactName?: string;
  /** An item's stream (hds-forms-js `chartDraftOf`) */
  streamOf?: (itemKey: string) => string | null | undefined;
  /**
   * No correction until the initial data (each row's first day) is filled, a way to fill them. Left out: locked while a row
   * of the chart has no day.
   */
  locked?: boolean;
  /** "Fill the initial data", while locked: the host opens its row days */
  onOpenInitial?: () => void;
  /** Sends what was typed for boxes the Reader did not read (hds-lib D77 `entries`); without it nothing can be added */
  onEnter?: ChartCheckEnter;
  /** Her value of a day replaced by what the editor holds; without it "Save and replace hers" is not offered */
  onReplace?: ChartCheckReplace;
  /** The pencil on a row's first day: the host lets the row's day be changed */
  onEditRowDay?: (cycle: ChartCycle<any>) => void;
  /** Her record of a day in the method's words, beside what was read */
  herNotation?: (events: any[]) => string;
  /** Classes added to the digital chart (`hds-reader-ui-chart-check` is always there) */
  chartClassName?: string;
  /**
   * A `YYYY-MM-DD` day in words (`long`) or above its box (`short`), as `CycleChart` takes it. Default `dayInWords`: the month in
   * words ("Sep 8", "8 sept."), never two numbers whose order depends on the language (perki 2026-12-10).
   */
  formatDate?: (date: string, style: 'long' | 'short') => string;
}

/**
 * A row of a chart being curated is one line of its 35 boxes, as on paper, never broken however narrow the zone: the chart
 * scrolls sideways (perki 2026-12-10).
 */
export const ROW_BOXES = 35;

/** A calendar day (UTC) with its month in words: `short` "Sep 8" / "8 sept.", `long` "September 8, 2025" */
export function dayInWords (date: string, style: 'long' | 'short', lang?: string): string {
  const options: Intl.DateTimeFormatOptions = style === 'long' ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' };
  return new Intl.DateTimeFormat(lang ?? 'en', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

/**
 * A chart read from paper, checked day by day over three zones: the digital chart in the document zone (hds-feminine-cycle-ui
 * `CycleChart`, each day with its tone, a tap selects it), the day in hand in the work zone (its values in HDS's entry, a "?"
 * box on `AskCard`, its sticker on its own line), the rows that can go at once (their codes; apart, their open stickers,
 * `rowStampItems`), and the one picture (every box read
 * clickable, the day in hand framed, `usePictureFocus`). Built on hds-forms-js `chartDraftOf`; every decision goes through
 * `actions`.
 */
export function ChartCheck ({ conversation, actions, items, recorded = [], dayOf, today, pictureUrl = null, rowFocus = null, onSelectDay, lang, contactName, streamOf, locked: lockedGiven, onOpenInitial, onEnter, onReplace, onEditRowDay, herNotation, chartClassName, formatDate }: ChartCheckProps) {
  const t = useReaderUiText();
  const [selected, setSelected] = useState<Selected | null>(null);
  const [rowOpen, setRowOpen] = useState<string | null>(null);
  // the row whose stickers are being checked at once (B-2026-12-15-3)
  const [stampsOpen, setStampsOpen] = useState<string | null>(null);
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const seen = useRef(new Map<string, number>());
  const select = useCallback((sel: Selected | null): void => {
    setSelected(sel);
    setRowOpen(null);
    setStampsOpen(null);
    if (sel != null) onSelectDay?.();
  }, [onSelectDay]);

  // the selected day's box comes into view in the chart, whichever zone selected it
  const chartBox = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (selected == null) return;
    chartBox.current?.querySelector('.hdsfc-act[aria-current]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [selected]);

  const rep = registry.get(METHOD);
  const handOver = actions?.handOver ?? null;
  const who = handOver?.name ?? '';
  const byId = new Map<string, ChartEvent>(recorded.flatMap((e) => (typeof e.id === 'string' ? [[e.id, e] as [string, ChartEvent]] : [])));
  const draft = rep == null || !canChart(rep) ? null : chartDraftOf(conversation, { streamOf, written: (id) => byId.get(id) ?? null, ...(handOver?.sent != null ? { sent: handOver.sent } : {}), ...(handOver?.entered != null ? { entered: handOver.entered } : {}) });
  const pvs = new Map<string, ProposedValueView>(conversation.proposedValues.map((pv) => [pv.candidateId, pv]));
  const pages = new Set((draft?.rows ?? []).map((r) => (r.ref as ChartRowRef).page));
  const rowName = (ref: ChartRowRef): string => pages.size > 1 && ref.page != null ? tx('chart.rowOnPage', { page: ref.page, row: ref.row }) : tx('chart.row', { row: ref.row });
  const rows = (draft?.rows ?? []).map((r) => {
    const name = rowName(r.ref as ChartRowRef);
    return { ...r, title: r.startDate != null ? tx('chart.rowFrom', { row: name, date: dayText(r.startDate, lang) }) : name };
  });
  const locked = lockedGiven ?? rows.some((r) => r.startDate == null);
  const built = rep == null || !canChart(rep) || rows.length === 0 ? null : buildCycleChart<ChartDraftEvent | ChartEvent>(recorded, rep, { dayOf: (e) => dayOf?.(e as ChartEvent) ?? null, today: today ?? localToday(), draftRows: rows });
  const model = built == null ? null : { ...built, unplaced: built.unplaced.filter((u) => u.reason !== 'outside-rows') };
  if (model != null) {
    // a day she has only because a value of this document was written there does not differ from it
    const ownWritten = new Set(conversation.proposedValues.flatMap((pv) => (pv.writtenEventId != null ? [pv.writtenEventId] : [])));
    for (const c of model.cycles) {
      for (const d of c.days) {
        if (d.relation === 'differs' && d.events.every((e) => typeof e.id === 'string' && ownWritten.has(e.id))) delete d.relation;
      }
    }
  }

  const refOf = (day: ChartDay<any>): ChartDayRef | null => (day.draft?.ref as ChartDayRef | undefined) ?? null;
  const openOf = (ref: ChartDayRef | null): string[] => (ref?.candidateIds ?? []).filter((id) => pvs.get(id)?.state === 'open');
  // a box the chart marks "?" is asked on its own card, a to-do as the others
  const asksOf = (ref: ChartDayRef | null): string[] => (ref?.askIds ?? []).filter((id) => pvs.get(id)?.state === 'open');
  // a box's sticker, checked on its own line of the day
  const stampsOf = (ref: ChartDayRef | null): string[] => (ref?.stampIds ?? []).filter((id) => pvs.get(id)?.state === 'open');
  // 0.28.0 (data-model 4.93.0): a box outside the photo (`notVisibleIds`) is never a day to act on: nothing to confirm, never
  // in "Next to treat" nor its count; it can still be selected (`selectable`), to skip it or enter the day
  const actionable = (day: ChartDay<any>): boolean => {
    const ref = refOf(day);
    return ref != null && (openOf(ref).length > 0 || ref.notReadIds.length > 0 || asksOf(ref).length > 0 || stampsOf(ref).length > 0);
  };
  // any day with something read or a value of hers can be opened; "to check" never counts a day the same as her records
  const selectable = (day: ChartDay<any>): boolean => refOf(day) != null || (day.events?.length ?? 0) > 0;
  const toCheck = (day: ChartDay<any>): boolean => actionable(day) && !(day.relation === 'same' && (refOf(day)?.notReadIds.length ?? 0) === 0);
  const checkOpts = { actionable, toCheck };
  const shownAt = (ids: string[]): number => {
    const key = ids.map((id) => `${id}@${pvs.get(id)?.item.modified ?? ''}`).sort().join(',');
    if (!seen.current.has(key)) seen.current.set(key, shownAtOf(conversation));
    return seen.current.get(key)!;
  };
  const refusedIds = Object.keys(refused).filter((id) => pvs.get(id)?.state === 'open');
  const refusedSet = new Set(refusedIds);
  // refused for good (not the data changed meanwhile, not a failed call): its day is settled on its own, never resent with its row
  const settle = new Set(refusedIds.filter((id) => !MEANWHILE.has(refused[id]) && refused[id] !== 'failed'));
  const goNext = (): void => {
    const next = model != null ? nextToCheck(model, selected, checkOpts) : null;
    select(next != null ? { cycleId: next.cycle.id, day: next.day.day } : null);
  };
  const run = async (ids: string[], fn: () => Promise<ConversationOutcome>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    let failed: Record<string, string> = {};
    try {
      const out = await fn();
      if ('reason' in out) failed = Object.fromEntries(ids.map((id) => [id, out.reason]));
      else for (const r of out.refused ?? []) failed[r.candidateId] = r.reason;
    } catch {
      failed = Object.fromEntries(ids.map((id) => [id, 'failed']));
    } finally {
      running.current = false;
      setBusy(false);
    }
    setRefused((prev) => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return { ...next, ...failed };
    });
    return Object.keys(failed).length === 0;
  };
  const can = actions != null && !busy && confirmsValues(actions);

  const cycle = model != null && selected != null ? model.cycles.find((c) => c.id === selected.cycleId) ?? null : null;
  const day = cycle != null && selected != null ? cycle.days.find((d) => d.day === selected.day) ?? null : null;
  const list = model == null ? [] : daysToCheck(model, checkOpts);
  // previous / next: every day of the chart with something read or hers, in order (next to treat: `goNext`)
  const allDays = (model?.cycles ?? []).flatMap((c) => c.days.filter(selectable).map((d) => ({ cycleId: c.id, day: d.day })));
  const at = selected == null ? -1 : allDays.findIndex((x) => x.cycleId === selected.cycleId && x.day === selected.day);
  const prevDay = at > 0 ? allDays[at - 1] : null;
  const nextDay = at >= 0 && at < allDays.length - 1 ? allDays[at + 1] : null;

  // the rows that can go at once: their days read in full, not recorded, every value confirmable with its day
  const rowSends = (model?.cycles ?? []).flatMap((c) => {
    const ref = (c.ref as ChartRowRef | undefined) ?? null;
    if (c.row == null || ref == null || c.startDate == null || actions == null) return [];
    const eligible = rowSendDays(c, pvs, settle);
    return eligible.length === 0 ? [] : [{ cycle: c, ref, name: rowName(ref), ids: eligible.flatMap((d) => refOf(d)!.candidateIds), n: eligible.length }];
  });
  const rowSend = rowSends.find((r) => r.cycle.id === rowOpen) ?? null;
  // the rows whose stickers can go at once, apart from their codes (D97), as `ChartReview`'s sticker strip (B-2026-12-15-3)
  const rowStamps = (model?.cycles ?? []).flatMap((c) => {
    const ref = (c.ref as ChartRowRef | undefined) ?? null;
    if (c.row == null || ref == null || actions == null) return [];
    const stamps = rowStampItems(c, pvs, settle).map((x) => {
      const r = refOf(c.days.find((d) => d.day === x.day)!);
      return { ...x, anchor: r?.anchor ?? null, stamp: stampOf(pvs.get(x.id)!.item.content.proposal) };
    });
    return stamps.length === 0 ? [] : [{ cycle: c, name: rowName(ref), stamps, ids: stamps.map((x) => x.id), band: bandOf(stamps.map((x) => x.anchor)) }];
  });
  const stampRow = rowStamps.find((r) => r.cycle.id === stampsOpen) ?? null;

  // a box's state, the same on the picture and in the chart: a problem to settle (not read, refused, recorded otherwise by
  // her, row not dated, a "?" open), a value to check (HDS's `check`, a frequency missing, a sticker), one read with
  // confidence (`clear`), done (nothing open: sent, confirmed, corrected, set aside)
  const codesTone = (c: ChartCycle<any>, d: ChartDay<any>): Tone | null => {
    const r = refOf(d);
    // 0.28.0: a box outside the photo has no tone of a value: its cell is hatched (hds-feminine-cycle-ui `not-visible`)
    if (notVisibleOf(r, conversation)) return null;
    if (r != null && asksOf(r).length > 0) return 'problem';
    // nothing of the reading left on the day (settled) but her record: done
    if (r == null || r.candidateIds.length + r.notReadIds.length === 0) return (d.events?.length ?? 0) > 0 ? 'done' : null;
    if ([...r.candidateIds, ...r.notReadIds].some((id) => refusedSet.has(id)) || r.notReadIds.some((id) => pvs.get(id)?.state === 'open') || d.relation === 'differs' || c.startDate == null) return 'problem';
    // the same as her records: nothing to check
    if (d.relation === 'same' && r.notReadIds.length === 0) return 'done';
    const open = r.candidateIds.map((id) => pvs.get(id)).filter((pv): pv is ProposedValueView => pv?.state === 'open');
    if (open.some((pv) => pv.item.content.status !== 'clear' || frequencyMissing(pv.item.content))) return 'check';
    return open.length > 0 ? 'sure' : 'done';
  };
  // a sticker still to check makes the box one to check, unless something worse is open; a box whose codes are all settled
  // (sent, handed over, confirmed, the same as hers) stays done, its sticker flagged apart (B-2026-12-14-42: a row handed
  // over sends its codes, never its stickers, D97)
  const toneHere = (c: ChartCycle<any>, d: ChartDay<any>): Tone | null => {
    const tone = codesTone(c, d);
    const r = refOf(d);
    if (stampsOf(r).length === 0 || (tone === 'done' && (r?.candidateIds.length ?? 0) > 0)) return tone;
    return tone == null || tone === 'sure' || tone === 'done' ? 'check' : tone;
  };
  const stampOpenHere = (d: ChartDay<any>, tone: Tone | null): boolean => tone === 'done' && stampsOf(refOf(d)).length > 0;
  const boxes: PictureBox[] = (model?.cycles ?? []).flatMap((c) => c.days.flatMap((d) => {
    const r = refOf(d);
    const bbox = r?.anchor?.bbox;
    if (r == null || bbox == null) return [];
    const reason = reasonOf(r, conversation);
    const tone = toneHere(c, d);
    const stampOpen = stampOpenHere(d, tone);
    const note = reason != null ? t(`reason.${reason}`) : stampOpen ? t('workspace.stampOpen') : null;
    // 0.28.0: a box outside the photo is drawn only with a `bbox` (above), hatched
    const notVisible = notVisibleOf(r, conversation);
    return [{ key: `${c.id}:${d.day}`, bbox, tone, note, ...(stampOpen ? { stampOpen } : {}), ...(notVisible ? { notVisible } : {}), label: [c.title, tx('chart.day', { n: d.day }), d.date != null ? dayText(d.date, lang) : null].filter(Boolean).join(' · ') }];
  }));
  const dayRef = day != null ? refOf(day) : null;
  const dayReason = dayRef != null ? reasonOf(dayRef, conversation) : null;
  const dayAnchor = dayRef?.anchor ?? null;
  const focusAnchor = dayAnchor ?? rowSend?.ref.anchor ?? stampRow?.band ?? rowFocus?.anchor ?? null;
  const focusLabel = day != null ? boxes.find((b) => b.key === `${cycle!.id}:${day.day}`)?.label ?? '' : rowSend != null ? rowSend.name : stampRow != null ? stampRow.name : rowFocus?.label ?? '';
  const pick = useCallback((key: string) => {
    const at = key.lastIndexOf(':');
    select({ cycleId: key.slice(0, at), day: Number(key.slice(at + 1)) });
  }, [select]);
  usePictureFocus(pictureUrl == null
    ? null
    : { id: 'chart-check', url: pictureUrl, anchor: focusAnchor == null ? null : { page: focusAnchor.page, bbox: focusAnchor.bbox }, label: focusLabel, reason: dayReason, boxes, selectedKey: selected == null ? null : `${selected.cycleId}:${selected.day}`, onPick: pick });

  if (model == null) return null;

  const renderDay = (d: ChartDay<any>, c: ChartCycle<any>): ReactNode => {
    const r = refOf(d);
    const tone = toneHere(c, d);
    const refusedHere = r != null && [...r.candidateIds, ...r.notReadIds, ...(r.stampIds ?? []), ...(r.notVisibleIds ?? [])].some((id) => refusedSet.has(id));
    // a sticker validated (confirmed or changed) is flagged on its day, green, while the day's codes may still be open
    const stampDone = tone !== 'done' && (r?.stampIds ?? []).some((id) => ['confirmed', 'corrected'].includes(pvs.get(id)?.state ?? ''));
    // its codes settled, its sticker still to check: flagged yellow on its own line (B-2026-12-14-42)
    const stampOpen = stampOpenHere(d, tone);
    if (tone == null && !refusedHere && !stampDone) return null;
    return (
      <>
        {tone != null && <ToneMark tone={tone} reason={r == null ? null : reasonOf(r, conversation)} />}
        {stampDone && <span className='mt-0.5 block h-1.5 w-full rounded-full' style={{ background: `rgb(${TONE_RGB.done})` }} data-stamp-done='' title={t('workspace.stampDone')}><span className='sr-only'>{t('workspace.stampDone')}</span></span>}
        {stampOpen && <span className='mt-0.5 block h-1.5 w-full rounded-full' style={{ background: `rgb(${TONE_RGB.check})` }} data-stamp-open='' title={t('workspace.stampOpen')}><span className='sr-only'>{t('workspace.stampOpen')}</span></span>}
        {refusedHere && <span className='block text-xs font-bold text-reader-error-text' data-chart-refused=''><span aria-hidden='true'>!</span><span className='sr-only'>{tx('chart.refusedMark')}</span></span>}
      </>
    );
  };

  return (
    <div className='space-y-3' data-chart-check=''>
      {refusedIds.length > 0 && <p className='text-sm text-reader-error-text' role='status'>{refusedIds.length === 1 ? tx('chart.refusedOne') : tx('chart.refused', { n: refusedIds.length })}</p>}
      {locked && (
        <div className='rounded-md border border-reader-warning-text bg-reader-surface p-3 text-sm text-reader-text' role='note' data-chart-locked=''>
          <p>{t('workspace.initialFirst')}</p>
          {onOpenInitial != null && <button type='button' className={cx(OUTLINE, 'mt-2')} onClick={onOpenInitial}>{t('workspace.initialFill')}</button>}
        </div>
      )}
      {!locked && (cycle != null && day != null
        ? (
          <DayDetail
            key={`${cycle.id}:${day.day}`}
            cycle={cycle} day={day} dayRef={dayRef} reason={dayReason} pvs={pvs} lang={lang} contactName={contactName}
            can={can} actions={actions} busy={busy} refused={refused} items={items}
            shownAt={shownAt} onEnter={onEnter} onReplace={onReplace} onEditRowDay={onEditRowDay} herNotation={herNotation}
            act={async (ids, fn) => { if (await run(ids, fn)) goNext(); }}
            onPrevious={prevDay == null ? null : () => select(prevDay)}
            onNext={nextDay == null ? null : () => select(nextDay)}
            onNextToTreat={list.length > 0 ? goNext : null}
            onClose={() => select(null)}
          />
          )
        : (
          <div className='flex flex-wrap items-center gap-2'>
            {list.length > 0 && <button type='button' className={OUTLINE} data-next-to-treat='' onClick={goNext}>{t('workspace.nextToTreat')}</button>}
          </div>
          ))}
      {!locked && rowSends.length > 0 && actions != null && (
        <div className='space-y-2' data-chart-row-sends=''>
          {rowSends.map((r) => (rowOpen !== r.cycle.id
            ? (
              <button key={r.cycle.id} type='button' className={cx(OUTLINE, 'flex')} disabled={!can} onClick={() => { setSelected(null); setStampsOpen(null); setRowOpen(r.cycle.id); }}>
                {handOver != null ? (r.n === 1 ? tx('handOver.rowSendOne', { row: r.name, name: who }) : tx('handOver.rowSend', { row: r.name, n: r.n, name: who })) : (r.n === 1 ? tx('chart.rowConfirmOne', { row: r.name }) : tx('chart.rowConfirm', { row: r.name, n: r.n }))}
              </button>
              )
            : (
              <div key={r.cycle.id} className={cx(CARD, 'space-y-2')} data-chart-row-check={r.cycle.id}>
                <p className='text-sm'>{handOver != null ? tx('handOver.rowCheck', { n: r.n, row: r.name, name: who }) : tx('chart.rowCheck', { n: r.n, row: r.name })}</p>
                <div className='flex flex-wrap gap-2'>
                  <button type='button' className={PRIMARY} disabled={!can} onClick={async () => { await run(r.ids, () => actions.confirm(r.ids, shownAt(r.ids))); setRowOpen(null); }}>
                    {handOver != null ? (r.n === 1 ? tx('handOver.rowYesOne', { row: r.name, name: who }) : tx('handOver.rowYes', { n: r.n, row: r.name, name: who })) : (r.n === 1 ? tx('chart.rowYesOne', { row: r.name }) : tx('chart.rowYes', { n: r.n, row: r.name }))}
                  </button>
                  <button type='button' className={GHOST} disabled={busy} onClick={() => setRowOpen(null)}>{tx('cancel')}</button>
                </div>
              </div>
              )))}
        </div>
      )}
      {!locked && rowStamps.length > 0 && actions != null && (
        <div className='space-y-2' data-chart-row-stamps=''>
          {rowStamps.map((r) => {
            const n = r.ids.length;
            if (stampsOpen !== r.cycle.id) {
              return (
                <button key={r.cycle.id} type='button' className={cx(OUTLINE, 'flex')} disabled={!can} data-chart-stamps-confirm={r.cycle.id} onClick={() => { setSelected(null); setRowOpen(null); setStampsOpen(r.cycle.id); }}>
                  {handOver != null ? t(n === 1 ? 'workspace.rowStampsSend_one' : 'workspace.rowStampsSend_other', { row: r.name, count: n, name: who }) : t(n === 1 ? 'workspace.rowStamps_one' : 'workspace.rowStamps_other', { row: r.name, count: n })}
                </button>
              );
            }
            const strip = t('workspace.rowStampsStrip', { row: r.name });
            return (
              <div key={r.cycle.id} className={cx(CARD, 'space-y-2')} data-chart-stamps-check={r.cycle.id}>
                <p className='text-sm'>{handOver != null ? t('workspace.rowStampsCheckSend', { row: r.name, name: who }) : t('workspace.rowStampsCheck', { row: r.name })}</p>
                <ul className='flex flex-wrap gap-1' aria-label={strip}>
                  {r.stamps.map((x) => (
                    <li key={x.id}>
                      <button
                        type='button' className={cx(GHOST, 'px-1')} data-chart-stamp-swatch={x.id}
                        aria-label={t('workspace.stampDay', { n: x.day, stamp: x.stamp != null ? stampLabel(x.stamp.method, x.stamp.stamp) : '' })}
                        onClick={() => select({ cycleId: r.cycle.id, day: x.day })}
                      >
                        {x.stamp != null && <StampSwatch method={x.stamp.method} stamp={x.stamp.stamp} named={false} size={20} />}
                        <span aria-hidden='true' className='ml-1 text-xs'>{x.day}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className='flex flex-wrap gap-2'>
                  <button type='button' className={PRIMARY} disabled={!can} data-chart-stamps-yes={r.cycle.id} onClick={async () => { await run(r.ids, () => actions.confirm(r.ids, shownAt(r.ids), undefined, r.ids)); setStampsOpen(null); }}>
                    {handOver != null ? t(n === 1 ? 'workspace.rowStampsYesSend_one' : 'workspace.rowStampsYesSend_other', { count: n, name: who }) : t(n === 1 ? 'workspace.rowStampsYes_one' : 'workspace.rowStampsYes_other', { count: n })}
                  </button>
                  <button type='button' className={GHOST} disabled={busy} onClick={() => setStampsOpen(null)}>{tx('cancel')}</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <InZone zone='document'>
        <div ref={chartBox}>
          <div className='mb-2'><ToneLegend /></div>
          <CycleChart model={model} columns={ROW_BOXES} lang={lang} formatDate={formatDate ?? ((d, s) => dayInWords(d, s, lang))} onActivateDay={(c, d) => select({ cycleId: c.id, day: d.day })} actionable={selectable} toCheck={toCheck} selected={selected} className={cx('hds-reader-ui-chart-check', chartClassName)} renderDay={renderDay} draftMarks='none' />
        </div>
      </InZone>
    </div>
  );
}
