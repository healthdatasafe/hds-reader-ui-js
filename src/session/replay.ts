import { isRecording, pathPattern, pathUnder, samePath, type Recording, type RecordingEntry } from './recording';

/** A request a recording did not expect: the replay stops there, loudly. */
export class ReplayMismatchError extends Error {
  readonly expected: { seq: number; method: string; path: string } | null;
  readonly got: { method: string; path: string };
  constructor (expected: RecordingEntry | null, got: { method: string; path: string }) {
    super(expected == null
      ? `replay: no recorded request left for ${got.method} ${got.path}`
      : `replay: request ${expected.seq} was ${expected.method} ${expected.path}, got ${got.method} ${got.path}`);
    this.name = 'ReplayMismatchError';
    this.expected = expected == null ? null : { seq: expected.seq, method: expected.method, path: expected.path };
    this.got = got;
  }
}

export interface ReplayFetch {
  (input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  /** Requests served so far. */
  readonly served: number;
  /** Requests left in the recording. */
  readonly left: number;
}

/**
 * A fake `fetch` that answers each request with the recording's next one, in order, matched on method and path pattern
 * (session and document ids rewritten; whatever the endpoint's path prefix, the recording's or the replaying one's). Give the client `pollMs: 0`: it then runs the 202 → poll → answer path through the
 * recorded polls. Recorded GETs the replaying client does not make (fewer polls, a recorder's last read before its DELETE)
 * are skipped; a write out of order, or a request past the end, throws `ReplayMismatchError`.
 */
export function replayFetch (recording: Recording, opts: { base?: string } = {}): ReplayFetch {
  if (!isRecording(recording)) throw new Error('replay: not a hds-reader-recording/1');
  const entries = [...recording.entries].sort((a, b) => a.seq - b.seq);
  let at = 0;
  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const got = { method: (init?.method ?? 'GET').toUpperCase(), path: pathPattern(pathUnder(url, opts.base)) };
    const matches = (e: RecordingEntry) => e.method === got.method && samePath(e.path, got.path);
    let i = at;
    // recorded reads this client did not make (an extra poll, a last GET before the DELETE) are skipped; never a write
    while (i < entries.length && !matches(entries[i]) && entries[i].method === 'GET') i += 1;
    const next = entries[i] ?? null;
    if (next == null || !matches(next)) throw new ReplayMismatchError(entries[at] ?? null, got);
    at = i + 1;
    if (next.error != null || next.status === 0) throw new TypeError(`replay: request ${next.seq} failed (${next.error ?? 'network'})`);
    return new Response(next.responseJson == null ? null : JSON.stringify(next.responseJson), {
      status: next.status,
      headers: { 'content-type': 'application/json' }
    });
  };
  Object.defineProperty(f, 'served', { get: () => at });
  Object.defineProperty(f, 'left', { get: () => entries.length - at });
  return f as ReplayFetch;
}
