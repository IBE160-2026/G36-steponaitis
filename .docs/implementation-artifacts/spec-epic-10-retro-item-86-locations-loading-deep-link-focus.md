---
title: 'Locations loading, deep-link and focus gaps (epic-10 retro item 86)'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '29ae200d407027316d1ed6be5c10fbc65e360517'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-10 retro R3, R4 and R5 (action item `epic-10-retro-item-86-fix-locations-loading-deep-link-and-focu`, `.docs/implementation-artifacts/epic-10-retro-2026-11-23.md:112-114,184`). All three are still present (checked 2026-12-08):
1. **R3:** One aisle has no header while its wall loads or fails. `AisleMode` (`frontend/modules/locations/aisle-mode.tsx`) returns only `PlanOpening` / `PlanLoadError` until the wall is here.
   - A scope switch's focus falls to `<body>`.
   - A failed `/wall` leaves no control back to Whole warehouse and no search.
   - Whole warehouse already keeps its header mounted (`locations-page.tsx`, `WarehouseMode`).
2. **R4:** `?loc=` stays in the URL after its dialog is pinned, so it is also stored as the step's last view (Story 6.2). After a reload or a reopened plan the dialog pins again and takes focus, and the stored `loc` forces One aisle (`chooseScope`).
3. **R5:** the moves drawer's focus repair (`frontend/modules/locations/moves-drawer.tsx:155-163`) clears its request during render when the version jumps by more than one. One example is a refetch after a command from another tab. Focus then stays on `<body>`.

**Approach:**
1. One aisle always renders its header (the "Locations" title, the One aisle | Whole warehouse control and the search field), as Whole warehouse does.
   - The header stays mounted from loading to loaded, so focus and typed search text survive the wall's arrival.
   - The part panel works from the search while the wall loads.
