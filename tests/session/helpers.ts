import { getHDSModel } from 'hds-lib';
import type { DraftView } from 'hds-lib';
import type { Recording } from '../../src/session/recording';
import rowDate from '../../fixtures/session/chart-row-date.json';
import busyError from '../../fixtures/session/chart-busy-error.json';
import liveCreighton from '../../fixtures/session/live-s-creighton-0003.json';

const FIXTURES: Record<string, unknown> = { 'chart-row-date': rowDate, 'chart-busy-error': busyError, 'live-s-creighton-0003': liveCreighton };

/** A fixture recording, fresh each time (a test may mutate it). */
export const fixture = (name: 'chart-row-date' | 'chart-busy-error' | 'live-s-creighton-0003'): Recording => structuredClone(FIXTURES[name]) as Recording;

export const ENDPOINT = 'https://reader.example/base';
/** Invented bytes, never a real document. */
export const BYTES = new TextEncoder().encode('SYNTHETIC-CHART-BYTES-0001');
export const DOC = { bytes: BYTES, mediaType: 'image/png' };
/** 12:00 UTC of a day, in seconds. */
export const noon = (day: string) => Date.parse(`${day}T12:00:00Z`) / 1000;

/** The document id of the synthetic fixtures. */
export const ABOUT = 'd-synth-chart-1';

/** A dated grid of two rows as a session gives it once row 1 is answered: row 1 dated (3 boxes), row 2 asked. */
export function twoRowView (): DraftView {
  const anchor = (row: number, column: number) => ({ attachmentId: 'att-1', page: 1, bbox: [column * 2, row * 10, 2, 8] });
  const extraction = { engine: 'hds-reader', backend: 'vision', kbVersion: '1.4.0', engineVersion: '0.54.1' };
  const bleeding = (id: string, row: number, column: number, day?: string): any => ({
    candidateId: id,
    grid: { row, column },
    anchor: anchor(row, column),
    printed: { label: String(column), value: 'M' },
    proposal: { itemKey: 'body-vulva-bleeding', type: 'ratio/proportion', content: 0.55, ...(day != null ? { time: noon(day), clientData: { hdsTimePrecision: 'day' } } : {}) },
    status: 'check',
    extraction,
    state: 'open'
  });
  const question = (row: number, state: string): any => ({ questionId: `q-row-${row}`, code: 'which-row-date', state, answerable: true, context: { grid: { row, column: 1 }, anchor: anchor(row, 1) } });
  return {
    documentId: ABOUT,
    values: [bleeding('g-1-1', 1, 1, '2026-01-05'), bleeding('g-1-2', 1, 2, '2026-01-06'), bleeding('g-1-3', 1, 3, '2026-01-07'), bleeding('u-2-1', 2, 1), bleeding('u-2-2', 2, 2)],
    questions: [question(1, 'answered'), question(2, 'open')],
    notices: []
  } as any;
}

/** The items of the session fixtures, by key: their event type and form type. */
const FIXTURE_ITEMS: Record<string, { type: string; form: string }> = {
  'body-vulva-mucus-inspect': { type: 'vulva-mucus-inspect/9d-vector', form: 'composite' },
  'body-vulva-bleeding': { type: 'ratio/proportion', form: 'number' },
  'fertility-cycles-peak-day': { type: 'activity/plain', form: 'checkbox' }
};

/**
 * hds-lib's model with the fixtures' items only, enough for `checkValueProposal` (a host loads the real one); returns
 * the restore. The model's own getters come back once the stand-ins are deleted.
 */
export function fakeModel (): () => void {
  const m: any = getHDSModel();
  const stand: Record<string, unknown> = {
    itemsDefs: {
      forKey: (key: string) => {
        const it = FIXTURE_ITEMS[key];
        return it == null ? null : { key, isSystem: false, isAttachments: false, eventTypes: [it.type], data: { key, streamId: key, type: it.form, label: { en: key } } };
      }
    },
    eventTypes: { getEventTypeDefinition: (type: string) => (Object.values(FIXTURE_ITEMS).some((it) => it.type === type) ? {} : null) },
    streams: { isExplicitGrantOnly: () => false }
  };
  for (const [k, value] of Object.entries(stand)) Object.defineProperty(m, k, { value, configurable: true });
  return () => { for (const k of Object.keys(stand)) delete m[k]; };
}
