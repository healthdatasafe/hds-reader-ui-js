import { creightonSpec } from 'hds-feminine-cycle-ui';

/**
 * The stamp as the paper shows it (HDS `fertility-cycles-chart-stamp`): chart notation, typed from the chart,
 * never worked out from a code and never read as fertile or not. A stamp the model has no name for is seen,
 * counted and left on the scan.
 */

/** The method's stamps, in the order a person picks them: the shared library's list, the one it draws. */
export const STAMPS = Object.keys(creightonSpec.stamps ?? {});
export const OTHER_STAMP = 'other';
export { CHART_STAMP_ITEM as STAMP_ITEM } from 'hds-feminine-cycle-ui';
export const METHOD = 'creighton';
export const isStamp = (x: unknown): x is string => typeof x === 'string' && STAMPS.includes(x);
/** What a day of a draft may hold; '' is no stamp. */
export const isChoice = (x: unknown) => x === '' || x === OTHER_STAMP || isStamp(x);
