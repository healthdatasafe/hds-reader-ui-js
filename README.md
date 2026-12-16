# hds-reader-ui

React + TypeScript tools for an app that checks what the HDS Reader read from a paper chart: the chart-control
workspace (picture, tasks, digital chart), the picture zone, the row-day lines, and the Creighton chart model.

## Entry points

| Import | What |
|---|---|
| `hds-reader-ui` | the chart-control tools (same as `/curation`) and the library's settings |
| `hds-reader-ui/curation` | `Workspace`, `InZone`, `useInWorkspace`, `useZoneWidth`, `usePictureFocus`, `usePictureShown`, `Picture`, `PhotoViewer`, `ChartCheck`, `PictureSync` with `usePictureSync`, `pictureBoxesOf` and `toneOf`, `RowDays`, `ProposedRowDays` with `BoxCrop`, `proposedRowDays`, `rowBoxOf` and `cropView`, `ReadingSteps` with `stepsFromConversationAlerts` and `stepsFromSessionRun`, `readerPhaseOf` with `readerHoldOf`, `TONE_RGB`, `TONES`, `ToneMark`, `ToneLegend`, `useDragPan`, row-day pre-fills (`deducedRowDay`, `draftSpan`, `rowEnd`, `rowAboveDated`, `rowKey`, `rowOf`, `answeredDayOf`, `datedRowDays`), `ReaderUiProvider` |
| `hds-reader-ui/creighton` | the typed Creighton chart: `readCell`, `readRow`, `rowProblem`, `validDate`, `dateOf`, `restoreChart`, `startChart`, `codesOf`, `prepareChart`, `toValues`, `formOf`, `chartOf`, `summarize`, `notationOf`, `cellOf`, `useChartNotation`, `ChartDraft` (alias `TypedChart`), `ItemModel`, `LoadValue` |
| `hds-reader-ui/session` | the Reader's session API, live or replayed: `createReaderClient`, `recordingFetch`, `replayFetch`, `createRecording`, `sessionActions`, `createDecisionStore`, `useChartDraft`, `useReaderRun`, `useRunQuota`, `correctionExport`, `ReaderThread` (a run as her chat with the Reader would show it, with "See everything"; `run.notRecorded` says a replay has no such answer) with `statusAlertOf`, `noticeAlertsOf`, `threadAnswersOf`, `withSessionAnswers` (see "Session") |
| `hds-reader-ui/score` | a chart read scored box by box against a truth chart: `scoreChart`, with `draftCellsOf`, `boxesOf` and `truthCellsOf` (pure) |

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
| `--hds-reader-ui-text` | the zones' text | `--hds-card-foreground` (`#111827`) |
| `--hds-reader-ui-text-muted` | secondary text: tone legend, zoom level, "auto", skip link, a disabled button's label | `--hds-muted-foreground` (`#4F7471`) |
| `--hds-reader-ui-input` | a field's edge (the row-day date) | `--hds-input` (`#848C97`) |
| `--hds-reader-ui-outline` | the zoom buttons' and the picture frame's edge | `--hds-input` (`#848C97`) |
| `--hds-reader-ui-disabled` | a disabled button's background | `--hds-muted` (`#F1F5F9`) |
| `--hds-reader-ui-error-text` | a refusal under a row-day | `--hds-destructive-text` (`#B91C1C`) |
| `--hds-reader-ui-warning-text` | a hint under a row-day | `--hds-warning` (`#B45309`) |

