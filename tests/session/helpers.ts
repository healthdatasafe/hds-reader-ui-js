import type { Recording } from '../../src/session/recording';
import rowDate from '../../fixtures/session/chart-row-date.json';
import busyError from '../../fixtures/session/chart-busy-error.json';

const FIXTURES: Record<string, unknown> = { 'chart-row-date': rowDate, 'chart-busy-error': busyError };

/** A fixture recording, fresh each time (a test may mutate it). */
export const fixture = (name: 'chart-row-date' | 'chart-busy-error'): Recording => structuredClone(FIXTURES[name]) as Recording;

export const ENDPOINT = 'https://reader.example/base';
/** Invented bytes, never a real document. */
export const BYTES = new TextEncoder().encode('SYNTHETIC-CHART-BYTES-0001');
export const DOC = { bytes: BYTES, mediaType: 'image/png' };
/** 12:00 UTC of a day, in seconds. */
export const noon = (day: string) => Date.parse(`${day}T12:00:00Z`) / 1000;
