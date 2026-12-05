---
title: 'Rule 1 packs best locations from column 1'
type: 'feature'
created: '2026-12-04'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '0de95cf2565543bc8b18fa457950fa033c042da6'
context:
  - '{project-root}/.docs/planning-artifacts/prds/prd-Project-2026-11-01/prd.md'
  - '{project-root}/.docs/planning-artifacts/architecture/architecture-Project-2026-11-16/ARCHITECTURE-SPINE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Rule 1 (FR-24) gives a fast-moving part outside the best locations the first empty best location in location-code order and leaves fast-moving parts already in a best location where they are. Fast movers end up spread over the best locations, and when there are more best locations than fast movers, many stay empty.

**Approach:** Rule 1 fills the empty best locations starting from column 1: first with fast movers from outside the best locations, then with fast movers that sit in a best location farther from column 1. After rules 2 and 3 have run, medium movers from outside the best locations fill the best locations still empty.

## Boundaries & Constraints

**Always:**
- A column is a location's place along its aisle as the wall shows it (FR-42), counted from the aisle's start and on through the second run.
- Empty best locations are offered by column, lowest first, over all aisles: column 1 of every aisle before column 2 of any aisle (decided by Justas 2026-12-04); within a column by aisle, then level.
- Fast movers outside best locations go first, most picks first (ties in part-number order); one without a location left is "no space" under rule 1, as today.
- Then a fast mover in a best location moves only to a location in a lower column than its own; the fast mover in the highest column moves first. It may move again in a later run, when a still lower column has become empty (accepted by Justas 2026-12-05).
- Pick groups come first (decided by Justas 2026-12-05, "column first, partners kept"): a fast mover in a best location that shares its aisle with a pick-group partner is not moved closer, and only medium movers that are in no pick group fill; rule 3 handles the others.
- Medium movers outside best locations take what is left, most picks first, but only after rules 2 and 3 of the same run (decided by Justas 2026-12-04, so rule 3 keeps its moves into best locations): a run goes fast movers (rule 1), rule 2, rule 3, medium movers (rule 1), and recommendations are numbered in that order. A medium mover that rule 3 handled in the run (a recommendation or "no space") gets no fill move. A medium mover or a fast mover already in a best location is never "no space".
- FR-27 holds: only locations empty in the planning copy, one recommendation per part and per location in a run, kept parts and parts without a current location skipped. A location a move frees is offered in a later run.
- All of these are rule 1 recommendations: no new rule value, no change to the stored plan state.
- A rule 1 recommendation is outdated by `marks` when its to-location is no longer best, or its from-location is best and the move is not a fast mover going to a lower column. FR-31's other locations follow the same test.
- The answer-key dataset keeps its expected results (`data/answer-key/` is not edited).

**Never:**
- No move into an occupied location and no swap. A medium mover that already sits in a best location near column 1 stays there, even with fast movers behind it (decided by Justas 2026-12-04).
- Rule 2 and rule 3 keep their rules.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Fast outside, several empty | Empty best in columns 2, 5, 9; fast X (40 picks), Y (30) outside best | X → column 2, Y → column 5 | N/A |
| Fast spread in best | Empty best in column 1; fast in best in columns 3 and 8 | The part in column 8 → column 1; the other stays | N/A |
| No lower column | Empty best in column 6; fast in best in columns 2 and 6 | No recommendation for them | N/A |
| Medium fills the rest | Empty best left after the fast movers and rules 2 and 3; medium M (20), N (9) outside best | M, then N, into the next columns | N/A |
| Rule 3 before the fill | 2 empty best in the partner's aisle; medium mover P of a pick group and medium M outside best | P gets its rule 3 move into the first of them in location-code order; M fills the other; P gets no fill move | N/A |
| Partner in the aisle | Empty best in column 1; fast Q in best in column 8 with its pick-group partner in the same aisle; fast P in best in column 6 | Q stays; P → column 1 | N/A |
| Medium in a pick group | Empty best left for the fill; medium R in a pick group and medium M in none, both outside best | M fills; R gets no fill move | N/A |
| Too few locations | 1 empty best; 2 fast outside; medium outside | Most picks gets it; the other is "no space"; no medium move | N/A |
| Marks change | Open rule 1 move of a medium part; its from-location is marked best | Outdated, cause `marks` | N/A |