**Dark mode.** hds-style switches to dark with a class on `<html>` (`palette-dark`, or `palette-patient palette-dark`
for the patient teal), which redefines the `--hds-*` tokens. Every `reader-*` colour is read where it is used, so the
components follow with nothing to add; no component carries a stock neutral (`stone-*`, `white`).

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
  /* 0.2.1: the text and neutrals that were stock Tailwind classes until 0.2.0 */
  --hds-reader-ui-text: currentColor; /* the zones' text inherits, as before */
  --hds-reader-ui-text-muted: var(--color-stone-700, oklch(37.4% 0.01 67.558));
  --hds-reader-ui-input: var(--color-stone-400, oklch(70.9% 0.01 56.259));
  --hds-reader-ui-outline: var(--color-stone-300, oklch(86.9% 0.005 56.366));
  --hds-reader-ui-disabled: var(--color-stone-200, oklch(92.3% 0.003 48.717));
  --hds-reader-ui-error-text: var(--color-red-800, oklch(44.4% 0.177 26.899));
  --hds-reader-ui-warning-text: var(--color-amber-800, oklch(47.3% 0.137 46.201));
}
```

The marks drawn over the picture keep stock Tailwind colours (`sky-*` outlines, the `red-*` frame), being on the photo
rather than on a surface; the tone marks use `TONE_RGB`.

**Hook classes**, left for host CSS: `hds-reader-ui-zone` (each zone), `hds-reader-ui-splitter` (each splitter),
`hds-reader-ui-tone` (each tone mark). The 0.1 names `em-zone`, `em-splitter` and `em-tone` are still on the same
elements for Easy Monitor's CSS, but are **deprecated**: new CSS uses `hds-reader-ui-*`.

## Using with Vite

The package exports its TypeScript source for `import` (`./src/*`), so a Vite host compiles it. In the dev server,
served raw, a module of the library can be loaded twice (one URL with `?v=`, one without). Since 0.2.2 the library's
React contexts (the workspace's, the settings') are made once per page whatever the number of copies, so this no longer
splits the workspace from its picture. Pre-bundling the entry points still gives one copy of every module, and is the
setup to use:

```ts
// vite.config.ts
export default defineConfig({
  resolve: { dedupe: ['react', 'react-dom', 'hds-lib'] },
  optimizeDeps: {
    // hds-lib has CJS dependencies (pryv); react-dom is imported (createPortal) by the libraries only, so the scan misses it
    include: ['hds-lib', 'hds-reader-ui', 'hds-reader-ui/curation', 'hds-reader-ui/session', 'hds-reader-ui/creighton', 'react-dom'],
    // served as source: they share the app's one hds-lib, and hds-forms-js's pdf.js `?worker` import is Vite's to handle
    exclude: ['hds-forms-js', 'hds-feminine-cycle-ui']
  }
});
```

With Tailwind v4 the host's CSS also needs the tokens and the sources of the UI libraries (see "Styling"):

```css
@import "tailwindcss";
@import "hds-reader-ui/css/tokens.css";
@source "../node_modules/hds-reader-ui/src/**/*.{ts,tsx}";
@source "../node_modules/hds-forms-js/src/**/*.{ts,tsx}";
@source "../node_modules/hds-feminine-cycle-ui/ts/**/*.{ts,tsx}";
```

The build is unaffected. In vitest, inline them: `test.server.deps.inline: ['hds-reader-ui', 'hds-forms-js', 'hds-feminine-cycle-ui']`.

## Syncing the picture and the chart

`PictureSync` ties the picture zone to hds-forms-js's `ChartReview`: it draws a box on the picture for each day of the
chart draft that has an anchor, with its tone, and keeps one selection for both. A day selected in the chart is framed
on the picture; a box clicked on the picture calls `onPick` with that day, for the host to select in the chart. It draws
nothing itself: put it anywhere inside the `Workspace`, next to a `<Picture fallback={…} />` in the picture zone.

```tsx
import { chartDraftOf, ChartReview, type ChartSelection } from 'hds-forms-js/conversation';
import { Picture, PictureSync, Workspace } from 'hds-reader-ui/curation';

const draft = useMemo(() => chartDraftOf(conversation, { sent }), [conversation, sent]);  // a session host: run.draft
const [selected, setSelected] = useState<ChartSelection | null>(null);

<PictureSync url={photoUrl} draft={draft} conversation={conversation} selected={selected} focusedRow={rowInHand}
  label={documentName} onPick={setSelected} page={1} />
