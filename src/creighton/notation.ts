import { CHART_STAMP_ITEM, RECORDED_PEAK_ITEM, stampChoices } from 'hds-feminine-cycle-ui';
import { localizeText } from 'hds-lib';
import { NOTATION_ITEMS, bleedingOf, type Cell, type NotationRecord } from './draft';
import { creighton, mucusItem } from './rows';
import { METHOD } from './stamps';
import { INTERCOURSE_ITEM } from './mapping';

const has = (e: any, stream: string) => e.streamIds?.includes(stream) === true;
const live = (events: any[]) => events.filter((e) => e.trashed !== true);

/** The bleeding letter of an entry: the method's notation entry for that item and value. */
function letterOf (e: any): string | undefined {
  for (const b of creighton().spec.bleedingNotation ?? []) {
    if (has(e, b.itemKey) && (b.value == null ? e.content == null || e.content === true : e.content === b.value)) return b.code;
  }
  return undefined;
}

/** A day's values in the paper's notation: bleeding letter, code and frequency, P; the stamp's name in brackets. */
export function notationOf (events: any[]): string {
  const day = live(events);
  const mucus = day.find((e) => has(e, mucusItem()))?.content?.source;
  const code = mucus?.key === METHOD ? [mucus.sourceData, mucus.annotations?.frequency].filter(Boolean).join(' ') : mucus != null ? '?' : '';
  const stamp = day.find((e) => has(e, CHART_STAMP_ITEM))?.content?.stamp;
  const label = stamp == null ? '' : localizeText(stampChoices(creighton()).find((c) => c.id === stamp)?.label as any) || stamp;
  return [...day.map(letterOf).filter(Boolean), code, day.some((e) => has(e, RECORDED_PEAK_ITEM)) ? 'P' : '', label === '' ? '' : `(${label})`].filter((x) => x !== '').join(' ');
}

/** Her entries of a day as a cell of the editor: the picker's record from her own contents, the Peak, the stamp. */
export function cellOf (events: any[]): Cell {
  const day = live(events);
  const record: NotationRecord = {};
  const mucus = day.find((e) => has(e, mucusItem()));
  if (mucus != null) record[mucusItem()] = mucus.content;
  for (const e of day) {
    const key = NOTATION_ITEMS.find((k) => k !== mucusItem() && has(e, k));
    if (key != null && record[key] == null) record[key] = e.content ?? true;
  }
  const letter = day.map(letterOf).find(Boolean);
  return {
    row: 0,
    day: 0,
    printed: { raw: notationOf(day.filter((e) => !has(e, CHART_STAMP_ITEM))), bleeding: letter == null || bleedingOf(letter) == null ? [] : [letter], peak: day.some((e) => has(e, RECORDED_PEAK_ITEM)), intercourse: day.some((e) => has(e, INTERCOURSE_ITEM)), other: [] },
    status: 'clear',
    reasons: [],
    stamp: day.find((e) => has(e, CHART_STAMP_ITEM))?.content?.stamp ?? '',
    ...(Object.keys(record).length === 0 ? {} : { record })
  };
}
