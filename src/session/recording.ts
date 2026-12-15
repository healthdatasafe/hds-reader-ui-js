/**
 * A Reader session recorded at the `fetch` layer, so a run can be replayed with the real hds-lib client (`replayFetch`).
 * What is kept: the sequence, method, path pattern (ids rewritten), request JSON, the document's hash, media type and
 * size, the HTTP status, the response JSON and the time it took. Never the `Authorization` header, never a document's bytes,
 * never the answer's `quota` (the key's own use that day: a recording may become a public fixture, and a replay ignores it).
 */

export const RECORDING_FORMAT = 'hds-reader-recording/1';

/** The document a request sent: its hash and size, never its bytes. */
export interface RecordedDocument { sha256: string; mediaType: string; size: number }

export interface RecordingEntry {
  /** Order the requests were made in, from 1. */
  seq: number;
  method: string;
  /** The path under the endpoint, ids rewritten: `/sessions/:session/documents/:document/read`. */
  path: string;
  requestJson?: unknown;
  document?: RecordedDocument;
  /** HTTP status; 0 when the request failed before an answer (`error`). */
  status: number;
  responseJson: unknown;
  elapsedMs: number;
  /** Set when the request failed before an answer (a network error). */
  error?: string;
}

/** A versioned run of the session API, JSON as is. */
export interface Recording {
  format: typeof RECORDING_FORMAT;
  /** The engine's version: its `GET /status`, else the values' `extraction.engineVersion`. */
  engineVersion: string | null;
  /** The KB that read: the draft's `kb.version`, else the values' `extraction.kbVersion`. */
  kbVersion: string | null;
  /** Invented data only (fixtures). */
  synthetic?: boolean;
  /** Written by hand, not recorded from an engine. */
  handWritten?: boolean;
  entries: RecordingEntry[];
}

export function createRecording (meta: Partial<Omit<Recording, 'format' | 'entries'>> = {}): Recording {
  return { format: RECORDING_FORMAT, engineVersion: null, kbVersion: null, ...meta, entries: [] };
}

/** The document a submission lists (readable first), or a draft's. */
export function documentIdOf (results: any): string | null {
  if (typeof results?.documentId === 'string') return results.documentId;
  const docs: any[] = Array.isArray(results?.documents) ? results.documents : [];
  const d = docs.find((x) => x?.readable !== false) ?? docs[0];
  return typeof d?.documentId === 'string' ? d.documentId : null;
}

/**
 * The session a recording was taken in and the document it read, as its answers name them (0.24.0), so a run can be
 * taken up again (`useReaderRun`'s `resume`); null when it opened none, listed no document, or deleted the session last.
 */
export function sessionOfRecording (recording: Recording): { sessionId: string; documentId: string } | null {
  let sessionId: string | null = null;
  let documentId: string | null = null;
  for (const e of [...recording.entries].sort((a, b) => a.seq - b.seq)) {
    if (e.status < 200 || e.status >= 300) continue;
    if (e.method === 'DELETE' && /^\/sessions\/[^/]+$/.test(pathPattern(e.path))) { sessionId = null; documentId = null; continue; }
    const j = e.responseJson as { session?: unknown; results?: { session?: unknown } } | null;
    if (j == null || typeof j !== 'object') continue;
    const s = typeof j.results?.session === 'string' ? j.results.session : typeof j.session === 'string' ? j.session : null;
    if (s != null && s !== sessionId) { sessionId = s; documentId = null; }
    documentId = documentIdOf(j.results) ?? documentId;
  }
  return sessionId != null && documentId != null ? { sessionId, documentId } : null;
}

/** Whether a value is a recording this library reads. */
export function isRecording (x: unknown): x is Recording {
  const r = x as Recording | null;
  return r != null && typeof r === 'object' && r.format === RECORDING_FORMAT && Array.isArray(r.entries);
}

/**
 * A path with its session and document ids rewritten, so a replay matches whatever ids it hands out. Also under a prefix
 * a recording kept by mistake (`/reader/sessions/x` → `/reader/sessions/:session`).
 */
export function pathPattern (path: string): string {
  return path
    .replace(/(^|\/)sessions\/[^/?]+/, '$1sessions/:session')
    .replace(/\/documents\/[^/?]+/, '/documents/:document');
}

