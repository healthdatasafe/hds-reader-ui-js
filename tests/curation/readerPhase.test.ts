import { describe, it, expect } from 'vitest';
import { cmcConversation } from 'hds-lib';
import { readerHoldOf, readerPhaseOf, type ReaderPhase } from '../../src/curation/readerPhase';

describe('readerPhaseOf', () => {
  it('maps every CMC task-status of a document sent (no status yet, or an unknown one: being read, R8)', () => {
    const expected: Record<string, ReaderPhase> = { received: 'being-read', reading: 'being-read', 'on-hold': 'being-read', 'awaiting-answers': 'read', done: 'read', error: 'failed' };
    expect(Object.keys(expected).sort()).toEqual([...cmcConversation.TASK_STATUSES].sort());
    for (const [status, phase] of Object.entries(expected)) {
      expect(readerPhaseOf(status), status).toBe(phase);
      expect(readerPhaseOf({ status, sent: true }), status).toBe(phase);
    }
    for (const s of [null, undefined, 'something-new']) expect(readerPhaseOf(s)).toBe('being-read');
  });
  it('maps every session status', () => {
    const expected: Record<string, ReaderPhase> = { opened: 'launching', prepared: 'launching', reading: 'being-read', 'on-hold': 'being-read', 'awaiting-answers': 'read', read: 'read', 'identity-pending': 'read', 'not-mine': 'read', error: 'failed', closed: 'being-read' };
    for (const [status, phase] of Object.entries(expected)) expect(readerPhaseOf({ status }), status).toBe(phase);
  });
  it('takes the host\'s flags: not sent, launching, checked (which wins)', () => {
    expect(readerPhaseOf({})).toBe('not-read');
    expect(readerPhaseOf({ status: null, sent: false })).toBe('not-read');
    expect(readerPhaseOf({ status: null, sent: true })).toBe('being-read');
    expect(readerPhaseOf({ launching: true })).toBe('launching');
    expect(readerPhaseOf({ status: 'error', launching: true })).toBe('launching');
    for (const status of [null, 'reading', 'done', 'error']) expect(readerPhaseOf({ status, checked: true, launching: true })).toBe('checked');
  });
  it('reads a useReaderRun run as it is (status, phase, step)', () => {
    const run = (phase: string, status: string | null, step: string | null = null) => readerPhaseOf({ phase, status, step });
    expect(run('idle', null)).toBe('not-read');
    expect(run('working', null, 'open')).toBe('launching');
    expect(run('done', 'opened', 'open')).toBe('launching');
    expect(run('working', 'opened', 'submit')).toBe('launching');
    expect(run('done', 'prepared', 'submit')).toBe('launching');
    expect(run('working', 'prepared', 'read')).toBe('being-read');
    expect(run('busy', 'prepared', 'read')).toBe('being-read');
    expect(run('on-hold', 'on-hold', 'read')).toBe('being-read');
    expect(run('done', 'awaiting-answers', 'read')).toBe('read');
    expect(run('working', 'awaiting-answers', 'answer')).toBe('being-read');
    expect(run('done', 'read', 'answer')).toBe('read');
    expect(run('error', 'error', 'read')).toBe('failed');
    expect(run('error', null, 'open')).toBe('failed');
    expect(run('closed', 'closed')).toBe('not-read');
    expect(run('closed', null)).toBe('not-read');
  });
});

describe('readerHoldOf', () => {
  it('says why a document being read waits, from a status or a run', () => {
    expect(readerHoldOf({ status: 'on-hold', holdCode: 'daily-limit' })).toEqual({ code: 'daily-limit' });
    expect(readerHoldOf({ status: 'on-hold' })).toEqual({ code: null });
    expect(readerHoldOf({ phase: 'on-hold', status: 'on-hold', holdCode: 'monthly-limit' })).toEqual({ code: 'monthly-limit' });
    expect(readerHoldOf({ phase: 'busy', status: 'prepared' })).toEqual({ code: 'busy' });
  });
  it('is null when nothing waits', () => {
    for (const i of [null, undefined, {}, { status: 'reading' }, { status: 'on-hold', checked: true, holdCode: 'busy' }, { phase: 'working', status: 'on-hold', step: 'read', holdCode: 'busy' }, { phase: 'done', status: 'read' }]) expect(readerHoldOf(i)).toBeNull();
  });
});
