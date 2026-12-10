import { useMemo, useState } from 'react';
import type { ProposedValueView } from 'hds-lib';
import { HDSFormField, MethodNotationPicker } from 'hds-forms-js';
import { RECORDED_PEAK_ITEM } from 'hds-feminine-cycle-ui';
import { conversationText as tx, type ConversationActions, type ConversationOutcome } from 'hds-forms-js/conversation';
import { useReaderUiText } from '../config';
import { useChartNotation } from '../creighton/useChartNotation';
import { ACT, NAV, SMALL, present, sameValue, type ChartCheckAct, type ChartCheckItems, type DayState } from './chartCheckParts';

/** An entry typed for a box the Reader did not read (hds-lib D77 `entries`), on the box's first part not read. */
export interface ChartCheckEntry { candidateId: string; value: { itemKey: string; type: string; content: unknown }; time: number }
/** Sends typed entries; resolves with what was refused. */
export type ChartCheckEnter = (entries: ChartCheckEntry[], shownAt: number) => Promise<ConversationOutcome>;
/** Her value of a day replaced by what the editor holds, as the host writes it (a correction she applies). */
export type ChartCheckReplace = (date: string, values: Record<string, { type: string; content: unknown }>) => Promise<void>;

/** The day's state, one line: already hers and the same, changed (her version beside), new; or done. */
export function StateLine ({ state, herText }: { state: DayState; herText: string }) {
  const t = useReaderUiText();
  const tone = state === 'same' || state === 'done' ? 'text-reader-accent-text' : state === 'changed' ? 'text-reader-warning-text' : 'text-reader-text';
  return (
    <p className={`text-sm font-medium ${tone}`} data-day-state={state}>
      {t(`workspace.state.${state}`)}{state === 'changed' && herText !== '' && <span className='font-normal'> · {t('workspace.hersDiffers', { value: herText })}</span>}
    </p>
  );
}

export interface DayEditorProps {
  read: ProposedValueView[];
  notReadIds?: string[];
  date?: string | null;
  hers: boolean;
  same: boolean;
  herText: string;
  /** The values the editor starts from when nothing of the reading is open (hers, else what was sent) */
  initial?: Record<string, unknown>;
  settled?: boolean;
  onEnter?: ChartCheckEnter;
  onReplace?: ChartCheckReplace;
  can: boolean;
  busy: boolean;
  at: number;
  skipIds: string[];
  actions: ConversationActions;
  act: ChartCheckAct;
  items: ChartCheckItems;
}

/**
 * The day in HDS's Creighton entry (hds-forms-js `MethodNotationPicker`, the Peak as HDS's field), filled with what the
 * Reader read. Her record decides the action: none, "Validate" as read or "Save" as changed; hers the same, nothing
 * unless changed; hers otherwise or changed, "Save and replace hers" (`onReplace`). "Clear": no data that day. A change
 * can be undone back to what was read.
 */
