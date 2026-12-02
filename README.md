# hds-reader-ui

React + TypeScript tools for an app that checks what the HDS Reader read from a paper chart: the chart-control
workspace (picture, tasks, digital chart), the picture zone, the row-day lines, and the Creighton chart model.

## Entry points

| Import | What |
|---|---|
| `hds-reader-ui` | the chart-control tools (same as `/curation`) and the library's settings |
| `hds-reader-ui/curation` | `Workspace`, `InZone`, `useInWorkspace`, `useZoneWidth`, `usePictureFocus`, `usePictureShown`, `Picture`, `RowDays`, `TONE_RGB`, `TONES`, `ToneMark`, `ToneLegend`, `useDragPan`, row-day deductions (`deducedRowDay`, `nextDeducedRow`, `draftSpan`, `rowEnd`, `rowAboveDated`, `rowKey`, `rowOf`, `answeredDayOf`), `ReaderUiProvider` |
| `hds-reader-ui/creighton` | the typed Creighton chart: `readCell`, `readRow`, `rowProblem`, `validDate`, `dateOf`, `restoreChart`, `startChart`, `codesOf`, `prepareChart`, `toValues`, `formOf`, `chartOf`, `summarize`, `notationOf`, `cellOf`, `useChartNotation`, `ChartDraft` (alias `TypedChart`), `ItemModel`, `LoadValue` |

The HDS model is always passed in (`ItemModel`, `Model`); the library never reads a model singleton.

## Settings

```tsx
import { ReaderUiProvider } from 'hds-reader-ui';

<ReaderUiProvider logger={myLogger} storagePrefix='trainer-' strings={{ 'workspace.zones.work': 'Checks' }}>
  …
</ReaderUiProvider>
```

- **Texts**: FR and EN, in hds-lib's preferred locale (`settings.setPreferredLocales`), read at every render. `strings`
  replaces any text (`READER_UI_TEXTS` lists the keys), as one string or one per language.
- **Logger**: hds-lib's `logger` unless one is given (`warn` is required).
- **Storage**: the layout, sizes and overlay intensity are kept in `localStorage` under `monitor-chart-layout`,
  `monitor-chart-sizes` and `curation-overlay-intensity`; `storagePrefix` gives `<prefix>chart-layout`,
  `<prefix>chart-sizes`, `<prefix>overlay-intensity`; `storageKeys` sets any of them by name.
- Without a provider every default applies.

## Styling

The components carry Tailwind v4 utility classes. The host scans them
(`@source "../node_modules/hds-reader-ui/src/**/*.{ts,tsx}";`) and defines the `brand-50/100/700/800/900` and
`sand-50/100/200/300` colours. The hook classes `em-zone`, `em-splitter` and `em-tone` are left for host CSS.

## Fixtures

`fixtures/`: 20 synthetic practice charts (PNG) with `truth.json`, and `synthetic-chart.png`. Invented data only; see
`fixtures/README.md` for their limits.

## Prerequisites

- Node.js >= 24
- npm

## Setup

```sh
npm run setup
```

## Development

```sh
npm run dev     # library build in watch mode
npm test
```

Peer dependencies: `react` 19, `hds-lib`, `hds-forms-js`, `hds-feminine-cycle-ui`.


## License

[BSD-3-Clause](LICENSE)
