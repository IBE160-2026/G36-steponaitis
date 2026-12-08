---
title: 'Launcher and delete hand-offs (epic-6 retro item 51)'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '82d51b8d6f60d23b73139451d5cd933ad6055567'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-6 retro R3, R4 and R5 (action item `epic-6-retro-item-51-launcher-and-delete-hand-offs-keep-the-c`, `.docs/implementation-artifacts/epic-6-retro-2026-11-22.md:84-86`) are all still present (checked 2026-12-08):
1. **R3:** a launcher step entry for the step on screen goes to the bare step URL. From `/plans/A/locations?aisle=3&part=P`, Ctrl+K → "LOC" → Enter drops the aisle and the open part, and `RememberPlanView` then stores the empty query as the plan's last view.
2. **R4:** the launcher's Switch plan list and the plan plate menu's recent plans come from the plans list as it was last fetched. A plan deleted elsewhere is still listed, and picking it ends on `/plans` with "This plan was deleted.".
3. **R5:** deleting a plan never clears its localStorage keys (`swp:plan:<id>:view`, `:wall`, `:wall-markers`, `swp:best-locations-mode:<id>`), so they pile up.

**Approach:**
1. The launcher's entry for the step on screen keeps the current URL. Activated (Enter or click), it closes the drawer and the page stays as it is, with no navigation. Its link `href` is the current path and query. It counts as "on screen" only when the path is that step's own view, so Categories from `/categories/check` still opens `/categories`.
2. Opening the launcher or the plate menu refetches the plans list. **Decision (Justas, 2026-12-08):** when the fresh list arrives while the plate menu is open, a recent plan that is gone leaves the open menu. Nothing is added or reordered. The launcher's Switch plan list already follows the live data.
3. One helper forgets a plan's keys. It runs after a delete from the saved-plans list (including the delete's own "already gone" 404) and on every `plan_not_found` the shared hook sees for a known plan id, whether or not that plan is on screen.

## Boundaries & Constraints

**Always:** Storage access stays inside try/catch (`lib/view-state/storage.ts`): blocked storage never breaks delete or the error hook. The plate keeps a menu that is whole when it first opens (the `shown` snapshot). Copy is unchanged.

**Never:** No backend change. No change to item 50's on-screen rule for toast and navigation. No change to other launcher entries, to band hrefs or to `planStepHref`. The Key colours (`swp:colours`) are not plan keys and stay.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Current step, Enter | on `/plans/A/locations?aisle=3&part=P`, launcher "LOC" → Enter | drawer closes, URL unchanged, stored view keeps `aisle=3&part=P` |
| Current step, link | same page, floor shown | Locations link `href` is `/plans/A/locations?aisle=3&part=P` |
| Other step | same page, "REC" → Enter | `/plans/A/recommendations` as today |
| Sub-view | on `/plans/A/categories/check`, Categories | `/plans/A/categories` as today |
| Launcher opens | plan B deleted elsewhere since the last fetch | plans list refetched; B leaves Switch plan once the answer arrives |
| Plate menu opens | same | plans list refetched; a gone plan leaves the open menu, nothing added or reordered |
| Delete | delete plan A from the list | A's four keys removed; other plans' keys and `swp:colours` kept |
| Delete, already gone | delete A gets `plan_not_found` | A's keys removed |
| 404 on screen | GET or command for A gets `plan_not_found` on `/plans/A/…` | A's keys removed; toast and `/plans` as today |
| 404 off screen | late `plan_not_found` for A while B is shown | A's keys removed; no toast, no navigation (item 50) |
| Storage blocked | `localStorage` throws | delete and the hook work as before |

</frozen-after-approval>

## Code Map

- `frontend/modules/launcher/launcher.tsx`:
  - `hrefOf` (~588-599) and `activate` (~709-730): Enter.
  - `StepMarking` (~243-292): the link `href`; its `onClick` already calls `onActivate`.
  - `PlanLauncher` (~601) has `currentStep` and `usePlans()` (~614).
  - `openDrawer` (~667-672) is the one open path for the Dialog trigger and Ctrl+K: refetch there.
  - `Launcher` (~871-881) parses the path. The step's own view is `parsePlanPath(...).view === viewSegment(step)` (`lib/view-state/steps.ts:30`). Use `useSearchParams` for the query, as `remember-plan-view.tsx` does.
