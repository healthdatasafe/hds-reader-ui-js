/**
 * hds-reader-ui/score: a read of a chart scored box by box against what the paper holds. The rule (`scoreChart`) and the
 * adapters from a session's draft and from a truth chart. Pure, no React.
 */
export { scoreChart, sameParts, VERDICTS, MARK_VERDICTS } from './rule';
export type { ChartScore, DraftCell, MarkVerdict, ScoreParts, TruthCell, Verdict } from './rule';
export { boxesOf, cellOfBox, draftCellsOf, eventOf, notationOfValues, partsOfNotation, truthCellsOf } from './cells';
export type { DraftBox, DraftPart } from './cells';
