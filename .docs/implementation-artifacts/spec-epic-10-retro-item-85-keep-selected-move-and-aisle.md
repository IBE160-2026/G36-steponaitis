---
title: 'Keep the selected move and chosen aisle across scope and aisle switches (epic-10 retro item 85)'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '701c68c4ba0116cfa3d5050dd54669e467910659'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-10 retro R1, R2 and R14 (action item `epic-10-retro-item-85-keep-the-selected-move-and-chosen-aisl`, `.docs/implementation-artifacts/epic-10-retro-2026-11-23.md:110-111,126,183`). All three are still present (checked 2026-12-08; the page has since been split into `locations-page.tsx`, `aisle-mode.tsx` and `locations-wall.tsx`):
1. **R1:** on Whole warehouse with `?rec=R` (R's move in aisle C, stored aisle A), pressing **One aisle** opens aisle A. R is not one of A's moves, so the selection is lost, and going back to Whole warehouse drops `?rec=`.
2. **R2:** while the next aisle loads, the previous aisle's wall still shows (`keepPreviousData`). Clicking a move there (`selectMove`) writes the URL with `view.aisle`, the previous aisle, so the planner is taken back to it. The **Edit best-location marks** link also uses `view.aisle`. `openList` already uses the chosen aisle.
3. **R14:** Edit best-location marks carries `?part=`, which Best locations ignores, and the dead parameter is stored as that step's last view.

**Approach:**
1. One aisle from Whole warehouse opens the aisle of the selected move, when `?rec=`/`?move=` selects one of the warehouse's moves.
   - If the move touches the stored aisle (its from or to location), the stored aisle stays.
   - Otherwise the move's from-location aisle opens. Both aisles' walls list a move that crosses aisles; the from aisle is where it starts.
   - With no selected move, or with the warehouse not loaded yet, the stored aisle opens as today.
2. `selectMove` and Edit best-location marks use the chosen aisle (`aisle ?? view.aisle`), as `openList` does.
3. Edit best-location marks links to `best-locations?aisle=<chosen>` with no `part`.

## Boundaries & Constraints

**Always:** URLs are built with `planStepHref` (AD-20). Scope switches keep `rec`/`move`/`part` as they do today. No change while the chosen aisle's wall is already shown.

**Never:**
- No backend change.
- No change to the warehouse cards' own aisle click (`onSelectAisle`): picking a card is an explicit aisle choice.
- No change to the item-86 findings (the One aisle header while loading, `?loc=`, drawer refocus).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Round trip, other aisle | Whole warehouse `?rec=R`, R moves C→D, stored A; One aisle, then Whole warehouse | One aisle opens C with R selected; back on Whole warehouse `?rec=R` is kept |
| Move touches stored aisle | `?rec=R`, R moves C→A, stored A; One aisle | aisle A, R selected |
| No selected move | Whole warehouse, no `rec`/`move`, stored A | aisle A (as today) |
| Unknown id | `?rec=999` not in the warehouse's moves | stored aisle; nothing selected (as today) |
| Click while next aisle loads | on aisle A, tab B clicked; a move clicked on A's still-shown wall | URL keeps `aisle=B`; the planner is not sent back to A |
| Edit marks while loading | same state; the Edit best-location marks link | `best-locations?aisle=B` |
| Edit marks link | aisle A shown, a part panel open | `best-locations?aisle=A`, no `part` |

</frozen-after-approval>

## Code Map

- `frontend/modules/locations/locations-page.tsx`:
  - `WarehouseMode` (~211-270) computes `selectedMove` from `data.view.moves` (`isSelectedWallMove`). Its ScopeControl `onChange` calls `switchScope.toAisle(aisle)` (~244): pass the move's aisle there instead.
  - `switchScope.toAisle` (~189-199) already keeps `rec`/`move`/`part`.
- `frontend/modules/locations/aisle-choice.ts`: put a pure helper here (e.g. `aisleForMove(move, stored)`) holding the rule from Approach 1. It is easy to unit-test.
- `frontend/modules/locations/aisle-mode.tsx`:
  - `selectMove` (~152-166) writes `aisle: view.aisle`: use `aisle ?? view.aisle`, as `openList` (~118-126) does.
  - `aisle` is the chosen aisle (prop, ~59). `LocationsWall` is rendered at ~188.
- `frontend/modules/locations/locations-wall.tsx`: the Edit best-location marks `Link` (~148-153) uses `{ aisle: view.aisle, part }`. Give the wall the chosen aisle through a prop, and drop `part`.
- `frontend/lib/view-state/urls.ts`: `wallMoveQuery` and `isSelectedWallMove` (27-45). Reuse them, don't change them.
- Tests:
  - Vitest for the helper, and for the hrefs `selectMove` and the link write. See the existing locations tests (`grep -ln "aisle-mode\|locations-wall\|aisle-choice" frontend/tests`).
  - e2e in `frontend/e2e/locations-warehouse.spec.ts` (V3, which checks only the URL today, ~92-98): the round trip keeps the move selected in the opened aisle.
  - e2e in `frontend/e2e/locations-wall.spec.ts`: hold the next aisle's `/wall` GET with `page.route` and click a move on the shown wall.

## Tasks & Acceptance

**Execution:**
- [x] `aisle-choice.ts` + `locations-page.tsx`: One aisle opens the move's aisle.
- [x] `aisle-mode.tsx` + `locations-wall.tsx`: the chosen aisle in `selectMove` and in the link; no `part` in the link.
- [x] Tests:
  - a Vitest for each matrix row, named `fr42_retro85_…` (or the FR the existing locations tests use);
  - e2e for the round trip and the click while the next aisle loads.
- [x] Set the `sprint-status.yaml` item to `done`.

**Acceptance Criteria:**
- Given each matrix row, then a test pins it.
- Given the locations e2e specs, when they run in chromium, firefox, msedge and webkit, then they pass with 0 failed, flaky or skipped.

## Implementation Notes

- `aisleForMove(move, stored)` in `aisle-choice.ts` holds the rule; `WarehouseMode`'s One aisle passes `aisleForMove(selectedMove, aisle)` to `switchScope.toAisle`. The cards' `onSelectAisle` is unchanged.
- `selectMove` writes `selectMoveHref(planId, <chosen aisle>, panel.part, move)`, a pure helper in `aisle-choice.ts` beside `aisleForMove` and `moveTouchesAisle`. A move that touches neither end in the chosen aisle (a click on the previous aisle's still-shown wall or drawer) selects nothing: no URL write, no scroll, so the URL keeps `aisle=B` without a `rec` B's wall does not list.
- `LocationsWall` already had the chosen aisle as `selected`; Edit best-location marks now links `best-locations?aisle=<selected>`. Its `part` prop was used only by that link and is removed.
- Vitest: `frontend/tests/warehouse.test.tsx`, describe "fr42 retro 85 …", one or more `fr42_retro85_…` tests per matrix row (the round trip's URL half is e2e only).
- e2e: the round trip is a new segment of the first test in `locations-warehouse.spec.ts` (stored aisle set away from the move, derived from `view.aisles`, then `?rec=`, One aisle, Whole warehouse); the click while loading is a new test in `locations-wall.spec.ts` holding the next aisle's `/wall` GET with `page.route` and clicking a cell marked only by moves that miss the next aisle (URL stays `?aisle=<next>`). Not run by the implementer (no server on 3000/8000).

- Review patches (round 1): `selectMove` ignores a move that touches neither end in the chosen aisle (a click on the previous aisle's wall or drawer while the next loads; the URL keeps `aisle=B`); `moveTouchesAisle` and `selectMoveHref` live in `aisle-choice.ts`; one more `aisleForMove` Vitest; the click-while-loading e2e picks a cell marked only by moves missing the next aisle and expects no `rec`; the round-trip e2e takes its aisles from the warehouse data. A pinned dialog's Show recommendation #n is also ignored in that loading window when its move misses the chosen aisle.
- Checks: Vitest 1052 passed; tsc, ESLint and trace clean. `npm run e2e -- locations best-locations` in chromium, firefox, msedge and webkit: 112 passed before the patches and 112 passed after (0 failed, flaky, skipped). The full e2e suite was not rerun; the backend was not touched, so pytest was not run.

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 5, 10 findings), edge-case hunter (4), verification gap (0 gaps, 1 other).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 1 | blind + edge | A move clicked on the previous aisle's wall while the next loads, not touching the chosen aisle, writes `?aisle=B&rec=R`; once B loads nothing is selected and a dead `rec` stays in the URL and the stored last view | medium | patch: such a click does nothing (the URL keeps `aisle=B`); a move that touches B is selected. |
| 2 | blind | `aisle ?? view.aisle` in `selectMove` is unreachable (early return) | low | patch: pass `aisle`. |
| 3 | blind | `selectMoveHref` is a pure builder exported from the component module | low | patch: move to `aisle-choice.ts`. |
| 4 | blind | `aisleForMove(move, undefined)` untested | low | patch: one Vitest. |
| 5 | edge | The click-while-loading e2e clicks a cell another move may also mark, so a different rec can be chosen | low | patch: pick a cell marked only by moves that do not touch the next aisle; expect no `rec`. |
| 6 | blind | The round-trip e2e hardcodes aisle letters `ABCDEFGHI` | low | patch: derive from the test's aisle data. |
| 7 | blind + edge | `aisleForMove` returns a from-aisle without checking it against the layout's aisles | low, rejected | Moves are made between layout locations (manual moves and recommendations both check them); a move end outside the layout is corrupt data. |
| 8 | blind | No Vitest pins the callers (`WarehouseMode`, `selectMove` wiring) | low, rejected | Both callers are pinned by the new e2e tests in four browsers. |
| 9 | blind | Another untyped wall fixture in `warehouse.test.tsx` | low, rejected | Test-only; sharing fixtures is more than a direct correction. |
| 10 | blind | Stored last views from before still hold `best-locations?…&part=` | low, rejected | Best locations ignores `part`; only new views were in the intent. |
| 11 | blind | No tests for `?move=` in the round trip, a drawer click while loading, or the unloaded warehouse | low, rejected | `?move=` and the drawer take the same paths as `?rec=` and the wall click (`isSelectedWallMove`, `selectMove`); the unloaded warehouse has no selected move, which the no-move row pins. |
| 12 | VG + blind + edge | `sprint-status.yaml` set to `done` before the gate | false | It lands in the same commit, after the four-browser gate. |

## Verification

**Commands:**
- `npm run test:web && npm run typecheck && npm run lint && npm run trace` -- clean
- `npm run e2e -- locations best-locations` (all four browsers) -- run by the orchestrating session only; the implementer starts no server on ports 3000/8000.
