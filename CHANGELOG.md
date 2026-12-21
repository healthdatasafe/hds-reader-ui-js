# Changelog

## [0.32.0] - 2026-12-21
- Fixed (B-2026-12-21-4, Easy-monitor's walk of 0.31.0): a box typed and sent now draws its value and can be opened, but
  its editor opened empty ("Nothing to do", nothing picked): a settled day's editor took only the Reader's proposals, and
  such a box has none. It now also takes what was sent, as the draft draws it (`settledValuesOf`, `chartCheckParts`), so the
  day opens with its value picked, like a sent proposal's day. No new input; same host wiring as 0.31.0. Test in
  `tests/curation/chartCheck.test.tsx`.

## [0.31.0] - 2026-12-21
- Fixed (B-2026-12-21-4): in `ChartCheck` a box typed and sent ("Enter this day" on a day outside the photo, or a box not
  read) came back as a plain, unclickable "Nothing recorded": what was sent lived only in the `add` on her corr- child.
  `ChartCheck` now passes `actions.handOver.entered` to hds-forms-js 0.101.0's `chartDraftOf`: the day is drawn with what
  was sent and can be opened. **Hosts:** pass `handOver: { name, sent, entered: handOver.sentEntries(conv, corrections,
  streamId) }` (hds-lib 2.138.0), from the same corrections as `sentCandidates`. Test in `tests/curation/chartCheck.test.tsx`.
- Dependencies: dev pins hds-forms-js 0.101.0, hds-lib 2.138.0 (were 0.100.0, 2.135.0); peer ranges raised to them.

## [0.30.0] - 2026-12-18
- Fixed (B-2026-12-18-8): in `ChartCheck` a day not visible on the photo, once entered or skipped, dropped off its row
  (row 1 "28 days" became "26 days"): the day and what she entered vanished from the chart and the photo, and could not
  be reopened. hds-forms-js 0.100.0's `chartDraftOf` keeps the row's length up to such a box (never past the day before
  the next row). No change in `ChartCheck` itself. Test in `tests/curation/chartCheck.test.tsx`.
- Fixed (B-2026-12-21-2): the typed Creighton grid (`toValues`, `sourceOf`) dropped a frequency silently with a code the
  method takes none with (`notFor`, `codes.bare`): "0 X1" was written as "0". As perki decided with hds-forms-js 0.99.1,
  `notFor` is an entry rule only: a frequency the paper carries is kept (`annotations.frequency`); "0" alone still asks
  none. `sourceOf`'s `codes` argument is now optional and unused. Test in `tests/creighton/draft.test.ts`.
- Dependencies: dev pins hds-forms-js 0.100.0 (was 0.99.0); peer range raised to it.

## [0.29.0] - 2026-12-18
- Fixed (B-2026-12-18-7): in `ChartCheck` a day not visible on the photo can be opened from the chart. With
  hds-feminine-cycle-ui 0.27.0 its cell was never a button, so a box wholly outside the photo (not drawn on the picture)
  was reached only through Previous / Next. hds-feminine-cycle-ui 0.28.0 makes it a button: a tap selects the day and
  shows "Enter this day" and Skip. It is still never a day to check (never in "Next to treat"). No change in
  `ChartCheck` itself. Test in `tests/curation/chartCheck.test.tsx`.
- Dependencies: dev pins hds-feminine-cycle-ui 0.28.0, hds-forms-js 0.99.0 (were 0.27.0, 0.96.0), hds-lib stays
  2.135.0. Peer ranges raised to them.

## [0.28.0] - 2026-12-16
- Added (B-2026-12-15-11, data-model 4.93.0): a Creighton chart box outside the photo, a proposed value `status: 'unmapped'`, `reason: 'not-visible'` (no value, `skip` only, in no count).
  - `PictureSync` / `pictureBoxesOf`: such a box is drawn only when its anchor has a `bbox` (the part of it the photo shows), hatched with a dashed border (`PictureBox.notVisible`, `data-not-visible`), with no tone and the reason "Not visible on the photo"; a box wholly outside the photo is not drawn. `reasonOf` gives `not-visible` while it is open; new export `notVisibleOf(ref, conversation)`. `BOX_REASONS` gains `not-visible` (glyph "∅").
  - `ChartCheck`: a not-visible day is never a day to check: no tone (its cell hatched by hds-feminine-cycle-ui), never in "Next to treat", never in a row's code send nor its sticker strip. Selected (on the picture, or with Previous / Next), it says why ("This box is outside the photo: nothing was read for this day. If something is written there on the chart, enter it.") and offers only "Enter this day" (the day's entry, its values sent as entries pointing at the box, as a box not read; with `onEnter` and a dated row) and Skip, as hds-forms-js `ChartReview`. A refused skip is marked on its day.
  - `useReaderRun`'s log `values` and the "values proposed" reading step leave it out, as a `not-read`; the score (`boxesOf`, `draftCellsOf`) leaves it out of the draft's boxes, so a truth box there scores `absent`.
  - Texts `reason.not-visible`, `workspace.notVisible` (en, fr, pt-BR).