- `frontend/components/common/app-shell/plan-plate.tsx:95-108`: `PlanPlate` is presentational. Add an optional `onMenuOpen` prop, called in `onOpenChange(true)`. The `shown` snapshot logic is here.
- `frontend/components/common/app-shell/toolbar.tsx:22-50`: `PlanToolbarParts` holds `usePlans()`. It passes `onMenuOpen={() => void plans.refetch()}`.
- `frontend/lib/view-state/storage.ts`: add `forgetPlanStorage(planId)`. It removes `planViewKey`, `planWallStorageKey`, `planWallMarkersKey` and `bestLocationsModeKey` of that id, each in try/catch. Use the key functions; no prefix scan.
- `frontend/modules/plans/saved-plans-page.tsx` `confirmDelete` (~277-320): after the `try` around `deletePlan`, so after a success and after `deleteFailure(...).kind === "gone"`. Not on `session` or `toast`.
- `frontend/lib/api/query-errors.ts` `handleQueryError`: on `plan_not_found` with `planId !== undefined`, call `forgetPlanStorage(planId)` before the on-screen check. It is a direct import (`lib` → `lib`), not a new effect.
- Tests:
  - `frontend/tests/launcher.test.tsx`: grep it for tests that pin Enter on the current step, and update them.
  - `frontend/tests/plan-views.test.tsx` and `frontend/tests/commands.test.tsx` hold the item-50 hook tests to extend.
  - The saved-plans delete tests: `grep -rln confirmDelete\|Delete plan frontend/tests`.
  - `frontend/e2e/launcher.spec.ts`.
