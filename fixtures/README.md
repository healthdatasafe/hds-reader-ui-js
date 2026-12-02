# Synthetic charts with truth

> Copied with Easy Monitor's `samples/` (`custom-easy-monitor` commit 5b007a7, 2026-12-02): the 20 practice charts,
> their `truth.json`, `synthetic-chart.png` and the note below, unchanged. Paths in the note are that repository's.
> **Synthetic only:** never add a real chart, a photo of one, or anything derived from a person here.

Invented data only (`_claude-memory/safety.md`). `practice-charts/` copied from the sibling `../mater-fecunda/samples/` on 2026-11-27 (plan 05 step 6). `synthetic-chart.png`: a made-up coloured grid without codes, from `make-synthetic-chart.mjs`, for photo upload tests.

`practice-charts/`: 20 drawn charts and `truth.json` (780 filled days). Made by the panel's practice generator (`src/datasets/creighton/practice.ts`, one seed per chart) on 2026-11-25. Invented data: nothing here comes from a person, and no name is in it.

`truth.json`: one entry per image: `file`, `seed`, `rows[]` (`row`, `startDate`, `days[]`: `cycleDay`, `date`, `raw` as written, `stamp` as drawn; '' means empty). An empty day is empty, never "dry". The first day of a row is not a cycle start.

Limits, for whoever measures a reader on it:

- Printed type on our own grid (3 rows of 14 days), with the stamp as a coloured strip that carries its name. No handwriting, no paper form, no photo.
- Codes: 2, 4, 2W, 6C, 8C, 8CK, 10K, 10KL only. Bleeding H, M, L, VL. No `B`, no `I`, no count, no missing frequency, no correction or crossing out.
- The code frequencies are the generator's, not those of any real population.
