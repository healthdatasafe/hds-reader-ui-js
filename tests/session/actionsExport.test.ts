import { describe, it, expect, vi } from 'vitest';
import { readerSession } from 'hds-lib';
import { chartDraftOf } from 'hds-forms-js/conversation';
import { createDecisionStore, withDecisions, writtenOf } from '../../src/session/decisions';
import { sessionActions, toAnswerIn } from '../../src/session/sessionActions';
import { correctionExport } from '../../src/session/correctionExport';
import { sha256Hex } from '../../src/session/recording';
import { BYTES, fixture, noon } from './helpers';

const lastDraft = (): any => (fixture('chart-row-date').entries[6].responseJson as any).results;
const L = { itemKey: 'body-vulva-bleeding', type: 'ratio/proportion', content: 0.35 };
const mucus = (code: string) => ({ itemKey: 'body-vulva-mucus-inspect', type: 'vulva-mucus-inspect/9d-vector', content: { vectors: {}, source: { key: 'creighton', sourceData: code } } });

/** The last draft with a "?" box (D110, data-model 4.77.0) on row 1, box 5: `ask`, `marked-unsure`, its reading proposed. */
const draftWithAsk = (): any => {
  const d = structuredClone(lastDraft());
  const g = d.values.find((v: any) => v.candidateId === 'g-1-1');
  d.values.push({ ...structuredClone(g), candidateId: 'a-1-5', grid: { row: 1, column: 5 }, status: 'ask', reason: 'marked-unsure', printed: { label: '5', value: '10KL ?' }, proposal: { ...mucus('10KL'), time: g.proposal.time + 4 * 86400 } });
  return d;
};
const proposedOf = (view: any) => () => readerSession.toDocumentConversation(view, 'd-synth-chart-1', { at: 1 }).proposedValues;

function fakeSession (answer =vi.fn(async () => ({ session: 's', status: 'read', results: lastDraft(), cost: [] }))) {
  return { answer, open: vi.fn(), submit: vi.fn(), read: vi.fn(), draft: vi.fn(), identify: vi.fn(), settleIdentity: vi.fn(), status: vi.fn(), close: vi.fn() } as any;
}

describe('sessionActions', () => {
  it('sends answers to the session API and keeps value decisions in the local store', async () => {
    const session = fakeSession();
    const store = createDecisionStore();
    const onEnvelope = vi.fn();
    const actions = sessionActions({ session, sessionId: 's1', documentId: 'd1', store, onEnvelope, proposedValues: proposedOf(lastDraft()) });

    expect(await actions.confirm(['g-1-1'], 1)).toEqual({ ok: true });
    expect(await actions.correct('g-1-2', L, 1, 'a note never kept')).toEqual({ ok: true });
    expect(await actions.dismiss(['g-1-3'], 'skip', 1)).toEqual({ ok: true });
    expect(session.answer).not.toHaveBeenCalled();
    expect(store.all()).toEqual([
      { candidateId: 'g-1-1', action: 'confirm' },
      { candidateId: 'g-1-2', action: 'correct', correction: L },
      { candidateId: 'g-1-3', action: 'skip' }
    ]);

    expect(await actions.answer('q-row-1', { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'day' }, 1, 'never sent')).toEqual({ ok: true });
    expect(session.answer).toHaveBeenCalledWith('s1', 'd1', [{ questionId: 'q-row-1', action: 'confirm', day: '2026-01-05' }], undefined);
    expect(onEnvelope).toHaveBeenCalledTimes(1);
  });

  it('answers a refusal with its code', async () => {
    const err = Object.assign(new Error('refused'), { innerObject: { reason: 'busy', status: 409 } });
    const actions = sessionActions({ session: fakeSession(vi.fn(async () => { throw err; })), sessionId: 's', documentId: 'd', store: createDecisionStore(), proposedValues: () => [] });
    expect(await actions.answer('q', { action: 'skip' }, 1)).toEqual({ ok: false, reason: 'busy' });
  });

  it('confirms and corrects only a value of a confirmable status: an `ask`, a part not read, an unknown candidate are refused', async () => {
    const store = createDecisionStore();
    const actions = sessionActions({ session: fakeSession(), sessionId: 's', documentId: 'd', store, proposedValues: proposedOf(draftWithAsk()) });
    // a row confirm reaching the "?" box (hds-forms-js before 0.87.0 draws it as a value read)
    expect(await actions.confirm(['g-1-1', 'a-1-5', 'n-1-4', 'nope'], 1)).toEqual({
      ok: true,
      refused: [{ candidateId: 'a-1-5', reason: 'status' }, { candidateId: 'n-1-4', reason: 'status' }, { candidateId: 'nope', reason: 'unknown-candidate' }]
    });
    expect(await actions.correct('a-1-5', mucus('10C'), 1)).toEqual({ ok: true, refused: [{ candidateId: 'a-1-5', reason: 'status' }] });
    expect(await actions.correct('n-1-4', mucus('6C'), 1)).toEqual({ ok: true, refused: [{ candidateId: 'n-1-4', reason: 'status' }] });
    // `Not sure` is always hers
    expect(await actions.dismiss(['a-1-5'], 'skip', 1)).toEqual({ ok: true });
    expect(store.all()).toEqual([{ candidateId: 'g-1-1', action: 'confirm' }, { candidateId: 'a-1-5', action: 'skip' }]);
  });

  it('lays no confirm or correct over a value not confirmable: it stays open', () => {
    const conv = readerSession.toDocumentConversation(draftWithAsk(), 'd-synth-chart-1', { at: 1 });
    const over = withDecisions(conv, [{ candidateId: 'a-1-5', action: 'confirm' }, { candidateId: 'n-1-4', action: 'correct', correction: mucus('6C') }, { candidateId: 'g-1-1', action: 'confirm' }]);
    expect(Object.fromEntries(over.proposedValues.map((p) => [p.candidateId, p.state]))).toEqual({ 'g-1-1': 'confirmed', 'g-1-2': 'open', 'g-1-3': 'open', 'n-1-4': 'open', 'a-1-5': 'open' });
    expect(withDecisions(conv, [{ candidateId: 'a-1-5', action: 'skip' }]).proposedValues.find((p) => p.candidateId === 'a-1-5')?.state).toBe('skipped');
  });

  it('maps a choice and an unknown day', () => {
    expect(toAnswerIn('q', { action: 'choose', option: 'o2' })).toEqual({ questionId: 'q', action: 'choose', option: 'o2' });
    expect(toAnswerIn('q', { action: 'confirm', time: noon('2026-01-05'), timePrecision: 'unknown' })).toEqual({ questionId: 'q', action: 'confirm' });
  });

  it('lays the decisions over the draft: chartDraftOf draws a correction as edited', () => {
    const conv = readerSession.toDocumentConversation(lastDraft(), 'd-synth-chart-1', { at: 1 });
    const decisions = [{ candidateId: 'g-1-1', action: 'confirm' as const }, { candidateId: 'g-1-2', action: 'correct' as const, correction: L }];
    const over = withDecisions(conv, decisions);
    expect(over.proposedValues.map((p) => p.state)).toEqual(['confirmed', 'corrected', 'open', 'open']);
    const draft = chartDraftOf(over, { written: writtenOf(decisions), today: '2026-02-01' });
    expect(draft.rows).toHaveLength(1);
    const days = draft.rows[0].days;
    expect(days.find((d) => d.day === 2)).toMatchObject({ state: 'edited', events: [{ content: 0.35 }] });
    expect(days.find((d) => d.day === 1)?.state).toBe('draft');
  });

  it('notifies on change and forgets an undone decision', () => {
    const store = createDecisionStore();
    const seen = vi.fn();
    const stop = store.subscribe(seen);
    store.decide([{ candidateId: 'a', action: 'confirm' }]);
    store.decide([{ candidateId: 'a', action: 'skip' }]);
    expect(store.all()).toEqual([{ candidateId: 'a', action: 'skip' }]);
    store.undo('a');
    stop();
    store.decide([{ candidateId: 'b', action: 'confirm' }]);
    expect(seen).toHaveBeenCalledTimes(3);
  });
});

