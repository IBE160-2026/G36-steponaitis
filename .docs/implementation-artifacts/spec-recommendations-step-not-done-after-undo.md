---
title: 'Recommendations step not done after an undo outdates the run (epic-7 retro item 59)'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The flow bar checks Recommendations when the latest run exists and has no open recommendation (`views/summary.py` `steps`). Undoing a move older than the latest run stores `outdated(undo)` on every open, unapplied recommendation of that run (`history.py` `_outdate_runs`). So right after such an undo the step reads "done", while the undo toast says "Run recommendations to continue" and Apply all is disabled (epic-7 retro R1, action item `epic-7-retro-item-59`).

**Approach:** Recommendations is checked only when the latest run exists, has no open recommendation, and has no recommendation outdated by an undo (`outdated.cause == "undo"`). This is exactly when the undo toast asks for a new run (`undoneToast` with an outdated count above 0). The next run clears it. Other outdated causes (moved, filled, marks, partner_aisle) still count as settled, as `test_fr7_recommendations_checked_when_none_open` pins. A kept open recommendation still leaves the step unchecked.

Decisions:
- Undo-outdated recommendations of earlier runs do not matter; only the latest run is read, as for open recommendations.
- Update the check rule in EXPERIENCE.md (flow bar row) to say so.
- Add summary tests: unchecked with an undo-outdated recommendation in the latest run, also when every other recommendation is applied; and a domain test on the answer key (run → apply → run round 2 → undo the round-1 move) that shows the step unchecked after the undo and checked once round 3 leaves nothing open.

</frozen-after-approval>

## Implementation Notes

- `backend/swp/domain/views/summary.py`: new public `recommendations_done(state)` used by `steps` for the `"recommendations"` check; the module and `steps` docstrings name it.
- Tests in `backend/tests/domain/test_plan_summary.py` next to the `test_fr7_recommendations_*` tests.
- Frontend reads `steps[].checked` from the server (`toolbar.tsx`, `lib/launcher/index.ts`), so no frontend change.
- Tests: `test_fr7_fr35_recommendations_unchecked_after_undo_outdates_the_run` (hand-made states, earlier run ignored) and `test_fr7_fr35_answer_key_undo_then_run_and_apply_all` (round 1 apply, round 2 apply all, undo back to move 1, round 3 apply all). Both fail with the old check. `frontend/e2e/undo.spec.ts` now checks `summary.steps` and the flow-bar link after the undo; it fails with the old check too.
- Docs: EXPERIENCE.md flow-bar row and UX-DR6 in `epics.md` state the new rule. This answers the epic-7 retro's open question 2 for the undo case: a run whose rows are all applied, kept-free and outdated by other causes counts as done; one with an undo-outdated row does not.
- Edge (accepted): an undo of a move older than a latest run whose rows are all applied or already outdated outdates nothing, so no toast asks for a new run and the step stays done. The "exactly when" in the Intent holds for the start of the state; the unchecked state lasts until the next run, after the toast is gone.
- Checks: pytest 1528 passed, 2 skipped; ruff, format, import-linter, ESLint, tsc clean; Chromium e2e `recommendations-outdated`, `apply-all`, `reset`, `recommendations-page`, `user-journeys` 17/17 and `undo` 1/1. `epic-7-retro-item-59` set to `done`.

## Review Triage Log

One blind reviewer (finding floor 4), 10 findings.

- No e2e check of the flow bar after the undo — **medium**: patched in `e2e/undo.spec.ts` (summary `steps` and the link's accessible name); verified it fails with the old check.
- Planning docs still state the old rule — **low**: patched UX-DR6 in `epics.md`; the Story 5 acceptance text and `epic-5-context.md` (a compiled cache) are historical and left alone.
- Tracking not closed / retro open question 2 — **low**: closed here (status, item 59, the answer recorded above).
- Implementation Notes did not match the code — **low**: corrected.
- `marks` cause counts as settled without a reason — **maybe-false** (design choice): deferred to `deferred-work.md`.
- "Exactly when the toast asks" is not quite true — **low**: edge case recorded above; not worth a new rule.
- Answer-key test premises unchecked — **low**: patched (asserts round 2 applied moves, the `recommendations_outdated` event, and that every row of the run is undo-outdated).
- No real-command test for an undo-outdated row in an earlier run, or a kept part — **low**, rejected: the predicate reads only the latest run (hand-made test covers it), and a kept part's row is outdated like any other by `_outdate_runs`.
- EXPERIENCE.md wording mixed "non-outdated" and "outdated" — **low**: reworded.
- Module docstring wrapped unevenly — **low**: reflowed.
