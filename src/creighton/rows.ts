import { buildCycleChart, CHART_STAMP_ITEM, CYCLE_START_ITEM, RECORDED_PEAK_ITEM, registry, type ChartDay, type Representation } from 'hds-feminine-cycle-ui';
import { dayOf } from './load';
import { MAX_DAYS, dateOf } from './draft';
import { METHOD } from './stamps';

/**
 * Rows of a chart view. A row begins where the paper's row began (the source of each loaded value says it) or
 * where a cycle start was recorded; never at a first day of bleeding we would guess (OQ-07). What a day shows is
 * the shared library's.
 */
export interface ChartRow { startDate: string; /** Its last charted day. */ endDate: string; basis: 'recorded' | 'charted' | 'other' }

const SOURCE = /:document:[^:]+:\d+-(\d+)-/;
const has = (e: any, stream: string) => e.streamIds?.includes(stream) === true;
/**
 * A value saved from a Reader check (data-model 4.51.0, HDS D76): its paper column is `hdsSourceGrid.column`, read only
 * beside `hdsSourceAnchor` (the value's place on the picture).
 */
const gridColumn = (e: any): number | null => {
  const column = e.clientData?.hdsSourceAnchor == null ? null : e.clientData?.hdsSourceGrid?.column;
  return Number.isInteger(column) && column >= 1 && column <= MAX_DAYS ? column : null;
};
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86400000;

export const creighton = (): Representation => {
  const rep = registry.get(METHOD);
  if (rep == null) throw new Error('no representation');
  return rep;
};

/** The method's mucus item, as its representation consumes it. */
export const mucusItem = (): string => {
  const key = creighton().spec.consumes.find((c) => c.role === 'mucus')?.itemKey;
  if (key == null) throw new Error('no mucus item');
  return key;
};

/** The records a cycle chart draws, as HDS's chart review reads them: the method's items, the Peak, the stamp, the cycle start. */
export const chartedItems = (): string[] => [...new Set([...creighton().spec.consumes.map((c) => c.itemKey), RECORDED_PEAK_ITEM, CHART_STAMP_ITEM, CYCLE_START_ITEM])];

/** Her day of an event; null when it is known to a month or a year only, or not at all. */
const dayOn = (e: any, timeZone: string): string | null => (['month', 'year', 'unknown'].includes(e.clientData?.hdsTimePrecision) ? null : dayOf(e.time, timeZone));

function rowsOf (events: any[], timeZone: string, today: string): ChartRow[] {
  const days = new Set<string>();
  const starts = new Map<string, ChartRow['basis']>();
  for (const e of events) {
    const date = dayOn(e, timeZone);
    if (date == null || date > today || e.clientData?.hdsBasis === 'predicted') continue;
    days.add(date);
    const day = SOURCE.exec(String(e.clientData?.sourceKey ?? ''))?.[1] ?? gridColumn(e);
    if (day != null) { const s = dateOf(date, 2 - Number(day)); if (!starts.has(s)) starts.set(s, 'charted'); }
    if (has(e, CYCLE_START_ITEM)) starts.set(date, 'recorded');
  }
  const rows: ChartRow[] = [];
  for (const date of [...days].sort()) {
    const begin = [...starts.keys()].filter((s) => s <= date).sort().pop();
    const row = rows[rows.length - 1];
    if (row != null && (begin == null || begin <= row.startDate) && dayNumber(date) - dayNumber(row.startDate) < MAX_DAYS) row.endDate = date;
    else if (begin != null && begin !== row?.startDate && dayNumber(date) - dayNumber(begin) < MAX_DAYS) rows.push({ startDate: begin, endDate: date, basis: starts.get(begin) ?? 'other' });
    else rows.push({ startDate: date, endDate: date, basis: 'other' });
  }
  return rows;
}

/** The rows and what is drawn on them; `model.cycles` has one per row, in the same order. `titleOf`: a row's heading, in the host's words. */
export function chartOf (events: any[], timeZone: string, today: string = dayOf(Date.now() / 1000, timeZone), titleOf?: (row: ChartRow) => string) {
  const items = chartedItems();
  const charted = events.filter((e) => e.trashed !== true && items.some((s) => has(e, s)));
  const rows = rowsOf(charted, timeZone, today);
  // the library's own rows (hds-feminine-cycle-ui 0.18): one model, a heading per row; only a Peak a person recorded is drawn (no `computedPeak`)
  return { rows, model: buildCycleChart<any>(charted, creighton(), { dayOf: (e) => dayOn(e, timeZone), today, rows: rows.map((r) => ({ id: r.startDate, startDate: r.startDate, endDate: r.endDate, ...(titleOf != null ? { title: titleOf(r) } : {}) })) }) };
}

const filled = (d: ChartDay) => d.code != null || d.bleeding.some((b) => b.none !== true) || d.peak != null || d.stamp != null || d.otherMethods.length > 0;

export function summarize (events: any[], timeZone: string) {
  const { cycles } = chartOf(events, timeZone).model;
  return { rows: cycles.length, days: cycles.reduce((n, c) => n + c.days.filter(filled).length, 0) };
}
