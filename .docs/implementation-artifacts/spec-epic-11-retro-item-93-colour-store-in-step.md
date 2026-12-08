---
title: 'Keep the colour store and <html> in step (epic-11 retro item 93)'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '4a269ac87b465aaa2b21464397e2330320395984'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-11 retro action 1 (`epic-11-retro-item-93-make-the-colour-store-keep-html-and-memo`, `.docs/implementation-artifacts/epic-11-retro-2026-11-23.md:47-87,155`). All of the following were still present on 2026-12-08, in `frontend/lib/colours/storage.ts`:
1. **R1:** `setKeyColour` merges what is stored, including another tab's colours, into memory, but `apply(change)` sets only the changed entry on `<html>`. Afterwards memory and the wall disagree. The popover opens on the colour in memory, and Esc, or Done with no change (`previewKeyColour(entry, null)`), repaints the wall in the other tab's colour without notice (**R7**).
2. **R2:** when storage can be read but not written, `latest()` rebuilds memory from the stale stored JSON. A second change then drops the first, unsaved change from memory: A's popover opens on the old colour, and Esc repaints it back.
3. **R3:** no test catches R1 or R2. The two-tab test checks only the stored JSON, and the blocked-write tests make one change each.
4. **R6:** the store reads storage again only when it writes. That write-time merge is the only refresh path, and it is what produces R1.

**Approach:**
1. After every `setKeyColour`, each of the eight `--colour-*` variables on `<html>` equals the store's memory. The store sets every variable whose value differs from what memory held before (the change, its derived partner, and anything merged in from another tab).
2. The store remembers the variables this page changed but could not store. A merge lays those unsaved values over what is stored, then the new change. A successful write forgets them. So a failed write never loses an earlier change of this page, and another tab's colours are still merged.
3. **R6:** no `storage` event listener. Live cross-tab repaint stays out of scope, as accepted in spec 11.2 and `issues.md`. With point 1, the write-time merge keeps `<html>` and memory equal.
4. **R7** goes away with 1 and 2: Esc and an unchanged Done restore the colour the wall shows.

## Boundaries & Constraints

**Always:**
- Colours stay in this browser only (never sent to the server).
- Every storage access stays in try/catch.
- The "Colours can't be kept" note keeps working as today (`isColourStorageAvailable`).
- `parseStoredColours` stays self-contained, because the boot script runs its source.

**Never:**
- No backend change and no new storage key.
- No change to `colour-popover.tsx` behaviour beyond what the store fix brings.
- No `storage` listener.
- No change to the hex spellings (R5 is deferred elsewhere).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Two tabs | this tab sets slow; another tab stores fast; this tab sets dead | memory has slow, fast and dead; every `--colour-*` on `<html>` equals memory (fast included); storage has all three |
| Two tabs, derived pair | another tab stores best + best-on-light; this tab sets slow | `--colour-best` and `--colour-best-on-light` show the other tab's pair |
| Esc after a merge (R7) | as in "Two tabs", then `previewKeyColour("fast", null)` | `--colour-fast` stays the other tab's colour (no repaint) |
| Failing writes, two changes | `setItem` throws; set slow, then set dead | memory and `<html>` keep both slow and dead; storage unchanged; `isColourStorageAvailable()` false |
| Failing writes, Esc | as above, then `previewKeyColour("slow", null)` | `--colour-slow` stays the new slow colour |
| Writes recover | after failed writes of slow, a write of dead succeeds | storage holds slow and dead; nothing is unsaved after that |
| Failing writes, other tab | `setItem` throws; another tab's stored fast is readable; set slow | memory has the other tab's fast and the new slow; `<html>` matches |
| e2e Esc (blocked storage) | blocked `setItem`; Slow-moving set to Teal, then another entry changed; Slow-moving's popover opened and Esc pressed | the wall's slow bins and `--colour-slow` stay Teal; the popover opened on Teal |

</frozen-after-approval>

## Code Map

- `frontend/lib/colours/storage.ts`:
  - `latest()` (139-147), `apply()` (157-164), `store()` (166-173), `setKeyColour` (205-214).
  - Add a module-level record of unsaved variables, next to `values`/`entries` (94-96). `setKeyColour` builds `next` from `latest()`, then the unsaved values, then the change. It applies every variable where `next` differs from the previous `values` (or simply all eight). `store()` reports success, so the unsaved record is cleared on success and grows on failure.
  - `previewKeyColour(entry, null)` (221-233) restores from `load()` (memory). It needs no change once memory and `<html>` agree; check this.
  - Tests reset module state through `freshStore` (module re-import). Keep the new state module-level, as `values` is.