2. Once the wall has pinned the `?loc=` dialog, the page replaces the URL with the same URL without `loc`, keeping `aisle` (the pinned location's aisle), `part`, `rec` and `move`. A later link to the same location adds `loc` again and pins again.
3. The drawer's focus repair runs on the first render whose version is newer than the version the command was sent on, however much newer, and then clears its request.

## Boundaries & Constraints

**Always:** URLs are built with `planStepHref` and written with `history.replaceState`, as the page does today (AD-20). The aisle tabs and the wall still appear only with the wall's data.

**Never:**
- No backend change.
- No change to the table's `?mode=list&loc=` row link, to Best locations, or to item 85's aisle rules.
- No new copy.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Wall loading | One aisle, `/wall` not answered yet | Header shown (title, scope control, search) and `PlanOpening` under it |
| Wall failed | `/wall` fails | Header shown and `PlanLoadError`; Whole warehouse and search work |
| Switch to One aisle | from Whole warehouse, focus on the control | Focus on One aisle's scope control while loading, and still there when the wall arrives |
| Search while loading | a part opened from the search before the wall arrives | Its panel opens; the text typed is not lost when the wall arrives |
| `?loc=` pin | open `/locations?loc=A-01-02-03` | Dialog pinned; the URL becomes `?aisle=A` (other keys kept); the stored last view has no `loc` |
| Reload after pin | reload, or reopen the plan | No dialog pins; One aisle opens on the URL's aisle (row corrected by Justas, 2026-12-08: the approach keeps `aisle`, so the stored scope does not apply) |
| Same link again | the chip or link to `A-01-02-03` clicked after the dialog closed | `loc` added again; the dialog pins again |
| Version +1 | drawer command confirmed; refetch at version+1; focus fell to the page | Focus to the drawer heading (as today) |
| Version +2 or more | same, refetch lands at version+2 | Focus to the drawer heading |
| Later change | after the repair, another version arrives | Focus not moved |

</frozen-after-approval>

## Code Map

- `frontend/modules/locations/aisle-mode.tsx`:
  - The early return `if (!data || aisle === undefined)` (~128-140) renders the bare loading or error state.
  - The loaded branch wraps `WithPartPanel` → `WallDragProvider` → `LocationsWall`, which draws its own header.
  - Restructure so `WithPartPanel` and the header sit in one place for both states (`detail` may be undefined, as in `WarehouseMode`), with the wall content below.
  - The `?loc=` logic (~77-97): `handledLoc`, `pinCode`, `onPinHandled`, and the click listener built on `relinksPinnedLocation`.
  - In `onPinHandled`, also replace the URL without `loc`. Once `loc` leaves the URL, the relink listener and `handledLoc` may simplify; keep a link that re-adds the same `loc` working.
- `frontend/modules/locations/locations-wall.tsx`:
  - `LocationsHeader` (33-44) and `LocationsWall`'s header block (~92-102).
  - Let `AisleMode` own the header, for example through a prop that leaves it out, or by moving it up. `LocationsWall` has no other caller.
  - Keep the `ScopeControl` `focusOnMount`/`onFocused` contract (`switchScope.focusControl`).
- `frontend/modules/locations/locations-page.tsx`:
  - `WarehouseMode` (~205-270) is the pattern to copy.
  - `chooseScope` (`aisle-choice.ts:64`) lets `loc` force One aisle; that's unchanged, since `loc` no longer outlives the pin.
- `frontend/lib/view-state/urls.ts`: `relinksPinnedLocation` (~221-236) and `VIEW_QUERY_KEYS` (80). Do not change the keys; dropping `loc` from the URL keeps it out of the stored view.
- `frontend/modules/locations/moves-drawer.tsx:155-170`: `refocusAfter`. Remove the render-time clear (`version > refocusAfter + 1`) and clear in the effect once it has run for a newer version.
- Tests:
  - Vitest: `frontend/tests/wall-moves.test.tsx` holds `MovesDrawer`. Grep the locations tests for `pinCode`, `relinksPinnedLocation` and `PlanOpening`.
  - e2e: `frontend/e2e/locations-wall.spec.ts` has the `?loc=` and drawer tests. Hold `/wall` with `page.route` for the loading and failed rows. Update any test that expects `loc=` to stay in the URL.

## Tasks & Acceptance

**Execution:**
- [x] `aisle-mode.tsx` + `locations-wall.tsx`: the header in every One aisle state.
- [x] `aisle-mode.tsx`: drop `loc` after the pin.
- [x] `moves-drawer.tsx`: the version-jump repair.
- [x] Tests:
  - a Vitest or e2e for each matrix row, named `fr42_retro86_…` / `uj… retro86 …`;
  - e2e in all four browsers for the loading header, the failed wall and the `?loc=` drop.
- [x] Set the `sprint-status.yaml` item to `done`.

**Acceptance Criteria:**
- Given each matrix row, then a test pins it.
- Given the locations e2e specs, when they run in chromium, firefox, msedge and webkit, then they pass with 0 failed, flaky or skipped.

## Implementation Notes

- Header: `LocationsWall` no longer draws the page header; `AisleHeader` (in `locations-wall.tsx`, beside `LocationsHeader`) is drawn by `AisleMode` inside `WithPartPanel` in every state, at a fixed tree position, so the scope control and the search field stay mounted from loading to loaded. While no wall is here, Whole warehouse keeps the URL's `rec`/`move` (Whole warehouse ignores an id it does not list); with the wall it keeps only the selected move, as before.
- `?loc=`: `onPinHandled` also replaces the URL with `pinHandledHref` (`aisle-choice.ts`: the chosen aisle, `part`, `rec`, `move`; no `loc`). It runs whenever the wall handled the pin, also when the location is not in the aisle. With `loc` gone the document click listener and `relinksPinnedLocation` (and its unit test) were removed: a later link to the same location changes the URL again, so it pins again.
- Review fixes: a bare `?loc=` opens the aisle that holds the location (`urlAisle` in `aisle-choice.ts`, from the layout; `?aisle=` still wins, otherwise `chooseAisle`'s order). While the wall loads or has failed, the part panel gets the part's own query (`usePlanPart`), and `data.detail` once the wall is here. `pinHandledHref` takes a defined aisle.
- Drawer: the request is an object in state (`{sentOn}`); the effect runs the repair once `refocusDue(request, done, version)` holds (version newer than `sentOn`, however much) and records the request in a ref, so no `setState` runs during render or in the effect (`react-hooks/set-state-in-effect`).
- Tests: Vitest `frontend/tests/locations-retro86.test.tsx` (header while loading and failed via a static render of `AisleMode`, the pinned URL and stored view, the scope after the pin, the three version rows); e2e `uj1 retro86 …` in `frontend/e2e/locations-wall.spec.ts` (loading header with focus and typed text, failed wall, `?loc=` drop with reload and reopen, version +1 and +2) and `uj6 retro86 …` in `part-panel-search.spec.ts` (same link again). Existing e2e assertions that expected `loc=` in the URL after the pin now expect it dropped.

- Gate fix outside this item: `part-panel-search.spec.ts` "uj7 search waits for typing to pause…" failed in all four browsers in the first gate run. Since epic-6 retro item 50 (`dd682b7`) the search query passes its abort signal, so the outdated "oil" request is cancelled and never answered; the test waited for its response. It now waits for the request to end either way (answered or failed). The app behaviour is the intended one; item 50's gate did not run this spec.
- Checks: Vitest 1059 passed; tsc, ESLint and trace clean. `npm run e2e -- locations part-panel-search user-journeys` in chromium, firefox, msedge and webkit: before the patches 188 passed and 4 failed (the search test above); after them 192 passed (0 failed, flaky, skipped). The full e2e suite was not rerun; the backend was not touched, so pytest was not run.

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 9, 10 findings), edge-case hunter (8), verification gap (2 gaps, 1 other).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 1 | blind + edge | A bare `?loc=` opens the stored or first aisle (`chooseAisle` reads only `?aisle=`); when it does not hold the location nothing pins and `loc` is dropped silently. The e2e passes only because A is the first aisle | medium | patch: with no `?aisle=`, choose the aisle holding `loc`; test with a location outside the first aisle. |
| 2 | edge | While the wall loads or has failed, a part opened from the search shows "Loading part…" (forever on a failed wall) | medium | patch: without the wall, the panel uses the part's own query; e2e asserts the detail. |
| 3 | blind | Matrix row "Reload after pin → the stored scope is used" contradicts Approach 2 (`aisle` kept, so `?aisle=` decides the scope) | intent | Asked Justas: row corrected to "One aisle opens on the URL's aisle" (no code change); the test for it aligned. |
| 4 | VG + blind | "Later change" is pinned only through `refocusDue`; deleting `refocused.current = refocus` passes every test | medium | patch: e2e blurs, posts one more change, asserts the heading is not focused. |
| 5 | blind | The +2 e2e never confirms the drawer showed the second change | low | patch: assert the kept row before the focus check. |
| 6 | VG + blind | `changeScope` keeps `rec`/`move` without a wall, untested | low | patch: the failed-wall e2e starts with `rec` and checks the URL. |
| 7 | VG + blind | `wallContent` JSX indented two spaces too deep; `pinHandledHref` takes `aisle: string \| undefined` | low | patch: reindent; narrow to `string`. |
| 8 | blind | `AisleHeader` and `WarehouseMode`'s header are near copies | low, rejected | Two call sites of an 8-line composition; merging is a refactor beyond the fix. |
| 9 | blind | `holdWall` is another local hold/release helper | low, rejected | Test-only; a shared helper is more than a direct correction. |
| 10 | blind | With `keepPreviousData`, `data` may be the previous aisle's wall, so `changeScope` drops a `rec` the new aisle might list | low, rejected | Same as before this change (the loaded branch did this); needs a scope switch during an aisle switch. |
| 11 | edge | A same-location link (Next push) then `replaceState` leaves a duplicate `?aisle=A` history entry | low, rejected | A link to the same URL already pushed a duplicate entry before; Back still leaves the step. |
| 12 | edge | A refetch from another tab at `sentOn+1` before the command's own version consumes the repair while the button still has focus | low, rejected | The old code consumed it the same way; needs another tab's change inside one command's round trip. |
| 13 | edge | On a failed wall `?loc=` stays in the URL | low, rejected | Nothing was pinned; the next load pins it, which is the link's purpose. |
| 14 | edge | Removing `relinksPinnedLocation` loses re-pinning a same-URL link while `loc` is unhandled | false | `loc` is unhandled only until the wall pins it; a click before that finds `loc` already in the URL and the pin still pending. |
| 15 | blind | `sprint-status.yaml` set to `done` before the gate | false | It lands in the same commit, after the four-browser gate. |

## Verification

**Commands:**
- `npm run test:web && npm run typecheck && npm run lint && npm run trace` -- clean
- `npm run e2e -- locations part-panel-search user-journeys` (all four browsers) -- run by the orchestrating session only; the implementer starts no server on ports 3000/8000.