<ChartReview conversation={conversation} selected={selected} onSelect={(info) => setSelected(info && { cycleId: info.cycleId, day: info.day })} … />
```

| Prop | |
|---|---|
| `url` | the picture the anchors point into; null (a PDF) leaves the host's fallback |
| `draft`, `conversation` | the chart draft (`chartDraftOf`, or a `useReaderRun`'s `draft`) and its conversation: an HDS document conversation or a Reader session's, nothing else is read. Build the draft with the same `sent` set the host gives `ChartReview`'s hand-over (`handOver.sent`): without it, the codes already handed over drop out of the picture's boxes |
| `selected` | the day in hand, `{ cycleId, day }`, as `ChartReview` takes it; framed and named on the picture |
| `focusedRow` | the row in hand while no day is: its `which-row-date` question id or its row id; its row is framed |
| `label` | the picture's name while no day is in hand |
| `onPick` | a box clicked: its `{ cycleId, day }` |
| `page` | only that page's anchors (a scan of one page: `page={1}`); left out, every page's anchors on the one picture, the host choosing which page's picture `url` is |
| `boxLabel` | `(row, day) => string`; default the library's `workspace.box`, "Row 1, day 3" / "Ligne 1, jour 3" / "Linha 1, dia 3", also replaced with `ReaderUiProvider strings` |

The tones (`toneOf(ref, dated, conversation)`, also exported) are the chart's: **to settle** when the row has no day yet
or a part of the box not read is still open, or a "?" box is asked (`askIds`, hds-forms-js 0.87.0), or an open value is
not confirmable (a `status` this version does not know), **to check** when an open value was not read clearly (`status` `check`), **read with confidence** when every open value was, **done** when nothing is open; no tone for a box with
nothing read. A box's stamp (`stampIds`, D97) is a value to check. Why a box is to settle, when the chart says it:
`reasonOf(ref, conversation)` gives `marked-unsure` while a "?" box of it is open (D110), `stamp-differs` while its
sticker and its writing differ (D97); the picture says it after the box's tone and beside the name of the box in hand
(`ReasonBadge`), and a host's grid shows it with `<ToneMark tone={…} reason={…} stamp={…} />` ("?" or "≠" under the
mark, the sticker drawn beside it; `stampOfDay(day.events)` gives the stamp from the draft).
`pictureBoxesOf(draft, conversation, { label, page, note })` gives the boxes (with `reason`) without drawing them, and
`usePictureSync(props)` is the component as a hook.

A box outside the photo (data-model 4.93.0, reason `not-visible`, hds-forms-js `ChartDayRef.notVisibleIds`) is no value:
no tone, the reason `not-visible` ("Not visible on the photo"), drawn hatched with a dashed border (`PictureBox.notVisible`)
and only when its anchor has a `bbox` (the part the photo shows); a box wholly outside it is not drawn. `notVisibleOf(ref,
conversation)` says whether a day is one, while it is open.

`usePictureFocus` (which `PictureSync` uses) sets the picture zone again whenever what it shows changes: its `id`,
picture, label, anchor, selected box, or a box's place, label or tone. A label that follows the language therefore needs
no new `id`.

## Checking a chart day by day

`ChartCheck` is the day-by-day check (from Easy-Monitor): the digital chart in the document zone, the day in hand in the
work zone, the picture driven with `usePictureFocus`. `PhotoViewer` (zoom, quarter turn, reset, drag-pan) is `Picture`'s
default while no box is in hand.

```tsx
import { getHDSModel } from 'hds-lib';
import { ChartCheck, Picture, Workspace } from 'hds-reader-ui/curation';

<Workspace head={head} picture={<Picture url={photoUrl} alt={name} />} document={null}
  work={<ChartCheck conversation={conversation} actions={actions} items={getHDSModel().itemsDefs} pictureUrl={photoUrl}
    recorded={herEvents} dayOf={dayOfHers} onOpenInitial={openRowDays} onEnter={sendEntries} onReplace={replaceHers} />} />
```

| Prop | |
|---|---|
| `conversation`, `actions` | the document's conversation and where every decision goes (hds-forms-js `ConversationActions`; a sticker is confirmed or corrected with `stampsShown`; `actions.handOver` turns confirms into sends, D70); null actions: read-only |
| `items` | the HDS model's items (`getHDSModel().itemsDefs`): an entry's type, the Peak's field, the item of her records |
| `recorded`, `dayOf`, `today`, `herNotation` | her records over the chart, their day, today in her zone, her record in the method's words |
| `pictureUrl`, `rowFocus`, `onSelectDay` | the picture the anchors point into; the row question the host has in hand; told when a day is selected |
| `locked`, `onOpenInitial` | no correction until every row is dated (default: any row without a day); the host opens its row days |
| `onEnter`, `onReplace`, `onEditRowDay` | typed entries for boxes not read (D77); her day replaced by a correction she applies; the pencil on a row's first day. Left out, not offered |
| `lang`, `contactName`, `streamOf`, `chartClassName` | locale, the Reader's name in refusals, an item's stream, classes added to the chart |

The chart needs hds-feminine-cycle-ui's stylesheet (`hds-feminine-cycle-ui/cycle-chart.css`).

## Row days

`RowDays` holds no row-day rule: what is suggested, refused or hinted comes from the host's callbacks. With
`conversation` (since 0.4.0) it reads hds-lib's `cmcConversation.gridRows`:

- a row whose day the reader did not keep (`day-not-kept`) is shown open, even when its question still reads answered,
  with "The reader did not keep the day {day} you gave: give it again";
- the row below it, still to date, says "Date row {n} first".

The host's `hint` wins over both, so a host that already handles these rows (passes them open, with its own hint) shows
its hint once. One exception: when the host's hint is the library's own "end not sure" text (`reader.rowDayUnknown`) on
a row blocked on a day not kept, the precise text replaces it.

## Reading steps

While the Reader works, `ReadingSteps` lists its steps with their times since the document was sent: sent, started, N
values, N questions, its notices, holds, then done or failed. The step under way carries a spinner and a running clock.
The list is a polite live region: a new step is read out, the clock is not (hidden from assistive technology).

It draws a neutral `ReadingStep[]` (`{ kind, at, count?, code?, state: 'done' | 'current' | 'failed' }`, `at` in
seconds); two adapters make one:

```tsx
import { ReadingSteps, stepsFromConversationAlerts, stepsFromSessionRun } from 'hds-reader-ui/curation';

