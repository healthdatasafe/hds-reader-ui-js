# hds-reader-ui

React + TypeScript tools for an app that checks what the HDS Reader read from a paper chart: the chart-control
workspace (picture, tasks, digital chart), the picture zone, the row-day lines, and the Creighton chart model.

## Entry points

| Import | What |
|---|---|
| `hds-reader-ui` | the chart-control tools (same as `/curation`) and the library's settings |
| `hds-reader-ui/curation` | `Workspace`, `InZone`, `useInWorkspace`, `useZoneWidth`, `usePictureFocus`, `usePictureShown`, `Picture`, `RowDays`, `TONE_RGB`, `TONES`, `ToneMark`, `ToneLegend`, `useDragPan`, row-day deductions (`deducedRowDay`, `nextDeducedRow`, `draftSpan`, `rowEnd`, `rowAboveDated`, `rowKey`, `rowOf`, `answeredDayOf`), `ReaderUiProvider` |
| `hds-reader-ui/creighton` | the typed Creighton chart: `readCell`, `readRow`, `rowProblem`, `validDate`, `dateOf`, `restoreChart`, `startChart`, `codesOf`, `prepareChart`, `toValues`, `formOf`, `chartOf`, `summarize`, `notationOf`, `cellOf`, `useChartNotation`, `ChartDraft` (alias `TypedChart`), `ItemModel`, `LoadValue` |
| `hds-reader-ui/session` | the Reader's session API, live or replayed: `createReaderClient`, `recordingFetch`, `replayFetch`, `createRecording`, `sessionActions`, `createDecisionStore`, `useChartDraft`, `useReaderRun`, `correctionExport` (see "Session") |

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

hds-reader-ui is brand-neutral and depends on no design-system package. Its components carry Tailwind v4 utility
classes, as hds-forms-js does, so the host needs two lines next to Tailwind:

```css
@import "tailwindcss";
@import "hds-reader-ui/css/tokens.css";
@source "../node_modules/hds-reader-ui/src/**/*.{ts,tsx}";
```

| What | Why |
|------|-----|
| `css/tokens.css` | defines the `reader-*` colours the components use (`bg-reader-accent`, `border-reader-border`, …); without it those classes generate nothing |
| `@source` | Tailwind v4 does not scan `node_modules`: without it the components' utility classes are missing from the host's CSS |

Each colour reads a variable of the library, which falls back to the hds-style palette token for that role, then to
the HDS patient light value. With hds-style's `palettes.css` the components follow the active palette; without it they
render in the HDS patient look.

| Variable | Role | Default |
|---|---|---|
| `--hds-reader-ui-accent` | primary button, chosen layout's edge, focused row's ring, splitter grip when hovered or focused | `--hds-primary` (`#0B7A70`) |
| `--hds-reader-ui-accent-hover` | primary button under the pointer | accent mixed with 15% black |
| `--hds-reader-ui-on-accent` | the primary button's label | `--hds-primary-foreground` (`#FFFFFF`) |
| `--hds-reader-ui-accent-text` | layout buttons, edit pencil, cancel link | `--hds-accent-foreground` (`#0B7A70`) |
| `--hds-reader-ui-selected` | chosen layout's and focused row's background | `--hds-accent` (`#F0FDF9`) |
| `--hds-reader-ui-hover` | an icon button under the pointer | `--hds-muted` (`#F1F5F9`) |
| `--hds-reader-ui-surface` | the zones' background | `--hds-card` (`#FFFFFF`) |
| `--hds-reader-ui-border` | the zones' edge | `--hds-border` (`#E5E7EB`) |
| `--hds-reader-ui-grip` | a splitter's grip at rest | `--hds-input` (`#848C97`) |

Set any of them to rebrand, on `:root` or on any ancestor of the components. Easy Monitor keeps its own look with its
brand variables (`--brand-*` from the brand's theme file, `--sand-*` with its stone fallbacks; the demo brand is
`#eef6f5` / `#17635b` / `#124f49` and sand `#f4eee4` / `#e5dacb` / `#cdbda7`):

```css
:root {
  --hds-reader-ui-accent: var(--brand-700);
  --hds-reader-ui-accent-hover: var(--brand-800);
  --hds-reader-ui-on-accent: #fff;
  --hds-reader-ui-accent-text: var(--brand-800);
  --hds-reader-ui-selected: var(--brand-50);
  --hds-reader-ui-hover: var(--sand-100, #f5f5f4);
  --hds-reader-ui-surface: #fff;
  --hds-reader-ui-border: var(--sand-200, #e7e5e4);
  --hds-reader-ui-grip: var(--sand-300, #d6d3d1);
}
```

Neutral text, inputs and picture marks keep stock Tailwind colours (`stone-*`, `sky-*`, `red-*`, `amber-*`); the tone
marks use `TONE_RGB`. The hook classes `em-zone`, `em-splitter` and `em-tone` are left for host CSS.

## Session

```tsx
import { createReaderClient, useReaderRun, correctionExport } from 'hds-reader-ui/session';

const client = createReaderClient({ endpoint, appKey, mode: 'live' });      // or { mode: 'replay', recording }
const run = useReaderRun({ client, document: { bytes, mediaType: 'image/png' } });
// run.start(); <ChartReview conversation={run.conversation} actions={run.actions} … />
const corrections = await correctionExport(client.recording!, run.store.all());
```

- **Transport**: hds-lib's `readerSession.sessionClient`, which polls `reading` steps itself, over a `fetch` chosen
  here: live (recorded by default) or a replay of a recording (`pollMs: 0`, so the real client runs 202 → poll → answer).
  A request the recording did not make throws `ReplayMismatchError`.
- **Recording** (`hds-reader-recording/1`): per request its order, method, path with ids rewritten, request JSON, the
  document's SHA-256, media type and size, status, response JSON, time taken; the engine and KB versions. Never the
  `Authorization` header, never a document's bytes. A recording of a real chart stays local; only synthetic ones are
  fixtures.
- **Actions**: `sessionActions` is a hds-forms-js `ConversationActions`: `answer` goes to the session; `confirm`,
  `correct` and `dismiss` go to a local `DecisionStore` laid over the draft (the session API has no verb for values).
- **Run**: `useReaderRun` opens a session, sends the document (its bytes kept in memory for `needs-document`), reads it,
  and deletes the session on `leave()` and on unmount. `busy` (another read runs) is a state of its own; `retry()`.
- **Corrections**: `correctionExport` gives per box its page, row, column, the code read, the code kept, the outcome and
  a reason code, with the chart's SHA-256 and the engine and KB versions. Codes only: no picture, no date, no free text.
- **The app key** is held by the host; a browser app pasting one is an exception to hds-lib's "keys on a backend" (a
  dedicated low-cap demo key).

## Fixtures

`fixtures/`: 20 synthetic practice charts (PNG) with `truth.json`, and `synthetic-chart.png`. Invented data only; see
`fixtures/README.md` for their limits. `fixtures/session/`: two hand-written synthetic recordings (a chart read with a
row-day question then answered; a read refused `busy`, then failing), marked `"synthetic": true, "handWritten": true`.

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