</frozen-after-approval>

## Code Map

- `backend/swp/domain/rules.py` -- `rule_1` (the change), `_empty_pool` (code order; rules 2 and 3 keep it), `run`.
- `backend/swp/domain/layout.py` -- the wall's column logic: `_from_columns`, `_from_code`, `_usable`, the per-aisle source choice in `build_layout`. A slice; `rules` and `recommendations` cannot import it (`backend/.importlinter`, domain-slices).
- `backend/swp/domain/ordering.py` -- kernel home of every rule order (AD-14): `location_code_order`, `part_order`, `identifier_key`.
- `backend/swp/domain/planning.py` -- `PlanningCopy`, `StepFold` (one fold per command; apply all calls `replay()` after every step), `fits_rule_target`, `is_best`.
- `backend/swp/domain/recommendations.py` -- `_marks_fail`, `_allowed_locations`, `ClassReason`, `_class_reason`.
- `backend/tests/domain/test_rules.py`, `test_recommendations.py`, `test_other_location.py`, `test_layout.py`, `test_answer_key.py`; `backend/tests/app/test_run_command.py`.
- `frontend/lib/copy/index.ts` -- `reasonText`, `reasonSegments`; `frontend/tests/copy.test.ts`; `frontend/lib/api/schema.ts` (generated by `npm run gen:api`).
- `frontend/e2e/user-journeys.spec.ts` (steps 6, 7, 11), `other-location.spec.ts`, `sm2-flow.spec.ts` -- read rule 1 rows of the demo data.
- PRD FR-24, FR-29, FR-31; `ARCHITECTURE-SPINE.md` AD-7 (`marks`), AD-14; `epics.md` FR-24 line and Story 5.1.

## Tasks & Acceptance

**Execution:**
- [x] `backend/swp/domain/columns.py` (new, kernel) -- move the per-aisle layout source choice out of `layout.py`; add the column of every location, computed once and lazily -- one definition of a column for the wall and the rule.
- [x] `backend/swp/domain/layout.py` -- use the kernel source choice; output unchanged.
- [x] `backend/swp/domain/ordering.py` -- add the column order of locations.
- [x] `backend/swp/domain/planning.py` -- `PlanningCopy` carries the columns (one instance per `StepFold`); one kernel test for rule 1's from-side.
- [x] `backend/swp/domain/rules.py` -- `rule_1` as in Boundaries.
- [x] `backend/swp/domain/recommendations.py` -- `_marks_fail` and `_allowed_locations` use the kernel test; `ClassReason` says what the move is for (into best, closer to column 1, fills an empty best location).
- [x] `backend/tests/domain/` -- tests named `test_fr24_…` for every matrix row; a test that the kernel column equals the wall's column for every location of each layout source; update tests that assert the old rule.
- [x] `frontend/lib/copy/index.ts`, `frontend/lib/api/schema.ts`, `frontend/tests/copy.test.ts` -- regenerate the schema; the reason line names the purpose.
- [x] `frontend/e2e/*.spec.ts` -- adjust only what asserts the old order.
- [x] PRD, `ARCHITECTURE-SPINE.md`, `epics.md` -- rewrite FR-24 and the lines that restate it.

**Acceptance Criteria:**
- Given the answer-key dataset, when runs 1 to 3 are made as in `expected.json`, then every expected recommendation and "no space" entry is unchanged.
- Given a plan where rule 1 leaves no move to make, when it is run again on the same state, then it gives none (no part moves back and forth between runs).
- Given an Apply all of rounds 1 and 2 on the sample data with the README marks (runs with closer and fill moves), when it is timed, then NFR-8's budget holds. (Amended 2026-12-05: the first wording named the largest test size, where Apply all was 18 s before this spec and is 7.5 s after it; that is logged in `deferred-work.md`.)

## Implementation Notes