describe('the correction export', () => {
  it('gives per box the codes read and kept, the outcome and a reason code; the chart by its hash', async () => {
    const recording = fixture('chart-row-date');
    const out = await correctionExport(recording, [
      { candidateId: 'g-1-1', action: 'confirm' },
      { candidateId: 'g-1-2', action: 'correct', correction: L, why: 'reader-doubt' },
      { candidateId: 'g-1-3', action: 'skip' },
      // a part not read is not confirmable: a correct of it decided nothing
      { candidateId: 'n-1-4', action: 'correct', correction: mucus('6C') }
    ]);
    expect(out).toEqual({
      format: 'hds-reader-corrections/1',
      chartIdHash: recording.entries[1].document?.sha256,
      engineVersion: '0.54.1',
      kbVersion: '1.4.0',
      boxes: [
        { page: 1, row: 1, column: 1, read: '10KL X2', kept: '10KL X2', outcome: 'as-proposed' },
        { page: 1, row: 1, column: 2, read: 'M', kept: 'L', outcome: 'corrected', why: 'reader-doubt' },
        { page: 1, row: 1, column: 3, read: 'P', kept: null, outcome: 'dropped' },
        { page: 1, row: 1, column: 4, read: null, kept: null, outcome: 'undecided' }
      ]
    });
  });

  it('counts a confirm of a "?" box (`ask`) as nothing decided, a skip of it as dropped', async () => {
    const run = { view: draftWithAsk(), document: { bytes: BYTES } };
    const confirmed = await correctionExport(run, [{ candidateId: 'a-1-5', action: 'confirm' }]);
    expect(confirmed.boxes.find((b) => b.column === 5)).toEqual({ page: 1, row: 1, column: 5, read: '10KL', kept: null, outcome: 'undecided' });
    const skipped = await correctionExport(run, [{ candidateId: 'a-1-5', action: 'skip' }]);
    expect(skipped.boxes.find((b) => b.column === 5)).toEqual({ page: 1, row: 1, column: 5, read: '10KL', kept: null, outcome: 'dropped' });
  });

  it('holds no date, no printed text and no free text, whatever the decisions carry', async () => {
    const out = await correctionExport({ view: lastDraft(), document: { bytes: BYTES } }, [
      { candidateId: 'g-1-1', action: 'correct', correction: mucus('seen on 2026-01-05, ask her'), why: 'she said it was a typo' },
      { candidateId: 'g-1-2', action: 'correct', correction: { ...L, content: 0.35, clientData: { note: 'free text 2026-01-06' } } as any }
    ]);
    expect(out.chartIdHash).toBe(await sha256Hex(BYTES));
    const json = JSON.stringify(out);
    expect(json).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(json).not.toMatch(/ask her|typo|free text|note|printed|label|bbox|anchor|time/);
    expect(out.boxes[0]).toEqual({ page: 1, row: 1, column: 1, read: '10KL X2', kept: '?', outcome: 'corrected' });
    for (const b of out.boxes) expect(Object.keys(b).sort()).toEqual(expect.arrayContaining(['column', 'kept', 'outcome', 'page', 'read', 'row']));
  });

  it('needs the chart: no hash, no export', async () => {
    await expect(correctionExport({ view: lastDraft() }, [])).rejects.toThrow(/no chart hash/);
  });
});
