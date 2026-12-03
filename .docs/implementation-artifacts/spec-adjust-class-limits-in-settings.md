---
title: 'Adjust the class limits and the pick-group minimum in Settings'
type: 'feature'
created: '2026-12-03'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '0a782bcf3313f8b40089e91e781bd58bad21a0e6'
context:
  - '{project-root}/.docs/planning-artifacts/architecture/architecture-Project-2026-11-16/ARCHITECTURE-SPINE.md'
  - '{project-root}/frontend/AGENTS.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Settings shows the number of picks that puts a part in a movement class and the shared jobs that make a pick group, but read-only: they can be changed only in `backend/settings/analysis.toml`, before a plan is created (FR-18).

**Approach:** On the plan's Settings page the planner edits four numbers (fast-moving, medium-moving and slow-moving lower pick limits, pick-group minimum shared jobs) and saves them. The plan's analysis (classes and pick groups) is recomputed from its import with the new numbers, and every view follows.

## Boundaries & Constraints

**Always:**
- **This plan only** (decided 2026-12-03): only the open plan changes. New plans still start from `analysis.toml`, and Settings says so.
- **Only before any work** (decided 2026-12-03): the settings can be saved only while the plan has no run and no step. Otherwise the server refuses the command, and the page shows the numbers read-only with the reason and a Reset… button (the existing reset confirm). After a reset, or after every move is undone on a plan without a run, the form is editable again. Best-location and keep marks do not lock it.
- The change is one idempotent command through `POST /api/plans/{id}/commands` (AD-6): one version bump, `last_edited_*` set, stored in `recent_commands`, refused with `plan_changed` on an old `base_version`.
- Limits are whole numbers from 1 to 1,000,000 with fast > medium > slow; dead stock stays "below the slow limit". The server validates; the page also validates before sending.
- Settings and analysis change together in one save; a command never runs on an analysis older than the plan version it saves on.
- The frontend computes no class or pick group, and reads whether the settings are editable from the plan summary (AD-3). The upper end of each range shown while editing is plain arithmetic on the typed limits.
- New tests carry `fr18` in their names; the e2e title starts with `uj1`.

**Never:**
- No change to the period length, to `analysis.toml`, to the import, or to another plan.
- No database migration and no change to the stored shape of `analysis` or `state`.
- No editing from the overview: its settings list stays read-only and links to Settings.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Raise fast limit | fast 24 → 30, plan without run or step | Saved; parts with 24–29 picks are medium; Settings, overview counts, Parts, wall and Pick groups show the new analysis; version + 1 | N/A |
| Lower pick-group minimum | 5 → 4 | Pairs with 4 shared jobs are pick groups | N/A |
| Same values | all four as stored | No-op: no events, no new version; Save is disabled on the page | N/A |
| Limits out of order | fast ≤ medium, or medium ≤ slow | Nothing saved | `validation_failed` (422) with `{field, message}`; the page shows the sentence under the field and does not send |
| Not a number in range | empty, 0, 2.5, text, above 1,000,000 | Nothing saved | Same as above |
| Plan has work | at least one run or one step (also steps that cancel out) | Nothing saved; page read-only with reason and Reset… | `command_rejected` (409): "Reset the plan before you change the settings." |
| Work removed | Reset, or undo of the last step with no run | Form editable again | N/A |
| Other plan, same import | settings changed on plan A | Plan B keeps its settings and analysis | N/A |

</frozen-after-approval>

## Code Map