- 2026-12-04, first build: `domain/columns.py` (kernel) with the layout source choice moved out of `layout.py`; `column_order` and `farthest_column_order` in `ordering.py`; `PlanningCopy.columns` (one `Columns` per `StepFold`); `fits_rule_1_from` in `planning.py`; `rule_1` in three phases; `ClassReason.purpose`; reason copy; PRD, architecture and epics text. `swp.domain.columns` added to `KERNEL_MODULES` in `tests/rules/test_layer_rules.py`.
- 2026-12-04, second build: the medium fill is its own step, `rule_1_fill`, called last in `run`; rule band copy in `frontend/modules/recommendations/list.ts`.
- 2026-12-05, after review: partner protection in `rule_1` and `rule_1_fill` (`_partners`); the purpose `closer_to_column_1` is derived from the columns, not from the from-location alone; `_round_steps` in `recommendations.py` (the round's steps indexed once per revalidation; Apply all on the README marks 2.0 s and 2.9 s → 0.6 s and 0.8 s for rounds 1 and 2, 1.5 s before this spec); timed test `test_nfr8_fr24_apply_all_with_closer_and_fill_moves_within_budget`; UJ-1 step 9 takes the target of an open recommendation when aisle A has no free empty location.
- Measured on `data/sample/` with the README marks, run and Apply all until no recommendation is left (127 pick groups, 9 in one aisle at the start): old rule 89 together, 446 moves, no part moved twice; first review build 36, 695 moves; decided version 59, 660 moves, 42 parts moved two or three times. Aisle-first order with the same protection gave 100 and 634 and was not chosen.

## Spec Change Log

- 2026-12-04 — Trigger: the first build's report: with the fill inside rule 1, rule 3 fell from 19 moves to 0 in round 1 on the sample data. Amended (Justas): the fill runs last in a run, after rules 2 and 3. Avoids: rule 3 without best locations. KEEP: the columns kernel, `fits_rule_1_from`, the two fast-mover phases, `ClassReason.purpose`.
- 2026-12-05 — Trigger: review findings on pick groups (36 of 127 together against 89 with the old rule), parts moved several times, and Apply all time. Amended (Justas, with the measurements in Implementation Notes): column-first order is kept, a fast mover beside a partner is not moved closer, only medium movers in no pick group fill, and a fast mover may move closer again in a later run. The code was amended in place and not reverted and re-derived: the decisions only narrow which parts `rule_1` and `rule_1_fill` take. KEEP: everything of the earlier builds.

## Review Triage Log

Review pass 1 (2026-12-04/05): blind hunter (B), edge-case hunter (E), verification gap (V).

| # | Finding | Verdict | Evidence and route |
|---|---------|---------|--------------------|
| 1 | B, E, V: pick groups end far more scattered; the fill and closer moves take parts from their partners; the fill takes the mover of a waiting pick group | high | Reproduced with a probe on the sample data: 36 of 127 together against 89. intent_gap → Justas chose column first with partner protection (59); built and tested (`test_fr24_fr26_*`). |
| 2 | B, E: the same part is moved two or three times over the rounds | medium | Reproduced: 52 parts (42 in the decided version). intent_gap → Justas accepted it; stated in FR-24. |
| 3 | B: a closer move has no minimum gain and may change aisle | low | True by design (any lower column). Covered by decision 2: rejected, no change. |
| 4 | B, E, V: Apply all is never timed on a run with the new moves and is slower | high | Profiled: `_check` scanned the step log per recommendation. patch → `_round_steps`; timed test added; 0.6–0.8 s on the README marks. |
| 5 | E, V: Apply all at the largest test size is far over 1 s | medium | Measured 7.5 s for 400 recommendations on 25,000 locations; 18 s at the baseline (reviewer). Pre-existing: defer (`deferred-work.md`); the acceptance criterion is amended. |
| 6 | B, E: `_purpose` says "closer to column 1" for any fast part whose from-location is best | medium | True: the outdated move from column 1 to 2 read "closer". patch → derived from the columns; asserted in `test_fr24_fr29_fast_move_from_a_location_marked_best_holds_only_towards_column_1`. |
| 7 | B: the planner cannot check "closer to column 1": no view shows a column number | low | True. The fix adds fields to the wire and copy; not settled by the intent. Rejected for this spec; listed as an open point for Justas in the session log. |
| 8 | B: the Rule 1 band holds two blocks of numbers and the fill rows sit behind "Show N more" | low | True and told to Justas before he chose the run order. Documents now say so; no code change. |
| 9 | B: "Other location" for rule 1 is still in location-code order | low | True; FR-31 and EXPERIENCE.md define that list in location-code order. Rejected. |
| 10 | B: every "Other location" for rule 1 is now another recommendation's target | low | True on the sample data; choosing one outdates that recommendation (`filled`), as before for any targeted location. Rejected; open point in the session log. |
| 11 | B: "one definition of a column" is two derivations held by a test | low | True for the cell layout; the source choice is shared. patch → AD-1 reworded. |
| 12 | B: Before/after has no measure of what the new rule is for | low | True; a new measure is a feature outside this intent. Rejected; open point in the session log. |
| 13 | B: planning documents outside the diff describe the old rule | medium | True for EXPERIENCE.md, `epics.md` (FR-27, UX-DR32) and PRODUCT.md. patch → updated. The SVG mock-ups are left as drawn. |
| 14 | B: the partner skip was written as decided while it awaited confirmation | medium | True at the time. Superseded: Justas decided the partner protection on 2026-12-05 and the documents state that decision. |
| 15 | B: the spec's logs were empty and every task ticked before the e2e gate | low | True. patch → logs filled; the gate is run again on the final code. |
| 16 | B: assertions rest on the sample data; no rule test with a Walk Path aisle; no e2e check of the new reason text | low | Partly true. patch → `test_fr24_walk_path_aisle_counts_its_columns_in_walk_path_order`. The reason text is covered in `frontend/tests/copy.test.ts`; no e2e added. |
| 17 | e2e gate: UJ-1 failed in all four browsers at step 9 | high | Every empty location of aisle A is a recommendation's target after the fill, so the test found no free one. patch → the test takes the target of the last open recommendation. |

## Design Notes

- **Column.** For an aisle whose layout source is `columns` or `code`: the index of the location's (section, position) among the aisle's distinct pairs, in the wall's section and position order. For a `walk_path` aisle: the index within its level in Walk Path order. This equals, for every location, the widths of the earlier runs plus the cell's `column` in `build_layout`; a test holds the two together.
- **Order of empty best locations:** column, then aisle (`str`), then level (`level_key` over the import), then code.
- **Fast movers in best locations:** sorted by highest column first, then most picks, then part number; walk the remaining empty locations in order and stop at the first one whose column is not lower than the next part's column.
- **Cost.** `apply_all` calls `StepFold.replay()` after every applied step and revalidates each time. Compute the columns once per fold and only when first asked for, and share them between the fold's copies; never per replay or per recommendation.
- **Run order (changed 2026-12-04 after the first build):** the first build filled with medium movers before rules 2 and 3; on the sample data (aisle A and level 1 best) that took all 144 empty best locations and rule 3 fell from 19 moves to 0 in round 1. The fill now runs last in `run`.
- **Superseded 2026-12-05 by the partner protection in the frozen block** (the fill takes no part that is in a pick group). The fill and rule 3's partners (added 2026-12-04 after the second build): on the sample data 11 of round 1's 21 rule 3 moves had a partner that the fill then took out of the aisle the mover was sent to. The fill therefore also skips the partner of a rule 3 move of the run. This follows the reason for running the fill last (rule 3 keeps its moves) and FR-26's own rule that a pick group waits when its partner has a recommendation; the frozen block names only the part rule 3 handled, so Justas confirms this reading in the session log.
- **Purpose of a rule 1 move** is derived in the view and never stored: a medium part fills an empty best location; a fast part whose from-location is best now moves closer to column 1; any other fast part moves into a best location (the reason line stays as it is today). Rule 2 reasons carry no purpose.
- **Reason line:** the purpose follows the picks, after " · ": "… (24 or more) · closer to column 1" and "… (6–23) · fills an empty best location".

## Verification

**Commands:**
- `npm run lint:py && uv run --directory backend --locked ruff format --check && npm run lint:imports` -- expected: clean
- `npm test` -- expected: all pass
- `npm run lint && npm run typecheck && npm run trace` -- expected: clean
- `npm run e2e` -- expected: 0 failed, 0 flaky, 0 skipped in four browsers. The orchestrating session runs this gate, not the build agent, which starts no server on port 3000 or 8000 (`AGENTS.md`); the build agent adjusts the e2e specs from reading them.