export function DayEditor ({ read, notReadIds = [], date = null, hers, same, herText, initial, settled = false, onEnter, onReplace, can, busy, act, at, actions, skipIds, items }: DayEditorProps) {
  const t = useReaderUiText();
  const notation = useChartNotation();
  const seed = useMemo(() => initial ?? Object.fromEntries(read.map((pv) => [pv.item.content.proposal.itemKey, pv.item.content.proposal.content ?? true])) as Record<string, unknown>, [read, initial]);
  const [values, setValues] = useState<Record<string, unknown>>(seed);
  const [valid, setValid] = useState(true);
  const [pickerKey, setPickerKey] = useState(0);
  const peakItem = useMemo(() => { try { return items.forKey(RECORDED_PEAK_ITEM) ?? null; } catch { return null; } }, [items]);
  const changed = Object.keys({ ...seed, ...values }).some((k) => present(seed[k]) !== present(values[k]) || (present(seed[k]) && !sameValue(seed[k], values[k])));
  const added = Object.keys(values).filter((k) => present(values[k]) && !(k in seed));
  const canAdd = notReadIds.length > 0 && onEnter != null && date != null;
  const typeOf = (k: string): string => { try { return items.forKey(k)?.eventTypes?.[0] ?? ''; } catch { return ''; } };
  const allIds = [...read.map((pv) => pv.candidateId), ...notReadIds];

  // sent as read or as changed (her record holds nothing that day)
  const send = async (): Promise<ConversationOutcome> => {
    const keep: string[] = [];
    const drop: string[] = [];
    const fixes: Array<{ id: string; correction: { itemKey: string; type: string; content: unknown } }> = [];
    for (const pv of read) {
      const p = pv.item.content.proposal;
      const v = values[p.itemKey];
      if (!present(v)) drop.push(pv.candidateId);
      else if (sameValue(v, seed[p.itemKey])) keep.push(pv.candidateId);
      else fixes.push({ id: pv.candidateId, correction: { itemKey: p.itemKey, type: p.type, content: v === true ? null : v } });
    }
    const refused: Array<{ candidateId: string; reason: string }> = [];
    const take = (out: ConversationOutcome, ids: string[]) => {
      if ('reason' in out) refused.push(...ids.map((candidateId) => ({ candidateId, reason: out.reason })));
      else refused.push(...(out.refused ?? []));
    };
    if (keep.length > 0) take(await actions.confirm(keep, at), keep);
    for (const f of fixes) take(await actions.correct(f.id, f.correction as any, at), [f.id]);
    if (drop.length > 0) take(await actions.dismiss(drop, 'skip', at), drop);
    if (added.length > 0 && onEnter != null && date != null) {
      const time = Date.parse(`${date}T12:00:00Z`) / 1000;
      const entries = added.map((k) => ({ candidateId: notReadIds[0], value: { itemKey: k, type: typeOf(k), content: values[k] === true ? null : values[k] }, time }));
      take(await onEnter(entries, at), notReadIds);
    }
    return { ok: true, refused };
  };
  // her value replaced by a correction she applies; what the Reader read is then settled here
  const replace = async (): Promise<ConversationOutcome> => {
    if (onReplace == null || date == null) return { ok: false, reason: 'failed' };
    await onReplace(date, Object.fromEntries(Object.entries(values).filter(([, v]) => present(v)).map(([k, v]) => [k, { type: typeOf(k), content: v === true ? null : v }])));
    return allIds.length > 0 ? await actions.dismiss(allIds, 'skip', at) : { ok: true, refused: [] };
  };
  const undo = () => { setValues(seed); setValid(true); setPickerKey((k) => k + 1); };
  const blocked = !can || !valid || (added.length > 0 && !hers && !canAdd);
  // the main action, shown only when it can be done (no greyed action)
  const filled = Object.values(values).some(present);
  let main: { label: string; run: () => Promise<ConversationOutcome>; ok: boolean };
  if (settled && !hers) main = { label: t('workspace.save'), run: send, ok: false }; // sent already, hers to save: nothing more here
  else if (!hers) main = { label: t(changed || read.length === 0 ? 'workspace.save' : 'workspace.validate'), run: send, ok: read.length > 0 || added.length > 0 };
  // her value is replaced only by something: what was read and differs from hers, or what was typed; never by an empty
  // form (that would take hers out: "Clear" is for the reading, not her records)
  else if ((read.length > 0 && !same) || changed) main = { label: t('workspace.saveReplace'), run: replace, ok: filled && onReplace != null };
  else main = { label: t('workspace.save'), run: send, ok: false };

  const state: DayState = settled && !hers ? 'done' : !hers ? 'new' : same && !changed ? 'same' : 'changed';
  return (
    <div className='space-y-2' data-day-editor=''>
      <StateLine state={state} herText={herText} />
      <div className='flex flex-wrap items-center gap-1'>
        {can && skipIds.length > 0 && <button type='button' className={NAV} data-day-clear='' onClick={() => { act(skipIds, () => actions.dismiss(skipIds, 'skip', at)).catch(() => {}); }}>{t('workspace.clearDay')}</button>}
        {!blocked && main.ok && <button type='button' className={ACT} data-day-main='' onClick={() => { act(allIds, main.run).catch(() => {}); }}>{main.label}</button>}
        {changed && <button type='button' className={NAV} disabled={busy} onClick={undo}>{t('workspace.undoCorrection')}</button>}
      </div>
      {notation.status !== 'ready'
        ? (notation.status === 'none' ? <p className={SMALL}>{tx('failed')}</p> : null)
        : <MethodNotationPicker key={pickerKey} notation={notation} values={values} onChange={(patch, st) => { setValues((v) => { const next = { ...v }; for (const [kk, x] of Object.entries(patch)) { if (x === undefined) delete next[kk]; else next[kk] = x; } return next; }); setValid(st.valid || st.empty); }} dayContext={{ isPeak: values[RECORDED_PEAK_ITEM] === true }} />}
      {peakItem != null && <HDSFormField key={`peak-${pickerKey}`} itemData={peakItem.data} itemKey={RECORDED_PEAK_ITEM} value={values[RECORDED_PEAK_ITEM] === true} onChange={(v: unknown) => setValues((x) => ({ ...x, [RECORDED_PEAK_ITEM]: v === true }))} />}
    </div>
  );
}
