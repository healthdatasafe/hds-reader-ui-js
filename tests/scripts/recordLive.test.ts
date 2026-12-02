// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error a Node script, no types
import { LIB, Refused, parseArgs, readKey, resolveChart, resolveOut, rowAnswers, selfCheck, truthDay, truthOf, writeChecked } from '../../scripts/record-live.mjs';
import { fixture } from '../session/helpers';

const KEY = 'app-key-under-test-7c1e9a';

/** A recording as the script writes it: the hand-written fixture, marked recorded. */
const recorded = () => ({ ...fixture('chart-row-date'), synthetic: true, handWritten: false });

let tmp: string;
let fake: string;
beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), 'record-live-'));
  // a library tree of its own, with a symlink out of the practice charts
  fake = join(tmp, 'lib');
  mkdirSync(join(fake, 'fixtures', 'practice-charts'), { recursive: true });
  mkdirSync(join(fake, 'fixtures', 'session'), { recursive: true });
  writeFileSync(join(fake, 'fixtures', 'practice-charts', 'a.png'), 'x');
  writeFileSync(join(fake, 'fixtures', 'synthetic-chart.png'), 'x');
  writeFileSync(join(tmp, 'real-photo.png'), 'x');
  symlinkSync(join(tmp, 'real-photo.png'), join(fake, 'fixtures', 'practice-charts', 'link.png'));
});
afterAll(() => { rmSync(tmp, { recursive: true, force: true }); });

describe('--chart: synthetic charts only', () => {
  it('takes a practice chart or the synthetic chart, relative or absolute', () => {
    expect(resolveChart('fixtures/practice-charts/chart-01.png', { cwd: LIB })).toMatchObject({ mediaType: 'image/png', name: 'fixtures/practice-charts/chart-01.png' });
    expect(resolveChart(join(LIB, 'fixtures', 'synthetic-chart.png')).name).toBe('fixtures/synthetic-chart.png');
    expect(resolveChart('a.png', { lib: fake, cwd: join(fake, 'fixtures', 'practice-charts') }).mediaType).toBe('image/png');
  });

  it('refuses anything else: outside, escaping with .., through a symlink, not a chart, missing', () => {
    for (const p of ['', '/tmp/x.png', join(tmp, 'real-photo.png'), 'fixtures/practice-charts/../session/chart-row-date.json', 'fixtures/practice-charts/../../README.md', 'fixtures/practice-charts/truth.json', 'fixtures/practice-charts/chart-99.png', 'fixtures/practice-charts', 'fixtures/synthetic-chart.png.bak']) {
      expect(() => resolveChart(p, { cwd: LIB }), p).toThrow(Refused);
    }
    expect(() => resolveChart('fixtures/practice-charts/link.png', { lib: fake, cwd: fake })).toThrow(/synthetic charts only/);
  });
});

describe('--out: under fixtures/session/ only', () => {
  it('takes a new .json there', () => {
    expect(resolveOut('fixtures/session/new-run.json', { cwd: LIB })).toBe(join(LIB, 'fixtures', 'session', 'new-run.json'));
  });

  it('refuses elsewhere, a non-.json, the folder itself, and an existing fixture unless forced', () => {
    for (const p of ['', 'fixtures/new.json', 'fixtures/session/../new.json', '/tmp/new.json', 'fixtures/session/new.txt', 'fixtures/session', 'fixtures/session/chart-row-date.json']) {
      expect(() => resolveOut(p, { cwd: LIB }), p).toThrow(Refused);
    }
    expect(resolveOut('fixtures/session/chart-row-date.json', { cwd: LIB, force: true })).toBe(join(LIB, 'fixtures', 'session', 'chart-row-date.json'));
  });
});

describe('the key file', () => {
  it('gives the appKey, and refuses a missing, malformed or in-library file without echoing it', () => {
    const file = join(tmp, 'key.json');
    writeFileSync(file, JSON.stringify({ appKey: KEY }));
    expect(readKey(file)).toBe(KEY);
    writeFileSync(file, `not json ${KEY}`);
    expect(() => readKey(file)).toThrow(Refused);
    try { readKey(file); } catch (e) { expect((e as Error).message).not.toContain(KEY); }
    writeFileSync(file, JSON.stringify({ key: KEY }));
    expect(() => readKey(file)).toThrow(/no "appKey"/);
    expect(() => readKey(join(tmp, 'none.json'))).toThrow(/does not exist/);
    expect(() => readKey('')).toThrow(/READER_KEY_FILE/);
    writeFileSync(join(fake, 'key.json'), JSON.stringify({ appKey: KEY }));
    expect(() => readKey(join(fake, 'key.json'), { lib: fake })).toThrow(/inside the library/);
  });
});