- Dependencies: dev pins hds-lib 2.135.0, hds-feminine-cycle-ui 0.27.0, hds-forms-js 0.96.0 (were 2.130.0, 0.26.0, 0.95.0); peer ranges raised to them (hds-forms-js 0.96.0 itself needs hds-lib ≥ 2.135.0 and hds-feminine-cycle-ui ≥ 0.27.0).
- README: `PictureSync`'s draft takes the same `sent` set as `ChartReview`'s hand-over (`handOver.sent`), or the codes already handed over drop out of the picture's boxes (#15); a not-visible box is drawn only when its anchor has a `bbox`.

## [0.27.0] - 2026-12-16
- Added (hds-reader-trainer, plan 153): `useReaderRun`'s option `keepOnUnmount: () => boolean`, asked once when the run unmounts with a session open. True keeps the session on the Reader instead of deleting it, so a review left unfinished in the app (another document opened, the list shown) can be taken up later with `resume`, not only after a reload. The Reader ends a kept session on its own after a while without use. Without the option nothing changes: the session is deleted on unmount, and `leave` always deletes it.

## [0.26.0] - 2026-12-16

- Dev pin hds-forms-js 0.95.0 (was 0.94.0): ChartReview's sticker strip leaves out stickers refused for good, like `ChartCheck`; peer range unchanged.
- Security (Dependabot), dev dependency, lockfile only: `sort-package-json` (under `source-licenser`) now takes `globby` 11.1.0 through an `overrides` entry (was 10.0.0, which pulled `glob` 7.2.3, GHSA-c6wh-w8c3-cv3g, no patched 7.x).

## [0.25.0] - 2026-12-16
- Added (B-2026-12-15-3): `ChartCheck` sends a row's stickers at once, apart from its codes (a row's send still never covers a sticker, D97), as hds-forms-js `ChartReview`'s sticker strip. After a hand-over a monitor no longer confirms each day's open sticker one by one. Under the row sends, "Check the n stickers of {row}" ("Send the n stickers of {row} to {name}" with `actions.handOver`) opens a card: what it does, the strip of those stickers by day (a tap opens that day; the picture frames their band), then "Yes" (or "Send"). It goes through the host's `actions.confirm(ids, shownAt, undefined, ids)`, the stickers only, each in `stampsShown`. ChartReview's rule is followed: it is offered for any dated row with an open sticker, whether or not the row's codes are settled. It covers only open stickers (one changed or set aside is no longer open) and never one refused for good, which stays on its day. Once they are sent, their days are done. A refused sticker stays yellow on its day, marked "!" on the chart, with the reason given in the day's panel (a sticker's refusal is now shown there and marked like a code's). The card closes once its send is done, refusals included, as the row's code send does. New export `rowStampItems(cycle, pvs, settle)` (`hds-reader-ui/curation`). Texts `workspace.rowStamps*`, `workspace.stampDay` (en, fr, pt-BR).

## [0.24.0] - 2026-12-15
- Added (hds-reader-trainer, plan 153): `useReaderRun`'s `resume({ sessionId, documentId })` takes up a session opened before (a page reloaded while its review was not finished): its draft again (`GET`, polled while it still reads), no step run, no cost. A session the Reader no longer holds (it restarted: `unknown-session`) or any refusal ends in `error` with no session, so the way on is `start`. New export `sessionOfRecording(recording)` (`hds-reader-ui/session`): the session and the document a recording read, as its answers name them; null once it deleted the session.

## [0.23.0] - 2026-12-15

