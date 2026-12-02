import { useMethodNotation, type MethodNotation } from 'hds-forms-js';
import { NOTATION_ITEMS } from './draft';
import { METHOD } from './stamps';

/**
 * The method's notation picker for the items it enters as one record (its mucus item, its bleeding letters), in the method
 * of the chart being typed, not the host's own: hds-forms-js `useMethodNotation` with its `methodId`.
 */
export const useChartNotation = (): MethodNotation => useMethodNotation(NOTATION_ITEMS, { methodId: METHOD });
