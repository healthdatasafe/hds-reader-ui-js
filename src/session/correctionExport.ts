import type { DraftView } from 'hds-lib';
import { CHART_STAMP_ITEM } from 'hds-feminine-cycle-ui';
import { notationOf } from '../creighton/notation';
import { isRecording, sha256Hex, type Recording } from './recording';
import { isConfirmableStatus, STATUS_ASK, type ValueDecision } from './decisions';

/** What became of a box: every part kept as read, one corrected, all set aside, or not decided yet. */
export type BoxOutcome = 'as-proposed' | 'corrected' | 'dropped' | 'undecided';

/** One box of the grid: its place and codes only. */
export interface CorrectionBox {
  page: number;
  row: number;
  column: number;
  /** The code read (`L 10KL x2 P`), its stamp apart (`readStamp`); null when nothing but a stamp, or nothing, was read. */
  read: string | null;
  /** The code kept, its stamp apart (`keptStamp`); null when dropped or not decided, or only a stamp was kept. */
  kept: string | null;
  /** 0.16.1: the stamp read on the box, by its id (`green`, `red`, `white-baby`…), when there is one. */
  readStamp?: string;
  /** 0.16.1: the stamp kept, by its id, when there is one (and the box decided). */
  keptStamp?: string;
  outcome: BoxOutcome;
  /** The decision's reason code, when given. */
  why?: string;
}

/** A chart's corrections for the Reader's KB work (plan 148 H6): codes only, no picture, no date, no free text. */
export interface CorrectionExport {
  format: 'hds-reader-corrections/1';
  /** SHA-256 of the chart's bytes. */
  chartIdHash: string;
  engineVersion: string | null;
  kbVersion: string | null;
  boxes: CorrectionBox[];
}

/** What a run gives the export: the draft, the bytes (hashed here) or their hash, the versions. */
export interface RunForExport {
  view: DraftView | null;
  document?: { bytes: Uint8Array } | null;
  chartIdHash?: string;
  engineVersion?: string | null;
  kbVersion?: string | null;
}

/** A token of the notation: a mucus code (`10KL`), a letter (`L`, `VL`, `P`, `AD`), a frequency (`x2`). */
const TOKEN = /^(?:\d{1,2}[A-Z]{0,5}|[A-Z]{1,3}|[xX]\d)$/;
const isCode = (s: string): boolean => { const t = s.split(' '); return t.length <= 6 && t.every((x) => TOKEN.test(x)); };
/** A reason code: lower-case words joined by `-`. */
const WHY = /^[a-z][a-z0-9]*(-[a-z0-9]+){0,5}$/;

/** A stamp's id (the method's `stampChoices`): lower-case words joined by `-`; anything else is not exported. */
const STAMP = /^[a-z][a-z0-9]*(-[a-z0-9]+){0,4}$/;

type PartEvent = { streamIds: string[]; content: unknown };
const isStamp = (e: PartEvent): boolean => e.streamIds.includes(CHART_STAMP_ITEM);

/** A box's code without its stamp (the stamp is said apart, `stampOf`): `notationOf` would add it as `(Green)`. */
const codeOf = (events: PartEvent[]): string | null => {
  const parts = events.filter((e) => !isStamp(e));
  if (parts.length === 0) return null;
  let code: string;
  try { code = notationOf(parts); } catch { return '?'; }
  if (code === '') return null;
  return isCode(code) ? code : '?';
};

/** A box's stamp by its id, or `?` for one that is not of the id form; undefined for none. */
const stampOf = (events: PartEvent[]): string | undefined => {
  const stamp = (events.find(isStamp)?.content as { stamp?: unknown } | null | undefined)?.stamp;
  if (stamp == null) return undefined;
  return typeof stamp === 'string' && STAMP.test(stamp) ? stamp : '?';
};

/** The last draft of a recording: the last answer whose results are a draft. */
function lastView (r: Recording): DraftView | null {
  for (let i = r.entries.length - 1; i >= 0; i -= 1) {
    const res = (r.entries[i].responseJson as { results?: any } | null)?.results;
    if (res != null && Array.isArray(res.values) && Array.isArray(res.questions)) return res as DraftView;
  }
  return null;
}

const NOT_DRAWN = new Set(['replaced']);

