---
title: 'Accessible Level-mode marking (epic-10 retro item 87)'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '6138f75456225d89086b619d1cd7c0e8cc0e586b'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** This is epic-10 retro action 4 (`epic-10-retro-item-87-make-level-mode-marking-accessible-one-r`, `.docs/implementation-artifacts/epic-10-retro-2026-11-23.md:115,131-135,185`). Checked 2026-12-08:
1. **R6:** In Level mode, `LevelButtons` (`frontend/modules/best-locations/marking-wall.tsx:147-186`) puts one `<button>` per run × level row in the tab order before the grid. An aisle with 2 runs × 6 levels has 12 extra tab stops, and both runs repeat "Mark level 1 in aisle A".
2. **V1:** No test covers the marking wall's tab order. The e2e calls `.focus()` directly (`frontend/e2e/best-locations-wall.spec.ts:136,180`).
3. **V2:** No test shows the tooltip and the cell's description changing from "Mark…" to "Unmark…" after a mark.
4. **V4:** Already fixed. Since `7480b96` the marks list (and its Remove mark) is gone, and Reset is held back while the next aisle opens. `fr21_no_marking_while_the_chosen_aisle_loads` pins this. Nothing to build.
5. **V5:** The e2e works around the focused cell's tooltip covering the mode controls (`mouse.move(0, 0)` + `Escape`, `best-locations-wall.spec.ts:126-127`) instead of testing it. Story 10.7 accepted the overlap as a residual risk (`spec-10-7…md:216`).

**Approach:**
1. The level buttons become one `role="toolbar"` with `aria-orientation="vertical"`, named "Level marks in aisle A", and one roving tab stop.
   - The tab stop is the button focused last, or the first button when there is none (or when that button is no longer drawn).
   - ArrowDown/ArrowUp move to the next or previous button in drawing order, across runs, and stop at the ends. Home and End go to the first and last button.
2. Each button's accessible name is its preview followed by its run's section span: "Mark level 1 in aisle A, sections 01–10", or "…, section 07" when the run has one section. This applies to every aisle, including one with a single run. The visible preview line and the tooltip keep the plain preview.
3. Tests for V1, V2 and V5 replace the `.focus()` calls and the workaround in the e2e.
4. **V5 (decided by Justas, 2026-12-08): test only.** The behaviour 10.7 accepted stays. The e2e's `mouse.move(0, 0)` + `Escape` workaround becomes an asserted path: the focused cell's tooltip is inside the viewport, `Esc` hides it without moving focus, and then a click on "Level" selects Level mode.

## Boundaries & Constraints

**Always:** The level labels stay buttons with a hit area covering the whole row (UX-DR47, epics.md:2278). A click, `Enter` or `Space` on a level button still marks or unmarks the same level. The grid keeps its single tab stop (UX-DR42). New copy goes in `lib/copy`.

**Never:**
- No backend change.
- No change to the grid's keyboard model, the Locations wall, the list mode or Reset.
- No new mark semantics: a level mark still covers the whole aisle level (or all aisles), not one run.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Tab order | Level mode, Tab from the Level scope control | Reset, then exactly one level button, then one grid cell |
| Arrows | focus on run 1's last level button, ArrowDown | run 2's first level button; at the last button ArrowDown stays put |
| Home/End | focus on any level button | Home → first button, End → last button |
| Remembered stop | arrow to the 3rd button, Tab away, Shift+Tab back | the 3rd button has focus |
| Distinct names | aisle with 2 runs | every button's name is unique and ends with its run's sections |
| Mark→Unmark | Whole aisle, click a cell (V2) | the visible preview, the tooltip's first line and the cell's description all read "Unmark aisle A" |
| Saving | a command is pending | the buttons stay in the toolbar and roving still works; `Enter` sends nothing (`aria-disabled`, as today) |
| Tooltip vs controls (V5) | Whole aisle, a cell clicked, the pointer moved off the wall | the tooltip is inside the viewport; `Esc` hides it and the cell keeps focus; a click on "Level" then selects Level mode |

</frozen-after-approval>

## Code Map