// a CMC host: the document's alerts (hds-lib cmcConversation.listConversationAlerts), read again every few seconds
<ReadingSteps steps={stepsFromConversationAlerts(alerts, sentAt, { about: documentId })} readerName={name} />
// a useReaderRun host: the run's log (each change of phase, status and draft counts, timed)
<ReadingSteps steps={stepsFromSessionRun(run)} readerName={name} />
```

Notices and errors are said with hds-forms-js's texts (`noticeText`, `errorText`, `{name}` = `readerName`).

## Reader phase

`readerPhaseOf` gives where a document is, for a list of charts, so each line offers the right action. Pure mapping,
no text. It takes a CMC `task-status` (a string: the document sent), an input with the host's flags
(`{ status, sent, launching, checked }`), or a `useReaderRun` run as it is.

| Phase | When | Status label (FR / EN) | Action (FR) |
|---|---|---|---|
| `not-read` | not sent | Non lu / Not read | **Voir** (the photo, from which the reading is started) |
| `launching` | being sent (`launching`, a session opening) | Lancement / Starting | a spinner, "Lancement… restez sur la page" |
| `being-read` | no status yet, `received`, `reading`, `on-hold`, an unknown status | En traitement / Being read | **En traitement**, a spinner (opens the chart) |
| `read` | `awaiting-answers`, `done`; a session's `read`, `identity-pending`, `not-mine` | À contrôler / To check | **Contrôler** |
| `failed` | `error`, a run refused | Lecture échouée / Reading failed | **Détails** |
| `checked` | the host's `checked` (wins) | Contrôlé / Checked | **Ouvrir** |

"Contrôler" only once the reader has read it; "Voir" before. `readerHoldOf`, on the same input (with its `holdCode`), says
why a document `being-read` waits: `{ code }`, or null.

## Session

```tsx
import { createReaderClient, useReaderRun, correctionExport } from 'hds-reader-ui/session';

