import { readerSession } from 'hds-lib';
import type { ReaderSessionClient } from 'hds-lib';
import { createRecording, recordingFetch, type Recording } from './recording';
import { replayFetch } from './replay';

export interface ReaderClientOptions {
  /** The sessions server, e.g. `https://demo-reader-s.datasafe.dev` (in replay, only used to cut paths). */
  endpoint: string;
  /** The application key (live). Sent in the `Authorization` header only; never recorded. */
  appKey?: string;
  mode: 'live' | 'replay';
  /** Replay: the run to serve. Live: where to record (default: a new recording). */
  recording?: Recording;
  /** Live: the `fetch` to use (default `globalThis.fetch`). */
  fetchImpl?: typeof fetch;
  /** Live: between two polls of a step (hds-lib default 5000 ms). Replay always polls with 0. */
  pollMs?: number;
  /** How long a step is polled (hds-lib default 10 min). */
  timeoutMs?: number;
  /** Live: record the run (default true). */
  record?: boolean;
}

export interface ReaderClient {
  /** hds-lib's session client over the chosen `fetch`: it polls `reading` steps itself. */
  session: ReaderSessionClient;
  mode: 'live' | 'replay';
  /** The run being recorded (live), or replayed. Null live with `record: false`. */
  recording: Recording | null;
  /**
   * The engine's version: its `GET /status` (live, once; null when not reachable, e.g. no CORS on `/status`), else what the
   * recording holds.
   */
  engineVersion: () => Promise<string | null>;
  /** Live: where the quota state is asked (`useRunQuota`), never through the recording. It holds the key: never log it. */
  quotaServer?: { baseUrl: string; key: string; fetch: typeof fetch };
}

/** The Reader's session API, live or replayed: hds-lib's `sessionClient` plus a `fetch` choice. */
export function createReaderClient (o: ReaderClientOptions): ReaderClient {
  if (o.mode === 'replay') {
    if (o.recording == null) throw new Error('createReaderClient: replay needs a recording');
    const recording = o.recording;
    const session = readerSession.sessionClient({
      baseUrl: o.endpoint,
      key: 'replay',
      fetch: replayFetch(recording, { base: o.endpoint }),
      pollMs: 0,
      ...(o.timeoutMs != null ? { timeoutMs: o.timeoutMs } : {})
    });
    return { session, mode: 'replay', recording, engineVersion: async () => recording.engineVersion };
  }
  if (typeof o.appKey !== 'string' || o.appKey === '') throw new Error('createReaderClient: live needs an app key');
  const base = o.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const recording = o.record === false ? null : (o.recording ?? createRecording());
  const session = readerSession.sessionClient({
    baseUrl: o.endpoint,
    key: o.appKey,
    fetch: recording == null ? base : recordingFetch(base, recording, { base: o.endpoint }),
    ...(o.pollMs != null ? { pollMs: o.pollMs } : {}),
    ...(o.timeoutMs != null ? { timeoutMs: o.timeoutMs } : {})
  });
  let asked: Promise<string | null> | null = null;
  const engineVersion = async (): Promise<string | null> => {
    asked ??= (async () => {
      try {
        const res = await base(o.endpoint.replace(/\/+$/, '') + '/status', { method: 'GET' });
        const json: any = res.ok ? await res.json() : null;
        const v = typeof json?.version === 'string' ? json.version : null;
        if (v != null && recording != null) recording.engineVersion = v;
        return v ?? recording?.engineVersion ?? null;
      } catch {
        return recording?.engineVersion ?? null;
      }
    })();
    return await asked;
  };
  return { session, mode: 'live', recording, engineVersion, quotaServer: { baseUrl: o.endpoint, key: o.appKey, fetch: base } };
}