- `frontend/modules/best-locations/marking-wall.tsx`:
  - `LevelButtons` (147-186): becomes the toolbar with roving `tabIndex` and arrow, Home and End handling. Keep the roving index local; follow the pattern in `components/common/wall/aisle-tabs.tsx:44-71`.
  - `levelRowBoxes` (129-144): add the run index (or its section span) to each box so the name can carry it.
  - `levelFocus` and `levelHover` (222-223, 264-276): preview behaviour unchanged. `changeMode`/`select` already reset them.
- `frontend/lib/copy/index.ts`: next to `markPreviewText` (751), add `levelMarksLabel(aisle)` ("Level marks in aisle A") and `levelMarkName(preview, firstSection, lastSection)`.
- `LayoutRun.sections` (`lib/api/schema.ts:1255`): `SectionSpan.section` strings, in run order. Use the first and last.
- `frontend/components/common/wall/aisle-wall.tsx:109`: the overlay is drawn before `WallGrid`, so the toolbar comes before the grid in tab order. Leave this as it is.
- Tests:
  - Vitest `frontend/tests/best-locations-wall.test.tsx`:
    - `uxdr47_level_buttons_only_in_level_mode_with_their_names` (434) expects the plain names; update it.
    - The `aisleLayout` fixture has one run; add a two-run layout for the names and the roving tests.
    - Use `@testing-library/react` (or the file's existing client render) for the key handling.
  - e2e `frontend/e2e/best-locations-wall.spec.ts`, test "uj1 step 4…" (95-191): replace `level1.focus()` and `targetCell.focus()` with Tab navigation using `pressTab`/`isSafari` from `e2e/support/test.ts`. Update the accessible-name assertions to the new names, add the V2 tooltip and description assertions, and add the V5 path.
- V4: covered already by `fr21_no_marking_while_the_chosen_aisle_loads` (462). Nothing to change.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/lib/copy/index.ts`: the two copy helpers.
- [x] `frontend/modules/best-locations/marking-wall.tsx`: the toolbar, the roving stop and the distinct names.
- [x] Tests:
  - Vitest, named `uxdr47_retro87_…` / `nfr10_retro87_…`, for the names, Arrows, Home/End and the remembered stop;
  - e2e `uj1 retro87 …` for the tab order, Mark→Unmark and V5.
- [x] `.docs/implementation-artifacts/sprint-status.yaml`: set item 87 to `done`.

**Acceptance Criteria:**
- Given each matrix row, then a test pins it.
- Given `best-locations-wall.spec.ts`, when it runs in chromium, firefox, msedge and webkit, then it passes with 0 failed, flaky or skipped, without calling `.focus()` on a level button or a cell.

## Implementation Notes

- The roving stop is kept as the focused button's key (`${run}-${level}`) in `LevelButtons` state; `levelMarkStop` falls back to the first button when that key is no longer drawn. `nextLevelMark` handles ↓/↑ (no wrap) and Home/End; modified keys are left to the browser.
- A run without sections (a walk-path wall, always one run) keeps the plain preview as its name (`levelButtonName`); every other run gets `levelMarkName`.
- Vitest runs in `node` with no DOM and no `@testing-library/react` in the repo, so the key handling and the remembered stop are pinned through the exported pure helpers (`nextLevelMark`, `levelMarkStop`) plus static markup; the real key handling, Tab order and remembered stop run in the e2e.
- The e2e test "uj1 step 4 …" is renamed "uj1 step 4 retro87 …"; it reaches the level buttons and cells by `pressTab`/arrows only. `.focus()` is called only on the Level scope and Single location radios (Safari does not focus a clicked button).

- Review fixes: `user-journeys.spec.ts` (uj1 fr1, uj3 fr41) accepts the section suffix on the wall's level buttons; the e2e passes Firefox's extra scroll-region stop (`tabPastWallRegion`, Firefox only) in both Tab paths into the wall, checks the sample shape (3+ buttons, a level 1 in the top run), and its header comment is accurate; Vitest adds `uxdr47_retro87_walk_path_level_buttons_keep_the_plain_preview`.
- Checks: Vitest 1066 passed; tsc, ESLint and trace clean. Gate `npm run e2e -- best-locations user-journeys` in chromium, firefox, msedge and webkit: first run (best-locations only) 35 passed, 1 failed (Firefox scroll-region stop, row 15); after the patches 84 passed (0 failed, flaky, skipped). The full e2e suite was not run; the backend was not touched, so pytest was not run.

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 6, 12 findings), edge-case hunter (1), verification gap (1 gap, 1 other).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 1 | VG other | `user-journeys.spec.ts` (uj1 fr1 at 321/325, uj3 fr41 `markLevel`/`expectMarkedLevels`/1605/1614/1626) drives the wall's level buttons and expects the old names, so the e2e gate would fail. `best-locations.spec.ts` and `sm2-flow.spec.ts` drive list mode and are unaffected | high | patch: accept the section suffix in those assertions. |
| 2 | VG + edge | A walk-path run (`sections: []`, `layout.py:132`) keeps the plain preview as its name, but only the helper is tested, never through a rendered wall | low | patch: a `renderWall` case with a walk-path aisle asserting the exact plain name. The behaviour itself is right (there is no section to name). |
| 3 | blind | The e2e does not check its sample shape: `level1Index` may be -1 (`nth(-1)` picks the last button), `nth(2)` needs three buttons | low | patch: assert `level1Index >= 0` and at least three buttons. |
| 4 | blind | The e2e header says the wall is never focused by script; the radios are | low | patch: reword. |
| 5 | blind | The Vitest comment "the visible preview keeps the plain preview" is not checked there | low | patch: drop the comment (the e2e checks the visible preview). |
| 6 | blind | `sprint-status.yaml` set to `done` before the gate | false | It lands in the same commit, after the four-browser gate. |
| 7 | blind | The spec file is not in the diff; no session log | false | The diff was limited to code paths; the spec is added in the tree and the log is written at the end. |
| 8 | blind | Saving row: roving and "Enter sends nothing" are only checked in static markup | low, rejected | `onKeyDown` does not read `disabledReason`; the `onClick` guard is unchanged and pinned by `fr10_saving_disables_remove_and_level_buttons`. A DOM test needs test infrastructure the repo does not have. |
| 9 | blind | `Space` on a level button is untested | low, rejected | Native `<button>` activation, unchanged by this diff (the handler is `onClick`). |
| 10 | blind | "…in all aisles, sections 01–10" may read as a narrower mark; the en dash may be read as "dash" | rejected | The name format is the approved intent (Approach 2); changing it edits the spec. |
| 11 | blind | The toolbar regex depends on attribute order; `levelMarksLabel("B")` is a tautology | low, rejected | React prints props in source order, so the order is fixed; the tautology does no harm. |
| 12 | blind | The modifier-key guard is untested | low, rejected | Needs a new e2e step for a defensive guard; Shift/Alt arrows are not part of the toolbar pattern. |
| 13 | blind | The remembered stop resets after Level → Single → Level | low, rejected | The state lives in the unmounted toolbar; the spec row covers Tab away and back only. Lifting state is more than a direct fix for a rare path. |
| 14 | blind | The e2e's `levelName` repeats `levelMarkName`'s format | low, rejected | e2e specs do not import app code; the format is asserted as literal strings in Vitest. |
| 15 | gate (firefox) | First four-browser run: 35 passed, 1 failed. In Firefox, Tab from Reset lands on the wall's scroll region (`[data-wall-scroll]`, "Aisle A wall, scrollable") before the toolbar when the wall overflows. A debug run confirmed the order Reset → region → level button → cell; Chromium skips the region | medium (test), pre-existing (app) | patch: the e2e accepts that one extra stop in Firefox only. defer: whether the region should stay a Firefox tab stop (shared `AisleWall`, also on the Locations wall; the epic-10 retro said it adds none). |

## Verification

**Commands:**
- `npm run test:web && npm run typecheck && npm run lint && npm run trace`: all clean.
- `npm run e2e -- best-locations` in all four browsers. Only the orchestrating session runs this; the implementer starts no server on port 3000 or 8000.
