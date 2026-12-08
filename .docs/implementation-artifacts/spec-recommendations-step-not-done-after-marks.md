---
title: 'Recommendations step not done after a marks change outdates the run'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '363c8d0cab47d57ceb37a8e81b2010b32cc2f0f3'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After epic-7 retro item 59, the flow bar leaves Recommendations unchecked when the latest run has a recommendation outdated by an undo, but still checks it when a best-location marks change outdated the run. So right after the "N recommendations are now outdated" marks toast, the step reads "done" while the run rests on marks that no longer hold. Justas decided on 2026-12-08 that a marks change counts like an undo (deferred from `spec-recommendations-step-not-done-after-undo.md`).

**Approach:**
- `recommendations_done` (`backend/swp/domain/views/summary.py`) also returns False when a recommendation of the latest run is outdated with cause `marks`.
- The next run clears this. Marks have no Undo, and outdated status is sticky, so nothing else does.
- The other causes (`moved`, `filled`, `partner_aisle`) still settle a recommendation.

Decisions:
- Tests in `backend/tests/domain/test_plan_summary.py`:
  - `test_fr7_recommendations_checked_when_none_open` keeps pinning that other causes settle; its fixture's outdated cause becomes `moved`.
  - A new test shows the step unchecked with a marks-outdated row, also when the rest is applied, and checked again once a later run has none.
- Update the check rule in EXPERIENCE.md (flow bar row) and UX-DR6 in `epics.md`.

</frozen-after-approval>

## Implementation Notes

- `backend/swp/domain/views/summary.py`: `RERUN_CAUSES = {"undo", "marks"}` (typed `OutdatedCause`); `recommendations_done` returns False when a row of the latest run is outdated with one of them. The module and function docstrings say so.
- `backend/tests/domain/test_plan_summary.py`: `_run_with`'s outdated rows use cause `moved` (a settling cause), so `test_fr7_recommendations_checked_when_none_open` still pins that other causes settle; new `test_fr7_fr21_recommendations_unchecked_after_marks_outdate_the_run` (marks unchecks, a later run checks again, `moved`/`filled`/`partner_aisle` settle).
- e2e `recommendations-outdated.spec.ts` "uj1 sees recommendations outdated by a mark change": after the marks change, Apply all leaves nothing open, yet the summary and the flow bar show Recommendations not done; a new run plus Apply all checks it again. Verified it fails with the old rule (`frozenset({"undo"})`). The first version read the flow bar right after a reload, before the summary arrived, and passed on the old rule too; it now reads the server summary and waits for the plan plate.
- Docs: EXPERIENCE.md flow-bar row and UX-DR6 in `epics.md`; the deferred item is marked resolved.
- Checks: pytest 1581 passed, 2 skipped (before the docstring and typing patches; the summary tests 19 passed after); ruff, format, import-linter (5 kept), ESLint, tsc, trace clean; e2e `recommendations-outdated undo apply-all recommendations-page` in chromium, firefox, msedge and webkit: 24 passed.

## Review Triage Log

Blind hunter only (floor 5, 10 findings).

| # | Finding | Verdict | Route |
|---|---------|---------|-------|
| 1 | The module docstring still names only the undo | low | patch: reworded. |
| 2 | EXPERIENCE.md said a marks change "asks for a new run", but the marks toast has no "Run recommendations to continue." | low | patch: the row now says the run rests on marks that no longer hold, so only the next run checks it. Whether the marks toast should also prompt a run is left to Justas (copy change). |
| 3 | The deferred item is not marked resolved | low | patch. |
| 4 | Only a hand-made state tests marks; no browser check | medium | patch: the e2e above, verified to fail on the old rule. |
| 5 | `RERUN_CAUSES` typed `frozenset[str]` | low | patch: `frozenset[OutdatedCause]`. |
| 6 | The marks test repeats the undo test | low, rejected | Two short tests with different setups; merging them is a refactor. |
| 7 | Changing `_run_with` to `moved` changes other tests silently; `filled`/`partner_aisle` only in the new test | low, rejected | Those tests' expectations do not depend on the cause; the new test covers the three settling causes. |
| 8 | The docs do not say that marks changed back keep the step unchecked, or that a `filled` row does not force a run | low, rejected | Both follow from AD-7's sticky outdated status and check order, which the architecture states. |
| 9 | The spec is unfinished | false | Finished after review, as the workflow says. |
| 10 | No trace output or e2e recorded | false | Trace and e2e ran; recorded above. |