describe('the self-check', () => {
  it('passes a recording that holds no key, no header and the document as hash, type and size', () => {
    expect(selfCheck(JSON.stringify(recorded()), KEY)).toEqual([]);
  });

  it('fails on the key, an Authorization header, a Bearer token, the bytes, and the marks', () => {
    const withKey = recorded();
    (withKey.entries[0] as any).responseJson.echo = `x${KEY}x`;
    const problems = selfCheck(JSON.stringify(withKey), KEY);
    expect(problems).toContain('the app key is in the file');
    expect(problems.join(' ')).not.toContain(KEY);

    const withHeader = recorded();
    (withHeader.entries[0] as any).headers = { Authorization: 'x' };
    expect(selfCheck(JSON.stringify(withHeader), KEY).join(' ')).toMatch(/"headers"[\s\S]*"Authorization"/);
    expect(selfCheck(JSON.stringify(recorded()).replace('"opened"', '"Bearer abc"'), KEY)).toContain('a Bearer token is in the file');

    const withBytes = recorded();
    (withBytes.entries[1].document as any).bytes = 'iVBORw0KGgo=';
    expect(selfCheck(JSON.stringify(withBytes), KEY)).toEqual(['entry 2: the document holds more than sha256, mediaType and size']);

    const noHash = recorded();
    delete noHash.entries[1].document;
    noHash.entries[1].requestJson = { bytes: 'x' };
    expect(selfCheck(JSON.stringify(noHash), KEY)).toEqual(['entry 2: a document sent without its hash', 'entry 2: a document sent with a body']);

    expect(selfCheck(JSON.stringify(fixture('chart-row-date')), KEY)).toEqual(['not marked "synthetic": true, "handWritten": false']);
    expect(selfCheck('{', KEY)).toEqual(['not JSON']);
  });

  it('deletes the file it wrote when the check fails, keeps it when it passes', () => {
    const out = join(tmp, 'out.json');
    writeChecked(out, recorded(), KEY);
    expect(JSON.parse(readFileSync(out, 'utf8')).handWritten).toBe(false);
    const leaky = recorded();
    (leaky.entries[0] as any).requestJson = { key: KEY };
    expect(() => writeChecked(out, leaky, KEY)).toThrow(/self-check failed/);
    expect(existsSync(out)).toBe(false);
  });
});

describe('row dates from the truth', () => {
  const truth = truthOf('fixtures/practice-charts/chart-01.png');
  const q = (questionId: string, grid: any, extra: any = {}) => ({ questionId, code: 'which-row-date', state: 'open', answerable: true, context: { grid }, ...extra });

  it('gives the day of the box asked, column 1 when none', () => {
    expect(truthDay(truth, q('a', { row: 1, column: 1 }))).toBe('2023-05-19');
    expect(truthDay(truth, q('a', { row: 1, column: 3 }))).toBe('2023-05-21');
    expect(truthDay(truth, q('a', { row: 1 }))).toBe('2023-05-19');
    expect(truthDay(truth, q('a', { row: 9, column: 1 }))).toBeNull();
    expect(truthDay(truth, q('a', { row: 1, column: 40 }))).toBeNull();
  });

  it('answers open row-date questions only, once, and nothing without a truth', () => {
    const view = { questions: [q('a', { row: 1, column: 1 }), q('b', { row: 1, column: 2 }, { state: 'answered' }), q('c', { row: 2, column: 1 }, { code: 'which-document-date' }), q('d', { row: 9, column: 1 })] };
    expect(rowAnswers(view, truth)).toEqual([{ questionId: 'a', action: 'confirm', day: '2023-05-19' }]);
    expect(rowAnswers(view, truth, new Set(['a']))).toEqual([]);
    expect(rowAnswers(view, null)).toEqual([]);
    expect(truthOf('fixtures/synthetic-chart.png')).toBeNull();
  });
});

describe('arguments', () => {
  it('reads the endpoint and key file from env or flags, and refuses the unknown', () => {
    expect(parseArgs(['--chart', 'c.png'], {})).toMatchObject({ endpoint: 'https://demo-reader-s.datasafe.dev', keyFile: '', chart: 'c.png', dryRun: false, answerRows: false });
    expect(parseArgs(['--dry-run', '--answer-rows', '--key-file', 'k.json'], { READER_ENDPOINT: 'https://r.example' })).toMatchObject({ endpoint: 'https://r.example', keyFile: 'k.json', dryRun: true, answerRows: true });
    expect(() => parseArgs(['--key', 'x'], {})).toThrow(/unknown argument/);
    expect(() => parseArgs(['--chart'], {})).toThrow(/needs a value/);
    expect(() => parseArgs([], { READER_ENDPOINT: 'ftp://x' })).toThrow(Refused);
  });
});
