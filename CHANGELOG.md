# Changelog

## [0.2.0] - 2026-12-02
- Changed: brand-neutral styling. The components no longer need the host's `brand-*`/`sand-*` colours: import `hds-reader-ui/css/tokens.css` (the `reader-*` colours on `--hds-reader-ui-*` variables, defaulting to hds-style tokens) beside the `@source`; README gives Easy Monitor's mapping.
- Added: `hds-reader-ui/session`: the Reader's session API, live or replayed, over hds-lib's `readerSession.sessionClient`: `createReaderClient` (live or replay), `recordingFetch` / `replayFetch` (`hds-reader-recording/1`: no `Authorization` header, a document's SHA-256 instead of its bytes), `sessionActions` (answers to the session, value decisions to a local `DecisionStore`), `useChartDraft`, `useReaderRun` (open → submit → read → answers, `busy`, `needs-document` resubmission, delete on leave and unmount), `correctionExport` (codes only, per box). `fixtures/session/`: two hand-written synthetic recordings.

## [0.1.0] - 2026-12-02
- Added: `hds-reader-ui/creighton`: the typed Creighton chart (`readCell`, `readRow`, `rowProblem`, `restoreChart`, `toValues`, `prepareChart`, `chartOf`, `notationOf`, `cellOf`, `useChartNotation`…), extracted from Easy Monitor (`custom-easy-monitor` 5b007a7) with its tests. `ChartDraft` is also exported as `TypedChart`.
- Added: `hds-reader-ui/curation`: `Workspace` (three zones, four layouts, keyboard splitters, stacked below 1024 px), `InZone`, `usePictureFocus`, `Picture` (zoom, drag-pan, boxes, overlay intensity), `RowDays`, `ToneMark`/`ToneLegend`, the row-day deductions (`deducedRowDay`, `nextDeducedRow`, `draftSpan`…), `useDragPan`.
- Added: `ReaderUiProvider` (logger, storage keys, wording), FR and EN texts following hds-lib's preferred locale.
- Added: `fixtures/`: 20 synthetic practice charts with their truth.