- `backend/swp/domain/analysis.py` -- `AnalysisSettings` (validator fast > medium > slow), `Analysis`. Reuse the validator; put the 1,000,000 bound on the command, not on stored settings.
- `backend/swp/domain/classify.py`, `backend/swp/domain/pick_groups.py` -- `classify_parts(data, analysis)`, `find_pick_groups(data, analysis)` read `analysis.settings` and the stored period. Slices: `.importlinter` `domain-slices` forbids one slice importing another, so compose them outside a slice.
- `backend/swp/app/plans.py` `_analysis` -- composes both at creation; creation and the new command must share one composition.
- `backend/swp/domain/commands.py` -- closed `Command` and `Event` unions, `Applied(state, events)`.
- `backend/swp/domain/apply.py` `_dispatch` -- one case per command; `history.reset` shows the "no steps, no runs" test.
- `backend/swp/app/commands.py` `_run`, `backend/swp/store/plans.py` (`get_plan_inputs`, `LockedPlan`, `PlanWriter.save_state`, `plan_for_update`) -- the analysis is read once before the lock and never saved; both must change.
- `backend/swp/domain/views/summary.py` `PlanSummary` -- add the editable flag here.
- `frontend/modules/settings/settings-page.tsx`, `frontend/components/common/settings-list.tsx` -- read-only page and list (the list is shared with `modules/overview`; keep it).
- `frontend/components/common/input.tsx` (`Input`, `InputError`), `button.tsx`, `confirm-dialog.tsx`, `toast.tsx` -- form parts.
- `frontend/lib/commands` (`usePlanCommands`: `sendWithEvents`, `disabledReason`), `frontend/lib/commands/reset.ts` (`sendReset`), `frontend/modules/recommendations/reset-plan.tsx` -- command and reset-confirm patterns; reuse the reset copy in `frontend/lib/copy/index.ts`, where all new wording goes.
- `frontend/lib/api/schema.ts` -- generated: `npm run gen:api`.
- Tests: `backend/tests/domain/`, `backend/tests/app/test_commands.py`, `frontend/tests/plan-views.test.tsx` (`fr18_settings_view_is_read_only_with_the_config_note` changes), `frontend/e2e/plan-overview.spec.ts`.
- Docs: PRD FR-18 and A-13 (`.docs/planning-artifacts/prds/prd-Project-2026-11-01/prd.md`), EXPERIENCE.md Settings row, spine AD-4 and AD-6, `backend/settings/analysis.toml` header.

## Tasks & Acceptance

**Execution:**
- [x] `backend/swp/domain/` -- add the command `set_analysis_settings` (four fields), its event `settings_changed{parts_reclassified, pick_groups}`, its handler (refuses a plan with a run or a step) and the shared analysis composition; `Applied` carries the new analysis; `PlanSummary` gets `settings_editable` -- the domain owns the recomputation and the lock rule (AD-1, AD-3).
- [x] `backend/swp/store/plans.py`, `backend/swp/app/commands.py`, `backend/swp/app/plans.py` -- read the analysis under the write lock, save it with the state in the same conditional update, use the shared composition at creation -- analysis is no longer written once.
- [x] `backend/tests/` -- domain and command tests for every matrix row, an idempotent retry and `plan_changed`.
- [x] `frontend/lib/api/schema.ts` -- regenerate.
- [x] `frontend/modules/settings/`, `frontend/lib/copy/index.ts` -- the four numbers become labelled number inputs with live ranges, inline errors, Save and Discard changes, a toast on save; the locked state with its reason and Reset…; period stays text.
- [x] `frontend/tests/`, `frontend/e2e/plan-overview.spec.ts` -- unit tests for validation, the form and the locked state; e2e that changes a limit and sees the class counts change.
- [x] Docs listed in the Code Map -- FR-18 and A-13 say the limits are edited per plan in the app before any run or move; AD-4 and AD-6 name the command, the event and the changed invariant.

**Acceptance Criteria:**
- Given a plan with the default settings and no work, when the planner sets fast-moving to 30 and saves, then Settings shows "30 or more picks" and "6–29 picks", and the overview's class counts match the recomputed analysis after a reload.
- Given a plan with a move, when the planner opens Settings, then no input is editable, the reason is shown, and Reset… followed by its confirm makes the form editable.
- Given a save in flight, when the planner looks at the page, then Save is `aria-disabled` with "Saving the last change…".
- Given a keyboard user, when they tab through the form, then every input has a visible label and an error is announced through `aria-describedby`.
- Given the same command id sent twice, when the second arrives, then it returns the stored result and the plan has one new version.

