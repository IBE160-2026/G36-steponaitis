---
title: 'The wall scroll region is no tab stop in Firefox'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '7765bb0cc4399600cf3ba3b868131142f30fb214'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** When the wall is taller than its box, Firefox makes the wall's scroll region (`AisleWall`, `[data-wall-scroll]`, "Aisle A wall, scrollable") its own tab stop, before the wall's controls. Chromium skips it. Item 87 found this, and its e2e passes over the stop in Firefox only. Story 10.2 meant the region to add no tab stop. Justas decided on 2026-12-08 to remove it (deferred from `spec-epic-10-retro-item-87-level-mode-marking-accessible.md`).

**Approach:**
- Give the region `tabIndex={-1}` (`frontend/components/common/wall/aisle-wall.tsx`). It leaves the Tab order in every browser, and the grid stays the wall's one tab stop (UX-DR42). Its arrow keys still scroll the focused cell into view.
- Firefox loses keyboard scrolling of the box itself, which Chromium never offered here.
- Update `frontend/tests/wall.test.tsx` (the region has `tabindex="-1"`).
- In `frontend/e2e/best-locations-wall.spec.ts`, drop `tabPastWallRegion` and its Firefox exception, so every browser must go straight from Reset to the toolbar or the cell.
- Run the wall e2e specs (Best locations and Locations) in all four browsers.

</frozen-after-approval>

## Implementation Notes

- `frontend/components/common/wall/aisle-wall.tsx`: the region has `tabIndex={-1}`, with a comment saying why.
- `frontend/tests/wall.test.tsx`: the region renders with `tabindex="-1"` (was: no tabindex).
- `frontend/e2e/best-locations-wall.spec.ts`: `tabPastWallRegion` and its Firefox exception are gone. Both Tab paths into the wall (Reset → toolbar, Reset → cell) hold in every browser, and the test first checks that the wall overflows its box. Verified that Firefox fails this test without the fix ("Expected: focused, Received: inactive").
- Side effect, accepted: a click on wall space that is not a cell now focuses the region instead of `<body>`. The tooltip and the pinned dialog close on focus leaving them, as before.
- `deferred-work.md`: the item-87 entry is marked resolved.
- Checks: Vitest 1074 passed; ESLint and tsc clean.
  - e2e `aisle-names best-locations drag locations-warehouse locations-wall recommendations-outdated user-journeys part-panel-search recommendations-page` in four browsers (before the review patches): 231 passed, 1 failed.
  - The failure was msedge `aisle-names` "uj1 fr45 the locations step names each aisle with its categories". It read aisle D's categories while `user-journeys` "uj1 fr46" had briefly given aisle D the category "Aisle <run>" (global categories, a race between parallel tests). It predates this change and is unrelated to it.
  - After the patches, `best-locations-wall` in four browsers: 28 passed.

## Review Triage Log

Blind hunter only (floor 3, 9 findings).

| # | Finding | Verdict | Route |
|---|---------|---------|-------|
| 1 | A click on non-cell wall space now focuses the region | low, rejected | Mouse focus shows no `:focus-visible` ring; tooltip and dialog close on focus-out as before. Noted above. |
| 2 | The e2e does not check that the wall overflows, so it could pass without testing the fix | medium | patch: overflow precondition; verified the test fails in Firefox without the fix. |
| 3 | No Locations-wall regression test | low, rejected | The region is the shared `AisleWall`; one overflowing page pins it. |
| 4 | Overflowing non-cell content cannot be scrolled to by keyboard | low, rejected | As in Chromium before; rails and labels repeat what the cells' names say. |
| 5 | The spec is unfinished | false | Finished after review. |
| 6 | The deferred entry is not resolved | low | patch. |
| 7 | Item 87's row 15 and spec 10.3 still describe the old state | low, rejected | Done specs are records; the resolved line points here. |
| 8 | The second Vitest assertion adds nothing | low | patch: one exact assertion on the region's tag. |
| 9 | The e2e comment reads as two broken sentences | low | patch: one sentence. |