- Docs (`.docs/planning-artifacts/`):
  - `architecture/…/ARCHITECTURE-SPINE.md:347`, AD-20's localStorage bullet: per-plan keys are removed on delete and on `plan_not_found`.
  - `ux-designs/…/EXPERIENCE.md:104`, the Launcher row: the current step keeps its view; the plans list is refreshed on open.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/lib/view-state/storage.ts`, `modules/plans/saved-plans-page.tsx` and `lib/api/query-errors.ts`: the forget helper and its two callers.
- [x] `frontend/modules/launcher/launcher.tsx`: current step, and refetch on open.
- [x] `frontend/components/common/app-shell/plan-plate.tsx` and `toolbar.tsx`: refetch on menu open, plus dropping gone plans from the open menu.
- [x] Tests:
  - a Vitest per matrix row, named `fr8_retro51_…` / `fr12_retro51_…` / `fr9_retro51_…` by the FR each row concerns;
  - extend `e2e/launcher.spec.ts` with the current-step Enter keeping `?aisle=…`.
- [x] Docs: AD-20 and `EXPERIENCE.md`; set the `sprint-status.yaml` item to `done`.

**Acceptance Criteria:**
- Given each matrix row, then a test pins it.
- Given the launcher e2e, when it runs in chromium, firefox, msedge and webkit, then it passes with 0 failed, flaky or skipped.

## Implementation Notes

- `Launcher` now wraps `PlanLauncher` in its own `<Suspense fallback={null}>`, because `PlanLauncher` reads `useSearchParams`. Plan routes are dynamic (`ƒ`), so it never suspends there; `next build` passes.
- Pure helpers were added so Vitest can pin them: `isStepView(view)` and `entryTarget(item, planId, currentStep, currentHref)` in `launcher.tsx` (`null` means the step on screen, so the drawer only closes), `openMenuItems(shown, menu)` in `plan-plate.tsx` (the open menu drops recent plans that are gone; nothing is added or reordered), and `deletePlanAndForget(planId)` in `saved-plans-page.tsx` (`confirmDelete` now calls it; behaviour is unchanged apart from the forgetting).
- The drawer tests render `PlanLauncher` through `Launcher`'s returned element, with `next/navigation` mocked, and call `Dialog.Root.onOpenChange` and `Dialog.Content.onCloseAutoFocus` directly.

- Review patches (round 1): `openMenuItems(shown, plans?)` decides "gone" against the whole saved-plans list (`PlanPlate` gets `plans`), not the five shown; the plate e2e waits for the menu-open refetch, is retitled "never gains items or moves under the pointer" and pins a gone plan leaving the open menu; `delete-plan.spec.ts` checks that a UI delete clears `swp:plan:<id>:view` and keeps another plan's; AD-20 reworded; the plate sentence moved to the EXPERIENCE Plan plate row.
- Checks: Vitest 1023 passed; tsc, ESLint and trace clean. `npm run e2e -- launcher delete-plan saved-plans plan-overview reuse-import` in chromium, firefox, msedge and webkit: 152 passed (0 failed, flaky, skipped). The run before the patches failed in msedge on finding 1. A run after the patches failed once in chromium on `uj1 ux_dr5 the flow bar keeps its place while the plan plate loads`: Move list's box moved 14px left and narrowed 1.7px, a text-width change (web font loading under parallel load), not a layout change from this diff. It passed 15/15 alone and in the full rerun. Logged as an open point. The full e2e suite was not rerun; the backend was not touched, so pytest was not run.

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 9, 12 findings), edge-case hunter (3), verification gap (4 gaps, 1 other). The four-browser gate before the review: 147 passed, 1 failed (msedge, `plan-overview.spec.ts:626`, the menu went from 7 items to 6), which confirms finding 1.

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 1 | VG + edge (3) | `openMenuItems` decides "gone" against the capped top-5 `menu`: a plan pushed out of the slice by a new one leaves the open menu and "All saved plans" moves up under the pointer | high | patch: decide against the full saved-plans list; Vitest with 6+ plans. Confirmed by the msedge failure. |
| 2 | VG | The e2e `reopened` waiter can resolve on the first held list, so the "nothing added" asserts may run before the menu-open refetch lands | medium | patch: register it after the plate is visible. |
| 3 | VG + blind | No rendered check that a gone plan leaves the open plate menu; the e2e that used `[]` now injects an arrived plan, and its title says "never changes" | low | patch: retitle; add an e2e phase where the arrived plan is gone from a later list and leaves the open menu. |
| 4 | VG + blind | Nothing checks that the list UI delete clears the keys (only the helpers are tested) | low | patch: `delete-plan.spec.ts` asserts `swp:plan:<id>:view` is null after a UI delete. |
| 5 | blind | AD-20 bullet opens "keeps only the last values per plan (`:view`), used to fill a bare URL", then lists four keys; the plate rule sits in the EXPERIENCE Launcher row, not the Plan plate row | low | patch: reword AD-20; move the plate sentence. |
| 6 | blind | Removing a gone plan shifts the open menu's rows under the pointer; focus on the removed item may leave the Radix menu | low, rejected | Shifting on a real deletion is Justas's decision (2026-12-08, frozen). Focus on that exact item while the open refetch answers (tens of ms) is unlikely; a guard would add complexity. |
| 7 | blind | Launcher: Ctrl+K, type, Enter before the refetch answers still opens a deleted plan; a removed result above the highlight shifts it | low, rejected | The refetch answers in tens of ms, before a typed query; the late case ends on the existing "This plan was deleted." path. |
| 8 | blind | The Verification e2e command names `plan-plate` (no such spec) and omits `plan-overview` | rejected | Fix is a spec edit; the gate runs `launcher delete-plan saved-plans plan-overview reuse-import`. |
| 9 | blind + VG | `sprint-status.yaml` set to `done` before the gate | false | It lands in the same commit, after the four-browser gate. |
| 10 | blind | The e2e uses `aisle=B&mode=list`, not `part=` via the part panel | low, rejected | The fix does not navigate, so it keeps any query; `fr9_retro51_step_on_screen_link_keeps_the_query` pins `part=` in the href. |
| 11 | blind | The flow bar's current-step pill still links to the bare step URL | low | defer: pre-existing, a sibling surface; R3 and the intent name the launcher. |
| 12 | blind | A tab still open on a deleted plan can write its keys back; a persistence effect could write between forget and navigation | low, rejected | That tab gets its own `plan_not_found` and forgets again; navigating to `/plans` writes no plan key. |
| 13 | blind | Memory-storage, blocked-storage and tree-walker test helpers are duplicated in three files | low, rejected | Test-only; moving them to a shared module is more than a direct correction. |
| 14 | blind | New tests depend on component internals (`Launcher` returns `Suspense`, `Toolbar({})`) | low, rejected | The repo's existing component tests use the same element-tree style. |
| 15 | blind | `deletePlanAndForget` lives in the page module; `DeleteFailure` is declared after use | low, rejected | One delete path today; declaration order is cosmetic. |

## Verification

**Commands:**
- `npm run test:web && npm run typecheck && npm run lint && npm run trace` -- clean
- `npm run e2e -- launcher delete-plan saved-plans plan-plate` (all four browsers) -- run by the orchestrating session only; the implementer starts no server on ports 3000/8000.