## Implementation Notes

- **Composition.** `backend/swp/domain/analyze.py` (new, listed as kernel in `tests/rules/test_layer_rules.py` like `apply`): `analyze(data, base)` is the only caller of `classify_parts` and `find_pick_groups`; `app.plans._analysis` and the handler `set_analysis_settings` both use it. `Applied.analysis` is the new analysis, or None when the command did not change it.
- **Lock rule.** `domain.planning.has_work(state)` (a run or a step) is the one place the rule is; the handler and `PlanSummary.settings_editable` both read it.
- **Order of the handler's checks.** Limit order (`validation_failed`), then work (`command_rejected`), then same values (no-op). So the same values on a plan with work are refused too.
- **Validation.** The four command fields are strict integers with `ge=1, le=1_000_000` (text, fractions and booleans are refused as request-validation errors, worded by pydantic, with the field name). The order rule is `domain.analysis.class_limit_errors`, used by the `AnalysisSettings` validator and by the handler; an order error is reported on the lower limit (`medium_min_picks`, `slow_min_picks`). The page words the same two sentences in `lib/copy`.
- **Store.** `get_plan_inputs`/`PlanInputs` became `get_plan_data` (import data only, read before the lock); `plan_for_update` reads `analysis` under the lock into `LockedPlan.analysis`; `PlanWriter.save_state(..., analysis=None)` sets `analysis` in the same conditional `UPDATE` when given.
- **Page.** `frontend/modules/settings/settings-form.ts` (pure check, ranges, command) and `settings-page.tsx` (`SettingsFormView`, `SettingsLockedView`, `SettingsView`, `SettingsEditor`). The inputs are `type="text"` with `inputMode="numeric"`, not `type="number"`: a number input hides what was typed ("abc" reads as empty), and the page words every wrong entry itself. Errors show after a refused Save and then follow the typing; the first failing field gets the focus. After a reset made on the page, the first input gets the focus.
- **Not run by the build agent:** `npm run e2e` (AGENTS.md: a build sub-agent starts no server on ports 3000 or 8000 while an e2e gate is pending). The two new e2e tests in `frontend/e2e/plan-overview.spec.ts` (`uj1 fr18 …`) and the changed `uj1 opens settings from the overview` have not been executed yet.

- **Gate and review (orchestrating session, 2026-12-03).** `npm run e2e` ran twice, after the build and after the review patches: 672 passed on chromium, firefox, msedge and webkit, 0 failed, 0 flaky, 0 skipped. Review patches: an e2e step for a refused save and for no error before the first Save, the shared `components/common/reset-plan-confirm.tsx`, `SettingsChangedEvent`, and doc corrections (EXPERIENCE.md Saving row, PRD FR-2, FR-10 and §10, DESIGN.md, the three `.memlog.md`). One finding is deferred in `deferred-work.md`.

## Spec Change Log

## Review Triage Log

Review pass 1 (2026-12-03): blind hunter, edge-case hunter, verification-gap. No intent_gap or bad_spec.

