# Changelog

## [Unreleased]

## [0.1.0] - 2026-12-02
- Added: `hds-reader-ui/creighton`: the typed Creighton chart (`readCell`, `readRow`, `rowProblem`, `restoreChart`, `toValues`, `prepareChart`, `chartOf`, `notationOf`, `cellOf`, `useChartNotation`…), extracted from Easy Monitor (`custom-easy-monitor` 5b007a7) with its tests. `ChartDraft` is also exported as `TypedChart`.
- Added: `hds-reader-ui/curation`: `Workspace` (three zones, four layouts, keyboard splitters, stacked below 1024 px), `InZone`, `usePictureFocus`, `Picture` (zoom, drag-pan, boxes, overlay intensity), `RowDays`, `ToneMark`/`ToneLegend`, the row-day deductions (`deducedRowDay`, `nextDeducedRow`, `draftSpan`…), `useDragPan`.
- Added: `ReaderUiProvider` (logger, storage keys, wording), FR and EN texts following hds-lib's preferred locale.
- Added: `fixtures/`: 20 synthetic practice charts with their truth.
