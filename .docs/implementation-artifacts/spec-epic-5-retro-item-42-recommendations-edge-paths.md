---
title: 'Recommendations page edge paths (epic-5 retro item 42)'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
baseline_commit: 'c87f28f6e603317cd486a990447315b2142a7c77'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-5 retro R7 and R9 (action item `epic-5-retro-item-42-fix-recommendations-page-edge-paths-newl`) found six defects. All are still present (checked 2026-12-07):
1. **R7:** the Apply all toast's "N skipped" counts rows that were already outdated or kept before the press. The confirm said "Apply 7…" and the toast then reports skips the planner never asked for.
2. **L1:** a confirmed Apply all that applies nothing (every row outdated by the time the server checks) shows no toast.
3. **L2:** a run dropped with a server message shows the toast and also the inline "The run stopped before it finished. Nothing changed…".
4. **L3:** re-applying a recommendation whose move was moved back is refused as "already applied" while its row shows Outdated.
5. **L4:** a stored recommendation with `status="outdated"` and `outdated=None` (corrupt state) shows as open and makes Apply all reject the whole command.
6. **L6:** after a run that gives nothing (0 recommendations, 0 no space), focus falls to `<body>`.

**Approach:** Fix all six, in line with the retro's dispositions:
1. Apply all's `skipped` lists only rows the press counted, that is rows that were open and not kept in the stored state before the command, and that it then did not apply. Rows outdated by the command's own revalidate or during the fold count; rows already outdated or kept do not.
2. A confirmed Apply all with no `apply_all_done` event toasts "Nothing applied: the recommendations are outdated or kept in place."
3. The inline run-stopped alert shows only when the drop gave no toast. `SendResult` tells the caller whether the flow toasted (`notified`).
4. `apply_recommendation` refuses a recommendation that has an applied step but no effective move as "Recommendation #N is outdated.", the sentence used for outdated rows, not "already applied".
5. `Recommendation` keeps `status` and `outdated` consistent on load and on construction: `outdated` wins (`status == "outdated"` exactly when `outdated is not None`), so a corrupt row is open everywhere and no longer breaks Apply all. A stored plan never fails to load over this.
6. After a confirmed run with nothing to show, focus goes to the Run recommendations button.

## Boundaries & Constraints

**Always:** Toast and inline text is final English from `frontend/lib/copy` (UX-DR56). The page branches only on the outcome and the events (AD-11). Every existing test that pins a behaviour this changes is updated, not deleted.

**Never:** No new command, event type or error code. No change to the Apply all count (n), the confirm popover or `revalidate`. No migration.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Already outdated | rec 1 stored outdated before Apply all | `skipped` has no #1; toast without "skipped" when nothing else is skipped |
| Outdated by this press | a move not yet revalidated outdates rec 1 | `skipped` has #1 (as `test_fr30_apply_all_revalidates_first`) |
| Kept before press | part of rec 2 kept | not in `skipped` |
| No-op Apply all | every row outdated at the server | no event; toast "Nothing applied: the recommendations are outdated or kept in place." |
| Run dropped with toast | run gets a 4xx the flow toasts | toast only, no inline alert |
| Run dropped silently | 500 / retries exhausted | inline alert as today |
| Moved back | rec applied, then its move moved back; apply it again | 409 "Recommendation #N is outdated." |
| Corrupt row | `status="outdated"`, `outdated=None` | loads as open; Apply all applies it |
| Empty run | run_done 0 / 0 | Run recommendations button focused |

</frozen-after-approval>

## Code Map

- `backend/swp/domain/recommendations.py`:
  - `apply_all` (~398-430): build the set of ids that were already outdated or kept before `_revalidate`, and leave them out of `skipped`.
  - `_applicable` (~225-240): when `applied_step` exists but no effective move carries the id (use the `replayed` moves, as `planning.recommendation_status` does at `planning.py:540-555`), raise the outdated sentence.