| # | Layer | Finding | Verdict | Evidence | Route |
| --- | --- | --- | --- | --- | --- |
| 1 | verification-gap, blind | No test sends a save the server refuses, so nothing checks that the typed numbers stay (`settings-page.tsx` `save`) | medium | Filed with a demonstration: moving `setDraft(null)` above the outcome check fails no test. | patch |
| 2 | verification-gap | Nothing asserts that no error shows before the first Save (`errors: checked ? … : {}`) | low | Filed with a demonstration: `errors: check.errors` fails no test. Fix is two e2e lines. | patch |
| 3 | verification-gap, edge-case, blind | A stored setting above 1,000,000 opens with Save enabled and an error under an untouched field | low | True: `settingNumber` returns null above the bound and `AnalysisSettings` has none. Reachable only when `analysis.toml` is edited above 1,000,000; the fix adds a branch. | rejected |
| 4 | verification-gap, blind | The e2e gate has not run | false | `npm run e2e` ran after the build: 672 passed on chromium, firefox, msedge and webkit, 0 failed, 0 flaky, 0 skipped, the three touched tests included. | rejected |
| 5 | edge-case | Two sessions edit the settings of one plan; after a refetch a Save resends the untouched fields and overwrites the other session's change | low | True, but the form shows exactly the four numbers it saves, and it needs two planners changing settings of the same plan before any work. | rejected |
| 6 | edge-case | "1,000" typed with a thousands separator is refused | low | True (`/^[0-9]+$/`). Limits are small numbers in everyday use; the fix adds parsing. | rejected |
| 7 | edge-case, blind | Typed numbers are dropped without notice when the planner leaves the page | low | True: the draft is component state. Four short numbers; a leave guard adds state no other page has. | rejected |
| 8 | blind | An error is not announced when the failing field already has the focus; `InputError` is no live region | medium | True in `components/common/input.tsx`, which signup, New Plan, keyword rules and the manual move dialog share; not caused by this change. | defer |
| 9 | blind | EXPERIENCE.md's Saving row and PRD FR-10 still say there is no Save button | low | True at EXPERIENCE.md line 185 and prd.md FR-10: a reader gets two rules for saving. | patch |
| 10 | blind | DESIGN.md, PRD §10 and the three `.memlog.md` logs do not record the decision; two mockups show a read-only Settings | low | True (DESIGN.md line 725; no 2026-12-03 entries). The text is patched; the mockups show what is now the locked state and are not redrawn. | patch |
| 11 | blind | PRD FR-2 says "current settings" and "unchanged settings" without saying they are the config file's | low | True at prd.md lines 158 and 847; A-13 already says it. | patch |
| 12 | blind | Esc empties a setting field | low | True, and it is the shared `Input`'s behaviour everywhere (UX-DR11); nothing is saved and Discard changes restores. | rejected |
| 13 | blind | The locked sentence and the reset confirm read oddly for steps that cancel out, and do not name undo | low | True for a plan locked by 0 effective moves. Rare; the fix adds wording branches. | rejected |
| 14 | blind | `test_fr18_a_command_after_the_change_runs_on_the_new_analysis` does not pin the read under the lock | low | True that it passes on sequential reads. A stale analysis cannot be applied either way: `_run` has no analysis before the lock, and a settings change bumps the version, so a command built before it is refused with `plan_changed`. | rejected |
| 15 | blind | No timing or size check at planner-chosen settings | low | Measured on the sample with limits 3/2/1 and pick-group minimum 1: settings command and run well under budget, one action plus all views 0.50 s (budget 1 s), pick-groups view 1.69 MB (limit 4 MB). | rejected |
| 16 | blind | The reset `ConfirmDialog` wiring is repeated from `modules/recommendations/reset-plan.tsx` | low | True: same title, question, label and `destructive` in two components; a change to the confirm must be made twice (AGENTS.md: shared code in common folders). | patch |
| 17 | blind | `SETTINGS_LOCKED` names two different sentences in backend and frontend | low | True, but they are two constants in two languages with two roles (refusal message, page text). | rejected |
| 18 | blind | `settings_changed` has no named alias in `frontend/lib/api/plans.ts` | low | True: every other toasted event has one (`PlanResetEvent`, `StepUndoneEvent`). | patch |

## Verification

**Commands:**
- `npm run lint:py && uv run --directory backend --locked ruff format --check && npm run lint:imports` -- expected: clean
- `npm run lint && npm run typecheck` -- expected: clean
- `npm test` -- expected: all pass
- `npm run trace` -- expected: passes, FR-18 lists the new tests
- `npm run e2e` -- expected: four browsers, 0 failed, 0 flaky, 0 skipped
