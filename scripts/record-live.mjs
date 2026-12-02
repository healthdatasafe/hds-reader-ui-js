#!/usr/bin/env node
/**
 * Records a live Reader session on a synthetic chart into a fixture (`hds-reader-recording/1`), with the library's own
 * `createReaderClient` and `recordingFetch`: open (training off) → submit → read (polled) → answer the row dates from the
 * chart's truth (`--answer-rows`) → final GET → DELETE. Synthetic charts only; the app key is read from a file and never
 * printed or written. The file written is checked (no key, no Authorization header, the document as hash, type and size
 * only) and deleted if the check fails. `--dry-run` replays a fixture instead of calling the network.
 *
 *   READER_KEY_FILE=~/reader-key.json npm run record:live -- --chart fixtures/practice-charts/chart-01.png --answer-rows
 */
import { existsSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const LIB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_ENDPOINT = 'https://demo-reader-s.datasafe.dev';
const PRACTICE = ['fixtures', 'practice-charts'];
const SYNTHETIC = ['fixtures', 'synthetic-chart.png'];
const READER_CHARTS = ['fixtures', 'reader-charts'];
const SESSIONS = ['fixtures', 'session'];
const DEFAULT_REPLAY = 'fixtures/session/chart-row-date.json';
const MEDIA = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.pdf': 'application/pdf' };

/** A refusal: printed as is (never holds the key), exit 2. */
export class Refused extends Error {
  constructor (message) { super(message); this.name = 'Refused'; }
}

/** The real path of an existing file or directory, else of its nearest existing parent with the rest appended. */
function realOf (p) {
  if (existsSync(p)) return realpathSync(p);
  const parent = dirname(p);
  return parent === p ? p : resolve(realOf(parent), basename(p));
}

const inside = (child, dir) => {
  const r = relative(dir, child);
  return r !== '' && !r.startsWith('..') && !isAbsolute(r);
};

/**
 * The chart to send: a file under `fixtures/practice-charts/` or `fixtures/reader-charts/` (synthetic charts the Reader
 * team gave), or `fixtures/synthetic-chart.png`. Anything else is refused.
 */
export function resolveChart (path, { lib = LIB, cwd = process.cwd() } = {}) {
  if (typeof path !== 'string' || path === '') throw new Refused('--chart is required (a synthetic chart of fixtures/)');
  const real = realOf(resolve(cwd, path));
  const practice = realOf(resolve(lib, ...PRACTICE));
  const readerCharts = realOf(resolve(lib, ...READER_CHARTS));
  const synthetic = realOf(resolve(lib, ...SYNTHETIC));
  if (real !== synthetic && !inside(real, practice) && !inside(real, readerCharts)) {
    throw new Refused(`--chart ${path}: synthetic charts only (fixtures/practice-charts/, fixtures/reader-charts/ or fixtures/synthetic-chart.png)`);
  }
  const mediaType = MEDIA[extname(real).toLowerCase()];
  if (mediaType == null) throw new Refused(`--chart ${path}: not a chart (png, jpeg or pdf)`);
  if (!existsSync(real) || !statSync(real).isFile()) throw new Refused(`--chart ${path}: no such file`);
  return { path: real, mediaType, name: relative(lib, real).split(sep).join('/') };
}

/** Where the recording goes: a `.json` under `fixtures/session/`. An existing file is kept unless `force`. */
export function resolveOut (path, { lib = LIB, cwd = process.cwd(), force = false } = {}) {
  if (typeof path !== 'string' || path === '') throw new Refused('--out is required (a .json under fixtures/session/)');
  const real = realOf(resolve(cwd, path));
  if (!inside(real, realOf(resolve(lib, ...SESSIONS)))) throw new Refused(`--out ${path}: must be under fixtures/session/`);
  if (extname(real) !== '.json') throw new Refused(`--out ${path}: must be a .json file`);
  if (existsSync(real) && !force) throw new Refused(`--out ${path}: exists (--force to replace it)`);
  return real;
}

/** The app key of a JSON file `{ "appKey": "…" }`, outside the library's tree. Its content is never echoed. */
export function readKey (file, { lib = LIB, cwd = process.cwd() } = {}) {
  if (typeof file !== 'string' || file === '') throw new Refused('READER_KEY_FILE (or --key-file) is required: a JSON file { "appKey": "…" }');
  const path = resolve(cwd, file.replace(/^~(?=$|\/)/, process.env.HOME ?? '~'));
  if (!existsSync(path)) throw new Refused('the key file does not exist');
  if (inside(realOf(path), realOf(lib))) throw new Refused('the key file is inside the library: keep it outside any repository');
  let json;
  try { json = JSON.parse(readFileSync(path, 'utf8')); } catch { throw new Refused('the key file is not JSON'); }
  const key = json?.appKey;
  if (typeof key !== 'string' || key.trim() === '') throw new Refused('the key file has no "appKey" string');
  return key.trim();
}

/** The truth of a practice chart, or null (`synthetic-chart.png` has none). */
export function truthOf (chartName, { lib = LIB } = {}) {
  const file = resolve(lib, ...PRACTICE, 'truth.json');
  if (!existsSync(file)) return null;
  const all = JSON.parse(readFileSync(file, 'utf8'));
  return all.find((c) => `fixtures/practice-charts/${c.file}` === chartName) ?? null;
}

/** The day the truth gives the box a `which-row-date` question points at (its row, its column, 1 when none), or null. */
export function truthDay (truth, question) {
  const grid = question?.context?.grid;
  const row = truth?.rows?.find((r) => r.row === grid?.row);
  const column = Number.isInteger(grid?.column) ? grid.column : 1;
  const day = row?.days?.[column - 1]?.date;
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

/** The open `which-row-date` questions the truth answers, as the session API takes them. */
export function rowAnswers (view, truth, asked = new Set()) {
  if (truth == null) return [];
  const out = [];
  for (const q of view?.questions ?? []) {
    if (q.code !== 'which-row-date' || q.state !== 'open' || q.answerable === false || asked.has(q.questionId)) continue;
    const day = truthDay(truth, q);
    if (day != null) out.push({ questionId: q.questionId, action: 'confirm', day });
  }
  return out;
}

const HEX64 = /^[0-9a-f]{64}$/;

/** What is wrong with a written recording (empty: nothing). Never quotes the key. */
export function selfCheck (text, key) {
  const problems = [];
  if (typeof key === 'string' && key !== '' && text.includes(key)) problems.push('the app key is in the file');
  if (/bearer\s/i.test(text)) problems.push('a Bearer token is in the file');
  let rec;
  try { rec = JSON.parse(text); } catch { return [...problems, 'not JSON']; }
  const walk = (x) => {
    if (x == null || typeof x !== 'object') return;
    for (const [k, v] of Object.entries(x)) {
      if (/^(authorization|headers)$/i.test(k)) problems.push(`a "${k}" field is in the file`);
      walk(v);
    }
  };
  walk(rec);
  if (rec?.format !== 'hds-reader-recording/1' || !Array.isArray(rec?.entries)) return [...problems, 'not a hds-reader-recording/1'];
  if (rec.synthetic !== true || rec.handWritten !== false) problems.push('not marked "synthetic": true, "handWritten": false');
  for (const e of rec.entries) {
    const sent = e.method === 'POST' && /\/documents$/.test(e.path ?? '');
    if (sent && e.document == null) problems.push(`entry ${e.seq}: a document sent without its hash`);
    if (sent && e.requestJson !== undefined) problems.push(`entry ${e.seq}: a document sent with a body`);
    if (e.document == null) continue;
    const d = e.document;
    const keys = Object.keys(d).sort().join(',');
    if (keys !== 'mediaType,sha256,size' || !HEX64.test(d.sha256) || typeof d.mediaType !== 'string' || !Number.isInteger(d.size)) {
      problems.push(`entry ${e.seq}: the document holds more than sha256, mediaType and size`);
    }
  }
  return problems;
}

/** Writes the recording, checks it, and deletes it when the check fails. */
export function writeChecked (out, recording, key) {
  const text = JSON.stringify(recording, null, 2) + '\n';
  writeFileSync(out, text);
  const problems = selfCheck(readFileSync(out, 'utf8'), key);
  if (problems.length > 0) {
    unlinkSync(out);
    throw new Refused(`self-check failed, ${relative(LIB, out)} deleted: ${problems.join('; ')}`);
  }
}

export function parseArgs (argv, env = process.env) {
  const o = {
    endpoint: env.READER_ENDPOINT || DEFAULT_ENDPOINT,
    keyFile: env.READER_KEY_FILE ?? '',
    chart: '',
    out: '',
    answerRows: false,
    dryRun: false,
    replay: DEFAULT_REPLAY,
    force: false,
    pollMs: 5000
  };
  const value = (i, flag) => {
    const v = argv[i + 1];
    if (v == null || v.startsWith('--')) throw new Refused(`${flag} needs a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--chart') o.chart = value(i++, a);
    else if (a === '--out') o.out = value(i++, a);
    else if (a === '--endpoint') o.endpoint = value(i++, a);
    else if (a === '--key-file') o.keyFile = value(i++, a);
    else if (a === '--replay') o.replay = value(i++, a);
    else if (a === '--poll-ms') o.pollMs = Number(value(i++, a));
    else if (a === '--answer-rows') o.answerRows = true;
    else if (a === '--dry-run') o.dryRun = true;
    else if (a === '--force') o.force = true;
    else throw new Refused(`unknown argument ${a}`);
  }
  if (!/^https?:\/\//.test(o.endpoint)) throw new Refused('READER_ENDPOINT must be an http(s) URL');
  if (!Number.isFinite(o.pollMs) || o.pollMs < 0) throw new Refused('--poll-ms must be a number');
  return o;
}

const DRY_RUN_KEY = 'dry-run-key-never-sent-0f3c';
const PREPARE_TIMEOUT_MS = 600_000;
const sleep = async (ms) => { await new Promise((resolve) => setTimeout(resolve, ms)); };

/** The library's session modules, its TypeScript source loaded through Vite (Node does not strip types under node_modules). */
async function loadSession () {
  const { createServer } = await import('vite');
  const server = await createServer({
    root: LIB,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] }
  });
  try {
    const [client, recording, replay] = await Promise.all(['client', 'recording', 'replay'].map((m) => server.ssrLoadModule(`/src/session/${m}.ts`)));
    return { ...client, ...recording, ...replay };
  } finally {
    await server.close();
  }
}

const urlOf = (input) => typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

/**
 * Dry run: `replayFetch` of a fixture, under a flow that is not the fixture's. A request the fixture holds further on
 * skips to it (a row date not answered); a draft GET it does not hold (the final GET) gets the last draft served;
 * `GET /status` gets the fixture's engine version. Anything else fails as the replay does.
 */
function dryRunFetch (s, source, base) {
  const entries = [...source.entries].sort((a, b) => a.seq - b.seq);
  let from = 0;
  let replay = s.replayFetch({ ...source, entries }, { base });
  let lastDraft = null;
  return async (input, init) => {
    const url = urlOf(input);
    if (url.endsWith('/status')) return new Response(JSON.stringify({ status: 'ok', version: source.engineVersion }), { status: 200 });
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = s.pathPattern(s.pathUnder(url, base));
    const at = from + replay.served;
    const next = entries.findIndex((e, i) => i >= at && e.method === method && s.samePath(e.path, path));
    if (next === -1 && method === 'GET' && lastDraft != null && path.includes('/documents/')) {
      return new Response(lastDraft, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (next > at) {
      from = next;
      replay = s.replayFetch({ ...source, entries: entries.slice(next) }, { base });
    }
    const res = await replay(input, init);
    if (res.status === 200 && path.includes('/documents/')) lastDraft = await res.clone().text();
    return res;
  };
}

const docOf = (results) => {
  if (typeof results?.documentId === 'string') return results.documentId;
  const docs = Array.isArray(results?.documents) ? results.documents : [];
  return (docs.find((d) => d?.readable !== false) ?? docs[0])?.documentId ?? null;
};

const reasonOf = (e) => e?.innerObject?.reason ?? e?.name ?? 'error';

export async function main (argv = process.argv.slice(2)) {
  const o = parseArgs(argv);
  const chart = resolveChart(o.chart);
  const out = resolveOut(o.out || `fixtures/session/live-${basename(chart.path, extname(chart.path))}.json`, { cwd: o.out ? process.cwd() : LIB, force: o.force });
  const truth = o.answerRows ? truthOf(chart.name) : null;
  if (o.answerRows && truth == null) console.log(`no truth for ${chart.name}: row dates left unanswered`);
  const key = o.dryRun && o.keyFile === '' ? DRY_RUN_KEY : readKey(o.keyFile);

  const s = await loadSession();
  let fetchImpl;
  if (o.dryRun) {
    const replayPath = resolveOut(o.replay, { force: true });
    if (!existsSync(replayPath)) throw new Refused(`--replay ${o.replay}: no such fixture`);
    const source = JSON.parse(readFileSync(replayPath, 'utf8'));
    if (!s.isRecording(source)) throw new Refused(`--replay ${o.replay}: not a hds-reader-recording/1`);
    fetchImpl = dryRunFetch(s, source, o.endpoint);
    console.log(`dry run: replaying ${relative(LIB, replayPath)}, no network`);
  }
  const recording = s.createRecording({ synthetic: true, handWritten: false });
  const client = s.createReaderClient({ endpoint: o.endpoint, appKey: key, mode: 'live', recording, pollMs: o.dryRun ? 0 : o.pollMs, ...(fetchImpl ? { fetchImpl } : {}) });
  const { session } = client;
  const bytes = new Uint8Array(readFileSync(chart.path));
  const doc = { bytes, mediaType: chart.mediaType };
  console.log(`${o.dryRun ? 'replaying' : 'recording'} ${chart.name} against ${o.endpoint}`);

  let sid = null;
  let did = null;
  let last = null;
  let failure = null;
  try {
    const opened = await session.open({ subject: 'synthetic-record-live', training: false });
    sid = opened.results?.session ?? opened.session;
    let env = await session.submit(sid, doc);
    const t0 = Date.now();
    while (env.status === 'preparing') {
      if (Date.now() - t0 > PREPARE_TIMEOUT_MS) throw new Error('still preparing');
      await sleep(o.dryRun ? 0 : o.pollMs);
      env = await session.status(sid);
    }
    did = docOf(env.results);
    if (did == null) throw new Error(`no document listed (status ${env.status})`);
    last = await session.read(sid, did);
    if (last.status === 'on-hold' && last.holdCode === 'needs-document') last = await session.submit(sid, doc);
    const asked = new Set();
    for (let round = 0; round < 10 && last.status === 'awaiting-answers'; round++) {
      const answers = rowAnswers(last.results, truth, asked);
      if (answers.length === 0) break;
      for (const a of answers) asked.add(a.questionId);
      console.log(`answering ${answers.length} row date(s)`);
      last = await session.answer(sid, did, answers);
    }
    last = await session.draft(sid, did);
  } catch (e) {
    failure = reasonOf(e);
  } finally {
    if (sid != null) {
      try { await session.close(sid); } catch (e) { failure ??= `close: ${reasonOf(e)}`; }
    }
  }

  recording.engineVersion = await client.engineVersion();
  const written = {
    format: recording.format,
    synthetic: true,
    handWritten: false,
    engineVersion: recording.engineVersion,
    kbVersion: recording.kbVersion,
    entries: recording.entries
  };
  writeChecked(out, written, key);
  const open = (last?.results?.questions ?? []).filter((q) => q.state === 'open').length;
  console.log(`wrote ${relative(LIB, out)}: ${written.entries.length} requests, engine ${written.engineVersion ?? '?'}, KB ${written.kbVersion ?? '?'}, last status ${last?.status ?? 'none'}, ${open} open question(s)`);
  if (written.engineVersion == null) console.log('warning: no engine version (GET /status failed, no extraction named one)');
  if (written.kbVersion == null) console.log('warning: no KB version in the responses');
  if (o.dryRun) console.log('dry run: a replay of a fixture, not a recording of the engine; do not commit it as one');
  if (failure != null) {
    console.error(`the run stopped early: ${failure} (recorded as far as it went)`);
    return 1;
  }
  return 0;
}

if (process.argv[1] != null && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().then((code) => { process.exitCode = code; }, (e) => {
    console.error(e instanceof Refused ? `refused: ${e.message}` : `failed: ${e?.name ?? 'Error'}: ${e?.message ?? ''}`);
    process.exitCode = 2;
  });
}