const client = createReaderClient({ endpoint, appKey, mode: 'live' });      // or { mode: 'replay', recording }
const run = useReaderRun({ client, document: { bytes, mediaType: 'image/png' } });
// run.start(); <ChartReview conversation={run.conversation} actions={run.actions} … />
// <RowDays rows={…} conversation={run.conversation} … />: the session's questions carry no answer, the day comes from the dated values
const corrections = await correctionExport(client.recording!, run.store.all());
```

- **Transport**: hds-lib's `readerSession.sessionClient`, which polls `reading` steps itself, over a `fetch` chosen
  here: live (recorded by default) or a replay of a recording (`pollMs: 0`, so the real client runs 202 → poll → answer).
  A request the recording did not make throws `ReplayMismatchError`; `useReaderRun` refuses an answer it did not make
  (`not-recorded`) and stays where it was.
- **Recording** (`hds-reader-recording/1`): per request its order, method, path with ids rewritten, request JSON, the
  document's SHA-256, media type and size, status, response JSON, time taken; the engine and KB versions. Never the
  `Authorization` header, never a document's bytes, never an answer's `quota`. A recording of a real chart stays local; only synthetic ones are
  fixtures.
- **Actions**: `sessionActions` is a hds-forms-js `ConversationActions`: `answer` goes to the session; `confirm`,
  `correct` and `dismiss` go to a local `DecisionStore` laid over the draft (the session API has no verb for values).
  As hds-lib's `acceptProposedValues`, only a value of `status` `clear` or `check` is confirmed or corrected, and a "?"
  box (`ask`) with a reading when the call names that one box's asks and nothing else (0.16.0, hds-forms-js `AskCard`);
  anything else comes back in the outcome's `refused` (`status`, `ask-not-alone`, `no-proposal`), is not decided and
  stays to decide. A box's stamp (0.17.0, D97) is taken only when named in the call's `stampsShown` (`stamp-not-shown`),
  and a box asked `stamp-differs` is confirmed whole (`not-whole-box`). `sessionActions` takes the run's `proposedValues` for this (0.15.0; `useReaderRun` passes them).
- **Run**: `useReaderRun` opens a session, sends the document (its bytes kept in memory for `needs-document`), reads it,
  and deletes the session on `leave()` and on unmount. `busy` (another read runs) is a state of its own; `retry()`.
  `resume({ sessionId, documentId })` (0.24.0) takes up a session a reloaded page left open (`sessionOfRecording` finds it
  in the run's recording): its draft again, no step run; a session the Reader no longer holds ends in `error`, and `start` reads anew.
- **Quota** (needs an engine that sends it, 0.62.0): `useRunQuota(client, run)` is what the Reader can be asked now, from
  the sessions server's `GET /state` and the run's latest answer (`run.quota`); show hds-forms-js `ReaderQuotaNotice` in
  place of the control its `allows` refuses. With `reads: 'chart' | 'picture' | 'pdf'`, a live run whose opening says it
  would wait sends nothing and is `idle` again. `unknown` (an older engine, no answer, a replay) offers everything: the
  server decides. No number is shown.
- **Corrections**: `correctionExport` gives per box its page, row, column, the code read, the code kept, the outcome and
  a reason code, with the chart's SHA-256 and the engine and KB versions; a box's stamp apart, by its id (`readStamp`,
  `keptStamp`). Codes only: no picture, no date, no free text.
- **The app key** is held by the host; a browser app pasting one is an exception to hds-lib's "keys on a backend" (a
  dedicated low-cap demo key).

## Fixtures

`fixtures/`: 20 synthetic practice charts (PNG) with `truth.json`, and `synthetic-chart.png`. Invented data only; see
`fixtures/README.md` for their limits. `fixtures/session/`: two hand-written synthetic recordings (a chart read with a
row-day question then answered; a read refused `busy`, then failing), marked `"synthetic": true, "handWritten": true`.

## Recording a live fixture

`npm run record:live` runs one live session on a synthetic chart and writes it to `fixtures/session/`, with the
library's own `createReaderClient` and `recordingFetch`: open (training off) → submit → read, polled until answers are
awaited or the read is over → with `--answer-rows`, each `which-row-date` question answered with the day
`fixtures/practice-charts/truth.json` gives that box (skipped when the truth has none) → final GET → DELETE.

```sh
READER_KEY_FILE=/path/outside/the/repo/reader-key.json \
  npm run record:live -- --chart fixtures/practice-charts/chart-01.png --out fixtures/session/live-chart-01.json --answer-rows
```

| Input | |
|---|---|
| `READER_ENDPOINT` / `--endpoint` | the sessions server (default `https://demo-reader-s.datasafe.dev`) |
| `READER_KEY_FILE` / `--key-file` | a JSON file `{ "appKey": "…" }`, outside this repository |
| `--chart` | a file of `fixtures/practice-charts/`, or `fixtures/synthetic-chart.png`; any other path is refused |
| `--out` | a `.json` under `fixtures/session/` (default `live-<chart>.json`); an existing file only with `--force` |
| `--answer-rows` | answer the row-date questions from the truth |
| `--dry-run` | no network: the same flow against `replayFetch` of a fixture (`--replay`, default `chart-row-date.json`) |

- **Synthetic charts only.** Never point it at a real chart or a photo of one; the path guard refuses anything outside
  the synthetic fixtures.
- **The key file is never committed** and is refused inside the library's tree. The key is read from the file only, sent
  in the `Authorization` header only, and never printed or written.
- The recording is marked `"synthetic": true, "handWritten": false`, with `engineVersion` (`GET /status`) and
  `kbVersion`. After writing, the script checks the file: no key, no `Authorization` header or `Bearer` token, each
  document as its SHA-256, media type and size only. If the check fails the file is deleted and the script exits non-zero.
- A `--dry-run` output is a replay of a fixture, not a recording of the engine: delete it, don't commit it.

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