/**
 * A chart's corrections from a recording or a run and the operator's decisions: per box its page, row and column, the code
 * read, the code kept, the outcome and the reason code; a stamp apart, by its id (`readStamp`, `keptStamp`, 0.16.1). Only
 * codes: a value that would not print as one is `?`; no date, no printed text, no note, no picture.
 */
export async function correctionExport (source: Recording | RunForExport, decisions: readonly ValueDecision[]): Promise<CorrectionExport> {
  let view: DraftView | null;
  let chartIdHash: string | null = null;
  let engineVersion: string | null;
  let kbVersion: string | null;
  if (isRecording(source)) {
    view = lastView(source);
    chartIdHash = source.entries.find((e) => e.document != null)?.document?.sha256 ?? null;
    engineVersion = source.engineVersion;
    kbVersion = source.kbVersion;
  } else {
    view = source.view;
    chartIdHash = source.chartIdHash ?? (source.document?.bytes != null ? await sha256Hex(source.document.bytes) : null);
    engineVersion = source.engineVersion ?? null;
    kbVersion = source.kbVersion ?? (view as { kb?: { version?: string } } | null)?.kb?.version ?? null;
  }
  if (chartIdHash == null) throw new Error('correctionExport: no chart hash (no document recorded or given)');

  const all = new Map(decisions.map((d) => [d.candidateId, d]));
  const values =(view?.values ?? []).filter((v) => v?.grid != null && Number.isInteger(v.grid.row) && Number.isInteger(v.grid.column) && !NOT_DRAWN.has(v.state));
  const replaced = new Set(values.map((v) => v.replaces).filter((x): x is string => typeof x === 'string'));
  // a `confirm` or `correct` of a value not confirmable (`unmapped`, an `ask` with no reading, R8) decided nothing: the box
  // stays undecided; a "?" box with a reading (0.16.0) is answered like any other
  const answerable = new Set(values.filter((v) => isConfirmableStatus(v.status) || (v.status === STATUS_ASK && v.proposal != null)).map((v) => v.candidateId));
  const by = new Map([...all].filter(([id, d]) => (d.action !== 'confirm' && d.action !== 'correct') || answerable.has(id)));
  const boxes = new Map<string, { page: number; row: number; column: number; parts: Array<Record<string, any>> }>();
  for (const v of values) {
    if (replaced.has(v.candidateId)) continue;
    const page = typeof v.anchor?.page === 'number' ? v.anchor.page : 1;
    const key = `${page}:${v.grid.row}:${v.grid.column}`;
    const box = boxes.get(key) ?? { page, row: v.grid.row, column: v.grid.column, parts: [] as Array<Record<string, any>> };
    box.parts.push(v);
    boxes.set(key, box);
  }

  const event = (p: { itemKey?: unknown; content?: unknown } | undefined) =>
    typeof p?.itemKey === 'string' ? [{ streamIds: [p.itemKey], content: p.content }] : [];
  const out: CorrectionBox[] = [...boxes.values()].sort((a, b) => a.page - b.page || a.row - b.row || a.column - b.column).map((box) => {
    const readEvents = box.parts.flatMap((v) => event(v.proposal));
    const read = codeOf(readEvents);
    const readStamp = stampOf(readEvents);
    const decided = box.parts.map((v) => by.get(v.candidateId)).filter((d): d is ValueDecision => d != null);
    const kept = box.parts.flatMap((v) => {
      const d = by.get(v.candidateId);
      if (d?.action === 'confirm') return event(v.proposal);
      if (d?.action === 'correct') return event(d.correction);
      return [];
    });
    const outcome: BoxOutcome = decided.length === 0
      ? 'undecided'
      : decided.some((d) => d.action === 'correct') ? 'corrected' : decided.every((d) => d.action !== 'confirm') ? 'dropped' : 'as-proposed';
    const why = decided.map((d) => d.why).find((w): w is string => typeof w === 'string' && WHY.test(w));
    const keptStamp = outcome === 'undecided' ? undefined : stampOf(kept);
    return {
      page: box.page,
      row: box.row,
      column: box.column,
      read,
      kept: outcome === 'undecided' ? null : codeOf(kept),
      ...(readStamp != null ? { readStamp } : {}),
      ...(keptStamp != null ? { keptStamp } : {}),
      outcome,
      ...(why != null ? { why } : {})
    };
  });
  return { format: 'hds-reader-corrections/1', chartIdHash, engineVersion, kbVersion, boxes: out };
}