- `frontend/components/common/wall/colour-popover.tsx:250-266`: `finish`/`start` read `current[entry]` from `getKeyColours()`. No change expected.
- Tests:
  - Vitest `frontend/tests/fr42_key_colours_storage.test.ts`: the `freshStore` helper and `storage.failWrite` / `storage.items` fakes (around 30-70); the two-tab test (247-254) and the blocked-write test (256-264). Add a test per matrix row, named `fr42_retro93_…`. In the two-tab cases, check every `--colour-*` on the fake `style` against `getKeyColours()` and memory.
  - e2e `frontend/e2e/key-colours.spec.ts`, the blocked-storage step (333-353, inside "uj4 fr42 change Slow-moving to Teal…"): after the Teal Done, change a second entry (for example Fast-moving to a preset), then open Slow-moving: it opens on Teal, Esc leaves `rootSlow` Teal and the slow bins Teal (`expectSlowBin`). Title note: append `retro93` to the test name or add a separate `uj4 retro93 …` test.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/lib/colours/storage.ts`: the unsaved record and applying every differing variable.
- [x] `frontend/tests/fr42_key_colours_storage.test.ts`: one test per matrix row except the e2e row.
- [x] `frontend/e2e/key-colours.spec.ts`: the Esc check after a second change under blocked writes.
- [x] `.docs/implementation-artifacts/sprint-status.yaml`: set item 93 to `done`.

**Acceptance Criteria:**
- Given each matrix row, then a test pins it.
- Given the existing key-colour Vitest and e2e tests, when they run, then they pass unchanged, apart from the new steps.
- Given `key-colours.spec.ts`, when it runs in chromium, firefox, msedge and webkit, then it passes with 0 failed, flaky or skipped.

## Implementation Notes

- `storage.ts`: a module-level `unsaved` record holds the variables this page could not store. `setKeyColour` merges stored, then `unsaved`, then the change, sets all eight variables on `<html>` (`apply(next)`), and clears `unsaved` when `store()` reports success, else adds the change to it. No `storage` listener; `previewKeyColour` and `colour-popover.tsx` unchanged.
- Tests: Vitest `fr42_retro93_…` in `tests/fr42_key_colours_storage.test.ts`, one per non-e2e matrix row plus three failing writes (review row 1), with `otherTabStores` and `expectHtmlMatchesMemory` (derived partners checked against `deriveBestOnLight`/`deriveSelectedTint` when nothing is stored). The other tab's stored best-on-light is kept as stored, not re-derived. e2e: the blocked-storage step of "uj4 fr42 change Slow-moving to Teal… retro93" changes Fast-moving to Orange after Teal, then opens Slow-moving on Teal and checks Esc leaves `--colour-slow` and the slow bins Teal.
- Checks: Vitest 1074 passed; tsc, ESLint and trace clean. Gate `npm run e2e -- key-colours user-journeys` in chromium, firefox, msedge and webkit: 56 passed (0 failed, flaky, skipped), run before the review patches, which changed only Vitest and a doc comment. The full e2e suite was not run; the backend was not touched, so pytest was not run.

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 4, 10 findings), edge-case hunter (0), verification gap (1 gap).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 1 | VG | No test makes three or more changes while writes fail; `unsaved = store(next) ? {} : { ...change }` (forgetting earlier unsaved changes) passes every test, and would lose the first change on the third write | medium | patch: a Vitest with three failing writes asserting memory and `<html>` keep all three. |
| 2 | blind | `expectHtmlMatchesMemory` without `saved` only checks that `best-on-light` and `selected-tint` are non-empty, so a wrong derived value on `<html>` passes | low | patch: compare them with `deriveBestOnLight(best)` and `deriveSelectedTint(selection)`. |
| 3 | blind | The first paragraph of `setKeyColour`'s doc comment still says only the entry and its partner change on `<html>` and that all eight are stored | low | patch: reword. |
| 4 | blind | `fr42_retro93_failing_writes_still_merge_another_tabs_colour` does not check that storage still holds the other tab's JSON, and writes `storage.items` instead of `otherTabStores` | low | patch: use the helper and assert storage unchanged. |
| 5 | blind | `sprint-status.yaml` set to `done` before the gate | false | It lands in the same commit, after the four-browser gate. |
| 6 | blind | The spec file is untracked, not in the diff | false | The diff was limited to code paths; the spec is committed with the code. |
| 7 | blind | This page's unsaved value beats a newer value another tab stored for the same entry | low, rejected | Writes fail per origin, so the other tab's writes fail too; the rule (this page's latest choice wins) matches last-writer-wins for a change this page made. |
| 8 | blind | "Done with no change" is not exercised | low, rejected | `finish` calls the same `previewKeyColour(entry, null)` as Esc, which the Vitest and the e2e test. |
| 9 | blind | The e2e checks `--colour-fast` with one `page.evaluate`, and not the fast bins or the stored `fast` | low, rejected | `setKeyColour` runs synchronously on Done, before the dialog hides; the fast path is the slow path the test already checks in full. |
| 10 | blind | The e2e title is long; a separate test would isolate retro93 | low, rejected | The spec allowed either; the step needs the earlier blocked-storage setup. |
| 11 | blind | An unsaved derived pair (best + best-on-light) and its clearing on recovery are untested | low, rejected | The overlay is a plain spread of the change, which already holds the pair; the same code path as the single-entry tests. |

## Verification

**Commands:**
- `npm run test:web && npm run typecheck && npm run lint && npm run trace`: all clean.
- `npm run e2e -- key-colours` in all four browsers. Only the orchestrating session runs this; the implementer starts no server on port 3000 or 8000.
