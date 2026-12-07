---
title: 'Rule 3 runs without best marks (epic-5 retro item 39)'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** On a plan with no best location, `rule_1` lists every fast-moving part with a current location as "no space · no empty best location", and `rule_3` treats every "no space" part as handled. So rule 3 skips every pick group with a fast part, although the Recommendations page promises "Rule 1 and rule 2 need best locations. Rule 3 runs without them." On the answer key this drops 2400 → A-01-01-03 (epic-5 retro R2 and L5, action item `epic-5-retro-item-39`).

**Approach:** Rule 1 does not apply when the planning copy has no best location (the same count the page's note uses, `best_counts(copy, marks).best == 0`). It then gives no moves and no "no space" entries, so rule 3 considers the fast parts as for any other part. This follows FR-27 ("When a rule applies to a part but no empty location fits…") and EXPERIENCE.md ("Rule 1 and rule 2 need best locations"). It replaces spec 5.1's edge row "No best marks → each fast part no_space rule_1". With best locations that are all full, rule-1 "no space" and the rule-3 skip stay as they are (answer key 2400 in round 1).

Decisions:
- A single "no best location" condition: no location of the planning copy is covered by a mark (not "`best_marks` is empty"), so a mark that covers nothing counts as no best location, as on the page.
- Record the decision as one consequence line under FR-27 in the PRD.
- Add a domain test that runs round 1 on the answer key with `best_marks=[]` and pins the rule-3 moves, including 2400 → A-01-01-03, and no rule-1 "no space".

</frozen-after-approval>

## Implementation Notes

- `backend/swp/domain/rules.py` `rule_1`: early return `([], [])` when `best_counts(copy, state.best_marks).best == 0`; docstring says so.
- Tests that pinned the old behaviour: `test_rules.py::test_fr24_no_best_marks_gives_no_space` and `test_fr24_rule_1_columns.py::test_fr24_fr27_medium_and_fast_in_best_are_never_no_space` (second assertion).
- New: answer-key round 1 with `best_marks=[]` in `backend/tests/domain/test_answer_key.py`.
- `data/answer-key/` is not edited (policy).
- Built: `rules.py` `rule_1` returns `([], [])` when `best_counts(copy, state.best_marks).best == 0` (the same predicate as the page note). `test_rules.py::test_fr24_fr27_no_best_location_rule_1_does_not_apply` replaces `test_fr24_no_best_marks_gives_no_space` and also covers a mark that covers no location. `test_answer_key.py::test_fr26_fr27_answer_key_rule_3_runs_without_best_marks` pins round 1 with `best_marks=[]`. PRD FR-27 has one new consequence line.
- Probe result (answer key, no marks): five rule-3 moves (8100, 8500, 2400 → A-01-01-03, 0600 → C-01-03-02, 3050) and 6600 "no space" under rule 3. 0600 also moves now: it was blocked only because aisle A was best. With aisle A marked, round 1 is unchanged (8 recommendations, 4 no space).
- Checks: pytest 1526 passed, 2 skipped; ruff, format, import-linter and `npm run trace` clean.
- Chromium e2e for `recommendations-page`, `recommendations-outdated`, `user-journeys` and `m1-flow`: 15 passed. No frontend change, so Vitest and the four-browser gate were not rerun.

## Review Triage Log

One blind reviewer (finding floor 3), 7 findings.

- FR-24 line in the PRD still said "no space" under rule 1 without the condition — **low**, caused by this change: patched (FR-24 now points to FR-27). AD-14's run order is still correct, so it was left alone.
- Spec 5.1 edge row and specs 5.1/5.4 naming the removed test — **low**, rejected: done specs are historical records; this spec and the PRD line record the new decision.
- Marking best locations after a no-marks run leaves fast parts' rule-3 recommendations open — **false**: FR-29 outdates a rule-3 move on marks only when its from-location becomes best or a slow part's target becomes best (`_marks_fail`); the rule-3 move still holds, as it already did for medium parts. The 0600 case (from-location becomes best) is covered by `_marks_fail`'s existing tests.
- The "best locations all full" boundary has no direct unit test, and the rewritten assertion in `test_fr24_fr27_medium_and_fast_in_best_are_never_no_space` duplicated the new test — **low**: the duplicate assertion was deleted; the boundary is pinned by the answer-key round 1 tests (1200, 10240, 2400 "no space" under rule 1, 2400 skipped by rule 3).
- `best_counts` does more work than a short-circuit `any` — **low**, rejected: one extra scan of the locations per run, beside the scans `_empty_codes` already does; the run stays inside NFR-8.
- Spec not closed, item 39 status, checks list incomplete — **low**: closed here; item 39 set to `done` as items 2 and 49 were; e2e and Vitest noted above.
- The answer-key test comment's 0600 claim was not checked — **low**: patched with an assertion that 0600 gets no recommendation with aisle A marked.