- `backend/swp/domain/state.py:86-100` `Recommendation` (frozen): a `model_validator(mode="before")` that sets `status` from `outdated`.
- `backend/tests/domain/test_apply_all.py:119` `test_fr30_apply_all_already_outdated_skipped`: now expects `skipped=[]`. Add the kept case and the corrupt-row case. Add the moved-back case where `apply_recommendation` is tested (`grep -rn "already applied" backend/tests`).
- `frontend/lib/commands/client.ts`: `SendResult` gains `notified: boolean`. It is true when `reject()` or the held-change path (`HELD_CHANGE_DROPPED`) toasted, and false otherwise. Callers that ignore it are unchanged.
- `frontend/modules/recommendations/recommendations-page.tsx`:
  - `run()` (~489-510): set `failedRound` only when `!result.notified`. On a confirmed run whose `run_done` has 0 recommendations and 0 no space, set `refocusRun.current = true`; the existing effect (~582-586) focuses Run.
  - `applyAll()` (~541-546): when confirmed with no `apply_all_done`, notify the new copy.
- `frontend/lib/copy/index.ts` (~236-246): the new no-op Apply all sentence beside `applyAllToast`.
- Tests: Vitest for `notified` (`frontend/tests/commands.test.tsx`) and for the copy. Extend an e2e in `frontend/e2e/recommendations-page.spec.ts` (the 500 test at ~40-57 stays) for the empty-run focus, if a plan with no recommendations is cheap to reach; otherwise a Vitest of the focus decision.
- Docs: `ARCHITECTURE-SPINE.md` AD-7 (Apply all's `skipped` meaning; no-op Apply all has no event and the page toasts) and `EXPERIENCE.md` (the Apply all row at line 140: the no-op toast).

## Tasks & Acceptance

**Execution:**
- [x] backend: `recommendations.py`, `state.py` and their tests.
- [x] frontend: `client.ts` (`notified`), `recommendations-page.tsx`, `copy/index.ts` and their tests.
- [x] docs: AD-7 and `EXPERIENCE.md`; `sprint-status.yaml` item set to `done`.

**Acceptance Criteria:**
- Given each matrix row, then a test pins it.
- Given a stored plan with a corrupt row, when it is opened, then it loads (no 500).

## Implementation Notes

- `apply_all` collects `not_counted` (stored outdated or kept before the press). Keep marks never change inside the fold, so a kept row is never in `skipped` now; `ApplyAllSkipped.cause` keeps `"kept"` in its type (no event or schema change).
- The moved-back refusal carries `details=[{"cause": "moved_back"}]`, the view's derived cause. `_applicable` now always replays when no replay is passed (`outdated_cause` did that anyway).
- `applyAllToast` in `lib/copy` takes `ApplyAllDoneEvent | undefined` and returns `APPLY_ALL_NOTHING_APPLIED` for `undefined`; the page and the launcher's Apply all (same L1 gap) both use it.
- The page's run decisions are pure, exported helpers (`showsRunStopped`, `runRefocusesRun`) pinned in Vitest; the empty-run focus is a Vitest of that decision (no cheap e2e plan with an empty run). The e2e in `recommendations-page.spec.ts` gains a 409 run refusal: toast, no inline alert.
- Review fix: when nothing applies, `apply_all` returns its first revalidate's state with that revalidate's `recommendations_outdated` events (no `apply_all_done`). The command service saves only states that come with events, so a row the press outdated is stored and the next press is a no-op. With nothing outdated it is still the no-op of 2026-11-26.
- `ApplyAllSkipped` keeps the `"kept"` literal (stored results may hold it) but its docstring and `schema.ts` say it is no longer emitted; the FR-30 criterion in `epics.md` was reworded.
- `notified` is required on `SendResult`; test doubles that build a `SendResult` were updated with `notified: false`.
- `EXPERIENCE.md`: the Run recommendations and Run failed rows were updated as well as the Apply all row.
- Checks after the review patches: pytest 1576 passed, 2 skipped; ruff, format, import-linter and trace clean; Vitest 983 passed; tsc and ESLint clean; `npm run gen:api` gives no further diff; `npm run e2e -- recommendations apply-all launcher` in chromium, firefox, msedge and webkit: 56 passed (0 failed, flaky, skipped). The full e2e suite was not rerun.
- Review finding 6 was built as an Apply all with nothing applied, which returns its first revalidate's `recommendations_outdated` events, an existing type, and no `apply_all_done`. The service saves no state without events (`app/commands.py` `_run`). With a revalidated stored state, the usual case, it is still no event, as in the matrix. No global toast reads these events (only marking and category moves use `outdatedCount`), so the page shows only "Nothing applied: …".

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 9, 11 findings), edge-case hunter (5), verification gap (4 gaps).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 1 | blind | The Run refocus effect (deps `[failedRound, savingReason]`) may never fire for the new paths | false | `refocusRun.current` is set synchronously right after `setRunning(false)`, with no await in between, so the batched render's effect sees it (the edge hunter traced the same). |
| 2 | VG + blind | No test checks real Run focus after a toasted refusal or an empty run | low | patch: `toBeFocused` in the e2e refusal step. An empty run has no cheap e2e plan; the decision is pinned by `runRefocusesRun`. |
| 3 | VG + blind | The page's no-op Apply all toast is tested only through copy and the launcher | low | patch: extract the page's toast choice as a helper and test it with `events: []`. |
| 4 | VG | A row kept before the press and outdated by the press's own revalidate is untested | low | patch: backend test (`skipped == []`, #1 not applied). |
| 5 | VG + edge + blind | `notified` on the plan-changed Reload drop is unpinned; the inline alert shows after the dialog | low | patch: a test pinning `notified: false` for Reload. The behaviour is unchanged from before (the inline alert is accurate: the run did not happen), and the frozen rule is "toasted". |
| 6 | blind + edge | A no-op Apply all returns the input state, discarding its own revalidate: the toast says "outdated" while rows stay Open, and every press repeats it (reachable with a repaired corrupt row) | medium | patch: return the revalidated state when nothing applies; test that the row is stored outdated. |
| 7 | blind + edge | `ApplyAllSkipped` docstring, `schema.ts` and the `epics.md` FR-30 criterion still say kept rows are skipped | low | patch: say `kept` is no longer emitted (the literal stays for stored command results); regenerate `schema.ts`. |
| 8 | blind | "Counted by the press" uses the server state; after plan_changed → Keep going, rows another user outdated are in neither list | low, rejected | The planner has just seen the plan-changed dialog; the confirm count is the client's view, the toast the server's. |
| 9 | blind | Repairing a corrupt row as open may drop an `undo` cause | rejected | The frozen decision chooses "outdated wins" so a plan always loads; corrupt state only. |
| 10 | blind + edge | The status rule is not enforced on `model_copy` | low, rejected | Every `model_copy` site sets both fields (`history.py:43,74`, `recommendations.py:198`); a computed property is a larger refactor. |
| 11 | blind | The moved-back refusal has no `apply_other_location` or HTTP test | low, rejected | Both go through the one `_applicable` branch pinned by `test_fr29_apply_moved_back_rejected_as_outdated`. |
| 12 | blind | `sprint-status.yaml` set to `done` before the gate | false | It lands in the same commit, after the four-browser gate (56/56). |
| 13 | edge | A confirmed response with a non-array `events` toasts "Nothing applied" | rejected | A contract violation the server never sends. |

## Verification

**Commands:**
- `uv run --directory backend --locked pytest` -- all pass
- `npm run lint:py && uv run --directory backend --locked ruff format --check && npm run lint:imports && npm run trace` -- clean
- `npm run test:web && npm run typecheck && npm run lint` -- clean
- `npm run e2e -- recommendations apply-all` (all four browsers) -- run by the orchestrating session only; the implementer starts no server on ports 3000/8000.
