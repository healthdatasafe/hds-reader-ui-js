// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { readCell, type Codes } from '../src/creighton/draft';

const dir = new URL('../fixtures/practice-charts/', import.meta.url);
const truth: any[] = JSON.parse(readFileSync(new URL('truth.json', dir), 'utf8'));
// the generator's codes (fixtures/README.md: 2, 4, 2W, 6C, 8C, 8CK, 10K, 10KL only)
const codes: Codes = { known: new Set(['2', '4', '2W', '6C', '8C', '8CK', '10K', '10KL']), offered: new Set(['2', '4', '2W', '6C', '8C', '8CK', '10K', '10KL']) };

describe('the synthetic practice charts', () => {
  it('are 20 pictures, each with its truth', () => {
    expect(truth).toHaveLength(20);
    for (const chart of truth) expect(existsSync(new URL(chart.file, dir)), chart.file).toBe(true);
  });
  it('read back day by day with no question', () => {
    const days = truth.flatMap((c) => c.rows.flatMap((r: any) => r.days)).filter((d: any) => d.raw !== '');
    expect(days.length).toBeGreaterThan(0);
    for (const d of days) expect(readCell(d.raw, codes).reasons, d.raw).toEqual([]);
  });
});