- Dev pins hds-forms-js 0.94.0 (was 0.92.0; `chartDraftOf` gives each row its `box`, B-2026-12-14-27) and hds-feminine-cycle-ui 0.26.0 (was 0.25.0; a day two chart rows share shows the other row's box under the cell, never as differs). `ChartCheck` inherits it through `chartDraftOf`; peer ranges unchanged.
- Fixed: the picture zone's redraw check (`usePictureFocus`) now counts a box's `note`, so a note that changes with no change of tone redraws the picture instead of leaving it stale. Latent until now (every note change also changed the tone); found while fixing B-2026-12-14-42.

## [0.22.0] - 2026-12-15
- Fixed (B-2026-12-14-42, MF's walk): after a row was handed over (its codes sent at once, answered `skip` with basis `handed-over`), the picture and the digital chart kept its boxes "To check", because each day's sticker stays open (a row's send never covers a sticker, D97) and an open sticker turned any done box into one to check. A box whose codes are all settled (sent, handed over, confirmed, the same as hers) is now toned done as soon as the hand-over lands, and its open sticker is flagged apart: a yellow line "Sticker to check" on its day in `ChartCheck` (`data-stamp-open`), the note "Sticker to check" on its picture box and `PictureBox.stampOpen`. The day is still reached by "Next to treat". A box with codes still open, or with a sticker and no codes, keeps its tone as before. `toneOf` / `pictureBoxesOf` follow the same rule (new `stampOpenOf`, `pictureBoxesOf`'s `stampOpenNote`); text `workspace.stampOpen` (en, fr, pt-BR).

## [0.21.0] - 2026-12-14
- CI (B-2026-12-11-34, security scan SS-2026-12-11-4): the actions are pinned to their commit SHA (`actions/checkout` v7.0.1, `actions/setup-node` v7.2.0), the workflow's token is read-only (`contents: read`), the checkout keeps no credentials.
- Dev dependency: `engine.io-client` 6.6.9 (was 6.6.8), so its `ws` is the shared 8.23.1 (was a nested 8.21.3, GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded pong replies). Lockfile only, under hds-lib's socket.io client.
- Dev pin hds-lib 2.130.0 (was 2.126.0; B-2026-12-02-17): `rowDayRefusal` no longer refuses a row running on past the next row's first days, so a host's `RowDays` `refuse` and `ProposedRowDays` `refused` follow; peer range unchanged (≥ 2.123.0).
- Texts: `reader.rowDayOverlap` ("…would overlap its neighbour…") now says what is refused, a row that would "start out of order with the row above or below"; new `reader.rowDayAbove` / `reader.rowDayBelow` for `overlaps-row-above` / `overlaps-row-below` ("…would start on or before the first day of the row above" / "…on or after the first day of the row below"), en, fr, pt-BR.

## [0.20.0] - 2026-12-11
- Changed (from Easy-Monitor, Loïc's PR #9; perki 2026-12-10, "remove once processed"): `ChartCheck`'s row card closes once its send is done, refusals included; a value refused for good (not changed meanwhile, not a failed call) settles its day on its own and is never resent with its row. New export `rowSendDays(cycle, pvs, settle)` (`hds-reader-ui/curation`), the days of a row that can go at once.

## [0.19.0] - 2026-12-11
- Added (name detection, perki 2026-12-09, for hds-reader-trainer): with a profile `identityMode: 'return'` (or `'match'`), a read can end `identity-pending`; `useReaderRun` gives `identify()` (what the Reader printed as the person, in `identity`: `printed` with `name` and `birthDate` on a born-digital PDF, `box-only` on a picture, D74 Q5, `none-found`, …) and `settleIdentity('mine' | 'not-mine')` (`mine` gives the values the Reader withheld). New steps `identify` and `identity`, type `RunIdentity`. A key without the identity scope: the opening is refused (403), the run opens again without an identity mode and says `identityUnavailable`. Needs a Reader with the trainer keys' `identity:return` scope (engine v0.75.0 deploy, HDS3).
- Added (from Easy-Monitor, perki 2026-12-09): `PhotoViewer` (`hds-reader-ui/curation`), a photo to read: zoom −/+ on fixed steps (`PHOTO_SCALES`), a quarter turn, back to the original, the zoom in %, drag-pan; `fill` / `compact` sizing; `src`, or the host's own `image`. On screen only: the photo is never changed.
- Changed: `Picture`'s `fallback` is optional. Left out, the zone shows a `PhotoViewer` of the new `url` (`alt`) while no box is in hand; a given `fallback` (null included) is shown as before.
- Added (from Easy-Monitor's chart check, perki 2026-12-09): `ChartCheck`, a chart read from paper checked day by day over the workspace's zones, built on hds-forms-js `chartDraftOf`: the digital chart (`CycleChart`) with each day's tone and reason in the document zone; the day in hand in the work zone (HDS's Creighton entry filled with what was read: Validate / Save / Save and replace hers / Clear / Undo; a "?" box on `AskCard`, with "Enter this day" when it has no reading; the box's sticker on its own line); previous, next and next to treat; a row's one-shot confirm (or send, with `actions.handOver`); the picture driven with `usePictureFocus`. Locked until every row is dated (`locked` overrides). Every decision goes through the host's `actions` (hds-forms-js `ConversationActions`), a sticker's with `stampsShown`; typed entries (`onEnter`), replacing her record (`onReplace`), the row's day (`onEditRowDay`, `onOpenInitial`) and her record's words (`herNotation`) are the host's callbacks. The HDS model is passed in (`items`, `getHDSModel().itemsDefs` fits). Types `ChartCheckProps`, `ChartCheckItems`, `ChartCheckEntry`, `ChartCheckEnter`, `ChartCheckReplace`.
- Added (engine 0.86.0 read cache, hds-lib 2.126.0): `useReaderRun`'s `start({ fresh: true })` reads with the provider again, never from the engine's stored read of a trainer document; `start()` lets the engine use it. Dev pin hds-lib 2.126.0.
- Added (plan 128 D118): in `ChartCheck`'s day panel a box's I (intercourse, `fertility-sexual-activity`, proposed `unspecified`) has its own line in the entry, "Intercourse (I) on this day", ticked as read, with HDS's field for its protection when the model has the item: sent with the day (kept: confirm, protection said: correction, unticked: set aside), never confirmed unseen.
- Changed: peer dependencies `hds-feminine-cycle-ui` ≥ 0.25.0 (the I drawn in the day cell), `hds-forms-js` ≥ 0.92.0 (the I in `chartDraftOf` and ChartReview); dev pins hds-feminine-cycle-ui 0.25.0, hds-forms-js 0.92.0, hds-lib 2.125.0.
- Added (set v3, HDS3's bench rule, round 19): `scoreChart` scores the intercourse mark apart from the four parts (their verdicts unchanged): per truth mark `exact` (an I read), `held` (its box read without it), `not-read`, `absent`, and `WRONG` for an I read where the truth has none, in `intercourse.tally` (only when the truth or the draft has a mark). `cellOfBox` reads the engine's `fertility-sexual-activity` part as `proposal.intercourse: 'I'`, never into the code. Types `MarkVerdict`, `MARK_VERDICTS`.
- Changed (perki 2026-12-10, plan 128 D118): a Creighton intercourse mark ("I") is written as `fertility-sexual-activity` `unspecified` (protection not stated: the chart never says it; data-model 4.58.0) by `formOf` / `toValues`, no longer kept aside; `notation.ts` reads it back from a day's events. The score (`score/rule.ts`) leaves it out until HDS3's bench rule counts it (parity vectors).
- Changed (perki 2026-12-10, through Easy-Monitor): `Picture` has no "Intensity" slider; the selected box keeps its fixed overlay (35 %). `storageKeys.intensity` is no longer read or written.
- Changed (perki 2026-12-10): in `ChartCheck`'s day panel the box's sticker is answered in the entry, among the method's stickers (`stampChoices`, drawn with `StampSwatch`) and "No sticker", like the codes; sent with the day's Validate / Save (kept: confirm, changed: correction, none: set aside, each with `stampsShown`). No separate "Confirm the sticker / Change the sticker / Not this sticker" line.
- Added (perki 2026-12-10): a sticker validated (confirmed or changed) is flagged on its day in the digital chart, a green line (`data-stamp-done`, "Sticker validated"), while the day's codes may still be open.
- Changed (Easy-Monitor, 2026-12-10): `RowDays` shows a skipped row's question (`skipped`, set aside) as done: "unknown", no Skip, its pencil to give the day later. Before, it stayed open and looked as if nothing had happened. Easy-Monitor's `passedAsDone` can go.
- Changed: `ChartCheck` has no `columns`: a row being curated is always one line of its 35 boxes (`ROW_BOXES`), the chart scrolling sideways on a narrow zone, never broken into lines of 14 or 7 (perki 2026-12-10).
- Added: `ChartCheck`'s `formatDate` (passed to `CycleChart`); by default the day above a box is the day and the month in words (`dayInWords`: "Sep 8", "8 sept."), not "9/8", whose order depends on the language (perki 2026-12-10).
- Added: texts `workspace.viewer.rotate`, `workspace.viewer.reset`, `workspace.initialFirst`, `workspace.initialFill`, `workspace.nextToTreat`, `workspace.dayLine`, `workspace.dayUndated`, `workspace.editRowDay`, `workspace.save`, `workspace.validate`, `workspace.saveReplace`, `workspace.clearDay`, `workspace.undoCorrection`, `workspace.hersDiffers`, `workspace.state.*` (en, fr as Easy-Monitor words them, pt-BR not yet read by a native speaker).

## [0.18.0] - 2026-12-09
- Changed (plan 128 D116, data-model 4.79.0): a yellow or yellow + baby sticker is shown and confirmed as any other. Nothing in this lib refused or hid one; `sessionActions` takes it as any stamp (`stampsShown`, `stamp-differs` whole), `ToneMark` draws it with its name, as hds-lib 2.123.0 and hds-forms-js 0.89.0 now do. Tests for both.
- Changed: peer dependencies `hds-lib` ≥ 2.123.0, `hds-forms-js` ≥ 0.89.0; dev pins hds-lib 2.123.0, hds-forms-js 0.89.0.

## [0.17.0] - 2026-12-08
- Added (plan 128 D97, data-model 4.78.0): a box's stamp (sticker). `sessionActions` confirms or corrects a stamp only when the call names it in `stampsShown` (hds-forms-js 0.88.0's row sticker strip, day line and cards pass it), else refuses it `stamp-not-shown`: a row's or a day's confirm of the codes never covers one. A box asked `stamp-differs` is confirmed whole, every open part named, else its asks are refused `not-whole-box`; a `correct` covers one part. As hds-lib 2.122.0's `acceptProposedValues`, in the same order. Corrections of a stamp come from hds-forms-js's `StampGridPicker`.
- Added: `stamp-differs` in `BOX_REASONS` (`reasonOf`, `ReasonBadge`; "≠" under `ToneMark`), text `reason.stamp-differs` (en, fr, pt-BR, as hds-forms-js words it).
- Added: `ToneMark` takes `stamp` and draws the box's sticker as the method does (hds-forms-js `StampSwatch`), its name in words; `stampOfDay(events)` gives it from a chart draft's day (a corrected stamp drawn corrected); `PictureSyncBox.stamp`; `BoxStamp`.
- Changed: `toneOf` reads `stampIds`: a box's open stamp is a value to check.
- Changed: peer dependencies `hds-lib` ≥ 2.122.0, `hds-forms-js` ≥ 0.88.0, `hds-feminine-cycle-ui` ≥ 0.23.0.

## [0.16.1] - 2026-12-08
- Fixed: `correctionExport` wrote `?` as the `read` and `kept` code of any box with a stamp part: the box's code carried the stamp's name in brackets (`10KL X2 (Green)`), which is not a code. The code is now built without the stamp, and the stamp is exported apart by its id (`readStamp`, `keptStamp`, `?` for one not of the id form). Seen by HDS3 on the trainer's exports.

## [0.16.0] - 2026-12-07
- Added: a "?" box (D110, data-model 4.77.0, status `ask`, reason `marked-unsure`) is answered and shown. `sessionActions` takes a `confirm` or `correct` of it, as hds-lib's `acceptProposedValues`, only when it names the asks of that one box and nothing else (hds-forms-js `AskCard`: "Yes, as read", "Correct it"); mixed with anything else they are refused `ask-not-alone`, one with no reading `no-proposal`. `withDecisions` and `correctionExport` count such an answer like any other.
- Added: `reasonOf(ref, conversation)`, why a box is to settle: `marked-unsure` while a "?" box of it is open. The picture says it after the box's tone and beside the name of the box in hand (`ReasonBadge`, new); `ToneMark` takes `reason` and shows a "?" under its mark, its words for a screen reader and on hover. New text `reason.marked-unsure` (en, fr, pt-BR, as hds-forms-js words it). `PictureBox.note`, `PictureFocus.reason`, `PictureSyncBox.reason`; `pictureBoxesOf` option `note`.
- Changed: `toneOf` reads hds-forms-js 0.87.0's `askIds`: a box asked is **to settle**. A ref with no `askIds` (built by a host) is still read.
- Added: `isAnswerableAsk`, `mayBeConfirmed`, `BOX_REASONS`, `BoxReason`.
- Changed: peer dependencies `hds-forms-js` ≥ 0.87.0 and `hds-lib` ≥ 2.121.0.

## [0.15.0] - 2026-12-07
- Fixed: a value whose `status` is not confirmable could be confirmed or corrected by the operator. A row or day confirm (hds-forms-js before 0.87.0 draws a "?" box, D110 `ask`, as a value read) confirmed it, `withDecisions` showed it confirmed, `correctionExport` counted it `as-proposed`, and `toneOf` showed it as a value to check. Now, as hds-lib's `proposalRefusal`, only `clear` and `check` are confirmable: `sessionActions` refuses any other (`refused`, reason `status`; an unknown candidate `unknown-candidate`) and records nothing for it, `withDecisions` and `correctionExport` ignore a `confirm` or `correct` of one, `toneOf` shows the box **to settle**, and a run's journal leaves the refused values out. `skip` stays open to every value. Needed before hds-reader-engine v0.71.0 (plan 128 round 15).
- Changed (API): `sessionActions` takes `proposedValues: () => ProposedValueView[]`, the run's values at the time of an action. `useReaderRun` passes them.
- Changed: a `correct` of a part not read is refused too (it was recorded, and exported as `corrected`); an entry for such a box is an entry of her own, as hds-lib has it.
- Changed: a read document stays `awaiting-answers` (`statusAlertOf`) while a "?" box with a reading is open (D110: it waits for her answer like a value to check); one with no reading does not hold it up, like a box not read.
- Added: `isConfirmable`, `isConfirmableStatus`, `isUndecided`, `STATUS_ASK` (`hds-reader-ui/session`).

## [0.14.1] - 2026-12-04
- Fixed: `RowDays` said "Row 1, day of box 1:" for a row's first box; it says "Row 1 day:" (and "Row 1 day: …" once answered), as before 0.10.1. Another box keeps "Row 1, day of box 8:". Seen by Mater Fecunda.

## [0.14.0] - 2026-12-03
- Added: the Reader's quota state for session hosts (plan 128 phase Q, Q1). `useReaderRun` gives `quota`, as the Reader's latest answer said it; its new option `reads` (`chart`, `picture`, `pdf`) stops a live run the session's opening says would be held: the session is deleted, nothing is sent, the run is `idle` again. `useRunQuota(client, run)` joins it with the sessions server's `GET /state` (hds-forms-js `useReaderQuota`; show its `ReaderQuotaNotice`). `ReaderThread` takes `quota` and says a limit under the thread; it withdraws nothing. With an older engine, or in a replay, nothing is known and everything is offered.
- Added: `readerHoldOf`, why a document `being-read` waits. The phases of `readerPhaseOf` do not change.
- Changed: a recording no longer keeps an answer's `quota` (the key's own use that day).
- Changed: peer dependencies `hds-lib` ≥ 2.113.0 and `hds-forms-js` ≥ 0.83.1.

## [0.13.0] - 2026-12-03
- Added: `hds-reader-ui/score`, a chart read scored box by box against what the paper holds: `scoreChart(draft, truth)` gives a verdict per truth box (`exact`, `partly (right parts)`, `WRONG`, `not-read`, `not-read (must ask)`, `absent`), their tally and the draft boxes outside the truth. Written from HDS3's spec and checked on its 26 parity vectors (`tests/score/vectors.json`, synthetic; plan 148 H4). With the adapters from a session's draft (`draftCellsOf`, `boxesOf`) and from a truth chart (`truthCellsOf`, optional `mustAsk`). A session's draft lists no empty box, so one read as empty scores `absent`.

## [0.12.0] - 2026-12-03
- Added: "See everything" in `ReaderThread`'s status bubble, as the webapp's chat has: every question and value of the document at once (hds-forms-js `DocumentConversationCard`), over the same run (values decided locally, questions answered through the session, nothing while a step runs). New prop `cardClassName` (the card's surface classes). Plan 148 phase 6.

## [0.11.0] - 2026-12-03
- Fixed: in a replay, an answer the recording does not hold ended the run in `error` (`ReplayMismatchError`), and `ReaderThread` said "Could not be read" with no next step. Now `useReaderRun` refuses that answer only (`{ ok: false, reason: 'not-recorded' }`): the run stays where it was and the other recorded answers still play. Any other request the recording did not make still throws.
- Added: `ReaderRunState.notRecorded`, true until the next step; `ReaderThread` says it under the step (new text `thread.notRecorded`, en, fr, pt-BR).

## [0.10.1] - 2026-12-03
- Fixed: `RowDays` said "Row 1 day:" while the question asks the day of the row's marked box, not always its first: a day typed for box 1 was refused on box 8 ("Box 8: read January 29, you gave January 22"). It now names the box: "Row 1, day of box 8:" to type, "Row 1, box 8: January 29, 2025" once answered (new texts `reader.rowDayBox`, `reader.rowDayBoxDone`, en, fr, pt-BR); "Row 1 day:" stays when the question gives no column. From perki's live test, via Easy-Monitor.

## [0.10.0] - 2026-12-03
- Added: `ReaderThread` (`hds-reader-ui/session`), a Reader session run as the person's chat with the Reader would show it, from hds-forms-js's conversation bubbles: the document's state and notices (`DocumentStatusBubble`), her answers (`ConversationAnswerBubble`, runs folded), the Reader working (`ContactWorkingIndicator`), then the one step that waits for her (`nextStep` + `ConversationStepBubble`). A simulation over a session, not the webapp chat: no identity question, no proposed document, no check against her record. Nothing is answered without her act (R3). The host owns `useStepChoices(null)` and loads the HDS model. Plan 148 phase 6, Fable-reviewed design.
- Added: the adapters it uses, exported: `statusAlertOf` and `noticeAlertsOf` (a session's state as task-status and notice alerts), `threadAnswersOf` (her acts as answers), `withSessionAnswers` (her row days as answers, so the next row's day is pre-filled); `RunForThread`.
- Added: `ReaderRunState.journal` (`RunJournalEntry`): what was answered and decided through a run's `actions`, timed; cleared by `start`. `ValueDecision` and `correctionExport` stay date-free.

## [0.9.0] - 2026-12-03
- Added: `ProposedRowDays`, several rows' days saved in one act of hers (data-model 4.73.0 R3: one act may save several rows, each shown with its day and its box). It lists each open row she may change whose pre-filled day the reader would not refuse, with its box cut from the picture and outlined (`BoxCrop`, HDS3's ruling 2026-12-03), and one "Save these N days" button for the rows whose box is shown; a row whose box cannot be shown is left to `RowDays`. The host gives `pictureOf(q)` and sends the `onSave` answers top-down, stopping at the first refusal. Also `proposedRowDays`, `rowBoxOf`, `cropView`. From Easy Monitor's list (custom-easy-monitor ab74276), asked by Easy-Monitor.

## [0.8.0] - 2026-12-03
- Removed (breaking): `nextDeducedRow`. Data-model 4.73.0 R3 ("No day without her act"): an app sends a `confirm` on a `which-row-date` only after she saved that day for that row, shown with the row's box, never by itself, whatever gave the day, a true deduction included. A host that auto-dated rows with it shows the day as a pre-fill instead (`RowDays` with `suggest`, which she saves with "Confirm"); one act of hers may save several rows, each shown with its day and its box.
- Changed: `deducedRowDay` is documented as a pre-fill only; `RowDays`' `isAuto` is kept to label rows a host dated by itself before 4.73.0.
- Changed: peer dependency `hds-lib` ≥ 2.108.1 (data-model 4.73.0: the printed day's year chained from the nearest row with a day, else the first day, never today's; `firstDay` on the first asked row of page 1; a second `is-this-yours` refused).

## [0.7.1] - 2026-12-02
- Fixed: `nextDeducedRow` dated rows from their printed day and month. Since hds-lib 2.106.0, `suggestedRowDays` pre-fills a row's printed date before the deduction, and with no dated row above it took today's year: an older chart got this year's days, and a host that auto-dates (Easy Monitor) confirmed them. Only a true deduction (the day after the last box of the row above) is dated now; a printed date stays a pre-fill she saves or changes, and a row with one is dated by deduction only when that pre-fill is the same day. `deducedRowDay` (the day shown) is unchanged. Reported by HDS3.

## [0.7.0] - 2026-12-02
- Added: a Reader session run shows its progress too (C-9, second part). `useReaderRun` passes hds-lib's `onPoll` to `submit`, `read` and `answer`, keeps the polled `reading` envelopes' `progress` (engine 0.57.0) in its state and log (`progress`, null once the step is over), and `stepsFromSessionRun` puts it on the `working` step, so `ReadingSteps` says "Reading… · 3 of 12 rows read" for a session host as for a CMC one. `progressOfEnvelope(env)` reads it tolerantly. `ReadingProgress` is now exported from `hds-reader-ui/session` as well.
- Changed: peer dependency `hds-lib` ≥ 2.106.0 (`onPoll`, typed `progress` on the envelope).
- Changed: `fixtures/practice-charts/` redrawn at 2000×1400 by Mater Fecunda's generator (custom-mater-fecunda `f4d64f3`): the Reader read nothing on the old 1600×450 set (`too-small`). Same names, seeds, texts and `truth.json` format; 41 stamps differ (the generator's stamp rule was tightened, yellow only over mucus), and `truth.json` follows the new pictures. Synthetic only.

## [0.6.0] - 2026-12-02
- Added: `ReadingSteps` says how far the Reader is while it reads ("Reading… · 3 of 12 rows read", the hds-forms-js `readingProgressText`). `stepsFromConversationAlerts` puts the latest `task-status`'s `progress` (data-model 4.69.0, hds-lib `progressOf`) on the `working` step; a step hds-forms-js cannot word, or no counts, keeps "Reading…". Type `ReadingProgress`. Asked by Easy Monitor (C-9). `stepsFromSessionRun` does not carry progress yet: hds-lib's session client polls `reading` itself and does not hand over the envelopes in between.
- Changed: peer dependencies `hds-lib` ≥ 2.105.0 (`progressOf`, progress alerts kept apart) and `hds-forms-js` ≥ 0.80.0 (`readingProgressText`).

## [0.5.4] - 2026-12-02
- Changed: `ReadingSteps` says why the Reader holds a copy while it still waits: the latest `on-hold` step shows the hds-forms-js `hold.<code>` text (`daily-limit`, `busy`, `paused`; any code hds-forms-js adds later, such as `monthly-limit`, without a change here). An earlier hold, or a code without a text, keeps the generic "Waiting to be read". Asked by Easy Monitor (C-12): a held copy looked like a slow one.

## [0.5.3] - 2026-12-02
- Tests: the replay test over the live recording now loads it (0.5.2 was tagged with this test failing; its code is unchanged and correct).

## [0.5.2] - 2026-12-02
- Fixed: `replayFetch` skips recorded GETs the replaying client does not make, such as fewer polls or the recorder's last read before its DELETE. Ending a session while replaying the live recording no longer throws `ReplayMismatchError`. A write out of order still throws.

## [0.5.1] - 2026-12-02
- Added: `fixtures/session/live-s-creighton-0003.json`, the first live recording of a chart read: synthetic chart `fixtures/reader-charts/s-creighton-0003-handwritten.png` on demo, engine 0.55.1, KB 0.21.0, 100 boxes and 4 questions. `fixtures/session/live-no-result-too-small.json` records a read with nothing found.
- Changed: `record:live` accepts `fixtures/reader-charts/`, synthetic charts the Reader team gave.

## [0.5.0] - 2026-12-02
- Added: `PictureSync` / `usePictureSync` (`hds-reader-ui/curation`): the picture's boxes from a chart draft's anchors (hds-forms-js `chartDraftOf`, or a `useReaderRun`'s `draft`), toned, the selection kept in sync both ways with `ChartReview` (`selected` frames its box, a click gives `onPick({ cycleId, day })`), the row in hand framed (`focusedRow`: its question id or row id). `page` keeps one page's anchors (a one-page scan), else every page's. Reads only a document conversation's `proposedValues` and `questions`: works for an HDS conversation and a Reader session's. Generalised from the trainer's.
- Added: `toneOf(ref, dated, conversation)` (a box's tone: to settle, to check, read with confidence, done) and `pictureBoxesOf(draft, conversation, { label, page })`. Types `PictureSyncProps`, `PictureSyncBox`, `PictureSyncConversation`, `ToneConversation`.
- Added: text `workspace.box` ("Row {{row}}, day {{day}}") in English, French and Brazilian Portuguese; replaced by `ReaderUiProvider strings` or `PictureSync`'s `boxLabel`. The pt-BR is not yet reviewed by a native speaker.
- Changed: `usePictureFocus` sets the picture zone again whenever what it shows changes (its id, picture, label, anchor, selected box, or a box's place, label or tone), not only when its `id` does. A label that changes with the language no longer stays stale (Mater Fecunda: "Row 1, day 1" stayed after switching to pt-BR), and hosts need not put labels or tones in the `id`.

## [0.4.1] - 2026-12-02
- Fixed: `useReaderRun`'s default profile and `record:live` no longer send `kinds: ['menstrual-cycle-chart']`. The engine (v0.55) refuses a session without the lab kind, so the session now opens every kind the key may read.

## [0.4.0] - 2026-12-02
- Added: `ReadingSteps` (`hds-reader-ui/curation`): the Reader's steps while it works, with their times since sending (sent, started, N values, N questions, notices, holds, done or failed), a spinner and a running clock on the step under way; a polite live region that does not announce the clock. Presentational over a neutral `ReadingStep[]`, made by `stepsFromConversationAlerts(alerts, sentAt, { about })` for a CMC host (hds-lib `listConversationAlerts`) or `stepsFromSessionRun(run)` for a `useReaderRun` host. From Easy Monitor's `ReadingSteps`.
- Added: `useReaderRun`'s state carries a `log` (each change of phase, step, status, hold or error code and draft counts, timed; type `RunLogEntry`), and a `now` option for its clock.
- Added: `RowDays` with `conversation` reads hds-lib `cmcConversation.gridRows`: a row whose day the reader did not keep (`day-not-kept`) is shown open with "The reader did not keep the day … you gave: give it again", and the row below, still to date, says "Date row … first". The host's hint wins (Easy Monitor's handling unchanged, nothing doubled), except the library's own `reader.rowDayUnknown` text on a row blocked that way. `gridRows` is in hds-lib 2.101.0: the peer range (≥ 2.102.0) is unchanged.
- Added: `readerPhaseOf` and `ReaderPhase` / `ReaderPhaseInput`: a document's phase for a list of charts (`not-read`, `launching`, `being-read`, `read`, `failed`, `checked`), from a CMC task-status, a session status or a `useReaderRun` run; the recommended labels in the README. From Easy Monitor's `phaseOf`.
- Added: texts `reader.rowDayNotKept`, `reader.rowDayNotKeptNoDay`, `reader.rowDayAboveNotKept`, `reader.steps.*` in English, French and Brazilian Portuguese. The pt-BR of these new texts is not yet reviewed by a native speaker.
- Fixed: `chartOf` rows of values saved from a Reader check (Mater Fecunda): a value's paper column is also read from `clientData.hdsSourceGrid.column` (data-model 4.51.0, HDS D76) when `clientData.hdsSourceAnchor` is present, not only from `sourceKey`. Such charts were grouped by date alone and their rows merged.

## [0.3.1] - 2026-12-02
- Added: Brazilian Portuguese (`pt-BR`) for every text, from Mater Fecunda. A native speaker has not read it yet (MF OQ-06). hds-lib reads it for `pt` too.

## [0.3.0] - 2026-12-02
- Added: `RowDays` `printed` (the date printed under the row's asked box, said beside the day to type: "Printed on the chart: 27.10") and `discrepancy` (a day given, typed or answered, that disagrees with the dates read on the row: "Read on the chart: 27.10, you gave: 29.09", with the box when known; a warning, never a block). Both come from the host, with no date rule in the lib (C-8). Type `RowDayDiscrepancy`.
- Added: `npm run record:live`, which records a live Reader session on a synthetic chart as a fixture (key from a file, self-checked).

## [0.2.4] - 2026-12-02
- Changed: `RowDays`' save button reads "Confirm" / "Confirmer" (`reader.rowDayConfirm`) while the date holds the suggested day, and "OK" on a typed day or with no suggestion. Same action; the accessible name follows the label.

## [0.2.3] - 2026-12-02
- Fixed: `draftSpan` and `nextDeducedRow` in a Reader session: an answered row whose question carries no answer takes the day its dated values give (`datedRowDays`), so the span covers it and a deduced row already dated on the deduced day is not dated again. A question that carries its answer (Easy Monitor) is read as before.

## [0.2.2] - 2026-12-02
- Fixed: `RowDays` in a Reader session showed "Row 1 day: unknown" once a row was answered (a session's questions carry no answer). New `conversation` prop: a row whose question has no answer takes the day its dated values give (hds-forms-js `chartDraftOf`'s row start, at the asked column), exported as `datedRowDays`. A question that carries its answer (an HDS conversation, Easy Monitor) shows that day, as before.
- Fixed: recordings are kept relative to the endpoint's path also for a relative endpoint (`/reader`, a dev proxy): `/sessions/...`, not `/reader/sessions/...`. `replayFetch` matches a recorded path whatever the prefix, the recording's or the replaying endpoint's (a recording made before 0.2.2 under `/reader` replays too).
- Fixed: the workspace and settings contexts are made once per page (`Symbol.for` on `globalThis`), so a dev server that loads the library's source twice (Vite) no longer splits them (the picture showed no boxes). README "Using with Vite" gives the `optimizeDeps` setup as well.

## [0.2.1] - 2026-12-02
- Fixed: dark mode text. Under hds-style's dark palette the zones went dark while their text stayed dark grey: the text and every other stock neutral (`stone-*`, `bg-white`, the row-day refusal and hint) are now `reader-*` colours on new variables, `--hds-reader-ui-text`, `-text-muted`, `-input`, `-outline`, `-disabled`, `-error-text`, `-warning-text`, defaulting to hds-style tokens. Easy Monitor keeps its look by adding them to its mapping (README).
- Added: `hds-reader-ui-zone`, `hds-reader-ui-splitter` and `hds-reader-ui-tone` hook classes, beside the old ones on the same elements.
- Deprecated: the `em-zone`, `em-splitter` and `em-tone` hook classes, kept for Easy Monitor's CSS; use `hds-reader-ui-*`.

## [0.2.0] - 2026-12-02
- Changed: brand-neutral styling. The components no longer need the host's `brand-*`/`sand-*` colours: import `hds-reader-ui/css/tokens.css` (the `reader-*` colours on `--hds-reader-ui-*` variables, defaulting to hds-style tokens) beside the `@source`; README gives Easy Monitor's mapping.
- Added: `hds-reader-ui/session`: the Reader's session API, live or replayed, over hds-lib's `readerSession.sessionClient`: `createReaderClient` (live or replay), `recordingFetch` / `replayFetch` (`hds-reader-recording/1`: no `Authorization` header, a document's SHA-256 instead of its bytes), `sessionActions` (answers to the session, value decisions to a local `DecisionStore`), `useChartDraft`, `useReaderRun` (open → submit → read → answers, `busy`, `needs-document` resubmission, delete on leave and unmount), `correctionExport` (codes only, per box). `fixtures/session/`: two hand-written synthetic recordings.

## [0.1.0] - 2026-12-02
- Added: `hds-reader-ui/creighton`: the typed Creighton chart (`readCell`, `readRow`, `rowProblem`, `restoreChart`, `toValues`, `prepareChart`, `chartOf`, `notationOf`, `cellOf`, `useChartNotation`…), extracted from Easy Monitor (`custom-easy-monitor` 5b007a7) with its tests. `ChartDraft` is also exported as `TypedChart`.
- Added: `hds-reader-ui/curation`: `Workspace` (three zones, four layouts, keyboard splitters, stacked below 1024 px), `InZone`, `usePictureFocus`, `Picture` (zoom, drag-pan, boxes, overlay intensity), `RowDays`, `ToneMark`/`ToneLegend`, the row-day deductions (`deducedRowDay`, `nextDeducedRow`, `draftSpan`…), `useDragPan`.
- Added: `ReaderUiProvider` (logger, storage keys, wording), FR and EN texts following hds-lib's preferred locale.
- Added: `fixtures/`: 20 synthetic practice charts with their truth.