/** The path of a URL or of a path, absolute or relative (`/reader`): resolved against a placeholder origin. */
function pathnameOf (url: string): string {
  try {
    return new URL(url, 'http://relative.invalid').pathname;
  } catch {
    return url.split(/[?#]/)[0];
  }
}

/**
 * The path of a URL under the endpoint's own path (`https://h/base/sessions/x` → `/sessions/x`), the endpoint absolute or
 * relative (`/reader`, a dev proxy: `/reader/sessions/x` → `/sessions/x`).
 */
export function pathUnder (url: string, base?: string): string {
  let path = pathnameOf(url);
  if (base != null) {
    const prefix = pathnameOf(base).replace(/\/+$/, '');
    if (prefix !== '' && (path === prefix || path.startsWith(prefix + '/'))) path = path.slice(prefix.length);
  }
  return path === '' ? '/' : path;
}

/**
 * Whether a recorded path and a requested one name the same call: equal once ids are rewritten, or one is the other under
 * a prefix (a recording kept with its endpoint's prefix, `/reader/sessions/:session`, or one replayed without `base`).
 */
export function samePath (recorded: string, got: string): boolean {
  const a = pathPattern(recorded);
  const b = pathPattern(got);
  if (a === b) return true;
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return short !== '/' && short.startsWith('/') && long.endsWith(short);
}

/** The SHA-256 of bytes, hex (WebCrypto). */
export async function sha256Hex (bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const urlOf = (input: RequestInfo | URL): string => typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

function headerOf (headers: HeadersInit | undefined, name: string): string | undefined {
  if (headers == null) return undefined;
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  const list = Array.isArray(headers) ? headers : Object.entries(headers);
  return list.find(([k]) => k.toLowerCase() === name)?.[1];
}

/** The versions a response names: the draft's KB, else its values' extraction. */
function versionsOf (json: any): { engineVersion?: string; kbVersion?: string } {
  const r = json?.results;
  const out: { engineVersion?: string; kbVersion?: string } = {};
  if (typeof r?.kb?.version === 'string') out.kbVersion = r.kb.version;
  const extraction = Array.isArray(r?.values) ? r.values.find((v: any) => v?.extraction != null)?.extraction : undefined;
  if (out.kbVersion == null && typeof extraction?.kbVersion === 'string') out.kbVersion = extraction.kbVersion;
  if (typeof extraction?.engineVersion === 'string') out.engineVersion = extraction.engineVersion;
  return out;
}

const now = (): number => (globalThis.performance?.now?.() ?? Date.now());

/**
 * `baseFetch` that appends every request it makes to `sink` (in request order). `base`: the endpoint, so paths are kept
 * relative to it. The `Authorization` header is never read; a binary body is kept as its SHA-256, media type and size.
 */
export function recordingFetch (baseFetch: typeof fetch, sink: Recording, opts: { base?: string } = {}): typeof fetch {
  let seq = sink.entries.reduce((n, e) => Math.max(n, e.seq), 0);
  const add = (entry: RecordingEntry): void => {
    const at = sink.entries.findIndex((e) => e.seq > entry.seq);
    if (at === -1) sink.entries.push(entry);
    else sink.entries.splice(at, 0, entry);
  };
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    seq += 1;
    const entry: RecordingEntry = {
      seq,
      method: (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase(),
      path: pathPattern(pathUnder(urlOf(input), opts.base)),
      status: 0,
      responseJson: null,
      elapsedMs: 0
    };
    const body = init?.body;
    if (body instanceof Uint8Array || body instanceof ArrayBuffer) {
      const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
      entry.document = { sha256: await sha256Hex(bytes), mediaType: headerOf(init?.headers, 'content-type') ?? 'application/octet-stream', size: bytes.byteLength };
    } else if (typeof body === 'string') {
      try { entry.requestJson = JSON.parse(body); } catch { entry.requestJson = null; }
    }
    const t0 = now();
    let res: Response;
    try {
      res = await baseFetch(input, init);
    } catch (e) {
      entry.elapsedMs = Math.round(now() - t0);
      entry.error = (e as Error)?.name ?? 'Error';
      add(entry);
      throw e;
    }
    entry.elapsedMs = Math.round(now() - t0);
    entry.status = res.status;
    try { entry.responseJson = await res.clone().json(); } catch { entry.responseJson = null; }
    if (entry.responseJson != null && typeof entry.responseJson === 'object') delete (entry.responseJson as { quota?: unknown }).quota;
    const v = versionsOf(entry.responseJson);
    if (v.kbVersion != null) sink.kbVersion = v.kbVersion;
    if (v.engineVersion != null && sink.engineVersion == null) sink.engineVersion = v.engineVersion;
    add(entry);
    return res;
  }) as typeof fetch;
}
