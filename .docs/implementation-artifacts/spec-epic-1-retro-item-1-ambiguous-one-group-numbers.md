---
title: 'Ambiguous one-group numbers in the import (epic-1 retro item 1)'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
baseline_commit: '1bd03aeeb2fac2f2e769ef3e98824f278dac0ae5'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A number cell given as text with one three-digit group after a `,` or `.` (`"1,234"`, `"1.500"`, `"-12,000"`) is read as a decimal (1.234, 1.5, -12), because `,` is also an accepted decimal mark (AD-8). A Quantity of one thousand two hundred thirty-four typed or exported as `"1,234"` is stored as 1.234 with no error (epic-1 retro R1, Q3, action item `epic-1-retro-item-1-reject-ambiguous-one-group-numbers-like`). Story 1.5 kept the decimal reading on purpose; the retro asks to either reject it or record it in AD-8.

**Approach:** Reject the ambiguous form. A text number that is an optional `-`, one to three digits not starting with `0`, then one `,` or `.` and exactly three digits is a cell error asking for an unambiguous form. A leading `0` (`"0,125"`) stays a decimal, since it can't be a thousands group. A real decimal with three decimals is then given as a numeric cell or with a trailing zero (`1,2340`).

Decisions:
- 2026-12-07, Justas: reject (not keep the decimal reading). This settles retro Q3 and replaces Story 1.5's decision that `"1,234"` is 1.234.

## Boundaries & Constraints

**Always:** Only text cells change. Numeric `.xlsx` cells (`int`, `Decimal`) keep their value whatever the cell's display format. Every rejection is an FR-4 cell error with file, row, column and value, collected with all other errors. AD-8's Numbers bullet states the rule as built.

**Never:** No change to identifiers, dates, the readers, the CSV delimiter rule or the error envelope. No edit to `data/sample/` or `data/answer-key/`. No locale setting or per-file decimal-mark detection.

## I/O & Edge-Case Matrix

| Scenario | Input (text cell) | Expected |
|----------|-------------------|----------|
| Ambiguous comma | `"1,234"`, `"-1,234"`, `"12,500"`, `"999,000"` | error `is ambiguous: use no thousands separator, or fewer or more than three decimals` |
| Ambiguous dot | `"1.500"`, `"100.000"` | same error |
| Leading zero is a decimal | `"0,125"`, `"0.500"`, `"-0,250"` | 0.125, 0.5, -0.25 |
| Not three decimals | `"2,5"`, `"1,23"`, `"1,2345"`, `"1234,567"` | 2.5, 1.23, 1.2345, 1234.567 |
| Plain and numeric cells | `"10"`, `" 7 "`, `Decimal("1.234")`, `1234` | 10, 7, 1.234, 1234 |
| Several groups (unchanged) | `"1,234.5"`, `"1 234"`, `"1.234,5"`, `"1,234,567"` | `uses a thousands separator` |

</frozen-after-approval>

## Code Map

- `backend/swp/domain/import_.py:120-121` -- `_PLAIN_NUMBER` and `_THOUSANDS`; `_parse_number` (154-169) tests plain before thousands, which is why `"1,234"` is a decimal. Add an ambiguous-form check between the two for text only.
- `backend/tests/domain/test_import_checks.py:183-202` -- `test_fr4_thousands_separator_rejected` and `test_fr4_numbers_accepted` (the `("1,234", Decimal("1.234"))` case pins the old reading). Helpers `_quantity`, `_walk_path`, `_messages` at 42-51.
- `.docs/planning-artifacts/architecture/architecture-Project-2026-11-16/ARCHITECTURE-SPINE.md:174` -- AD-8 Numbers bullet.
- `.docs/planning-artifacts/architecture/architecture-Project-2026-11-16/.memlog.md` -- append a dated decision line.
- `.docs/implementation-artifacts/spec-1-5-read-the-files-and-check-their-columns-and-values.md:136,151` -- the historical decision; leave as is (done spec).
- `frontend/` -- no change: the error text is rendered as the server sends it.

## Tasks & Acceptance

**Execution:**
- [x] `backend/swp/domain/import_.py` -- add `_AMBIGUOUS_GROUP = re.compile(r"-?[1-9]\d{0,2}[.,]\d{3}")` and raise `_BadValue` with the matrix message before the plain-number branch -- the ambiguous form is a subset of the plain form.
- [x] `backend/tests/domain/test_import_checks.py` -- replace the `"1,234"` accepted case; add `test_fr4_ambiguous_one_group_number_rejected` (Quantity and Walk Path, comma and dot, negative) and accepted cases for the leading-zero and non-three-decimal rows.
- [x] `ARCHITECTURE-SPINE.md` AD-8 and `.memlog.md` -- state the rule and the decision date.

**Acceptance Criteria:**
- Given an Inventory file whose Quantity is the text `"1,234"`, when the plan is created, then the import fails with `Inventory.xlsx · row 2 · column Quantity: “1,234” is ambiguous: …` and nothing is saved.
- Given the demo files from `data/sample/`, when the plan is created, then it imports as before.

## Implementation Notes

- The check runs after `strip()`, so `" 1,234 "` is rejected too. Its message is reached before the Quantity `≥ 0` check, so `"-1,234"` reports ambiguity, not negativity.
- Beyond the domain tests, `test_fr4_ambiguous_one_group_quantity_saves_nothing` in `backend/tests/app/test_create_plan.py` covers the first acceptance criterion end to end (text cell in a real `Inventory.xlsx`, 422 `import_invalid`, nothing saved); `test_fr1_sample_import_creates_plan` covers the second.
- Review patches: lead digit `[^\D0]` so Unicode digits (`"１,234"`) can't bypass the check (a non-ASCII zero such as `"٠,125"` is rejected too, accepted as negligible); tests merged and parametrized over both columns, `-12,000` and padded/NBSP values pinned; `sprint-status.yaml` item set to `done`; `epics.md:171,570` state the rule. Full checks: pytest 1560 passed, 2 skipped; ruff, format, import-linter and trace clean. No frontend change, so Vitest and e2e not run.

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 4, 9 findings), edge-case hunter (2), verification gap (none).

| # | Source | Finding | Verdict | Evidence / route |
|---|--------|---------|---------|------------------|
| 1 | blind + edge | ASCII `[1-9]` next to Unicode `\d`: `"１,234"`, `"١,234"` skip the check and become 1.234 | low | Reproduced with `_parse_number`. Direct regex correction → patch (`[^\D0]`). |
| 2 | edge | CSV has no numeric cells, so a three-decimal CSV value has no remedy | false | The trailing-zero form (`12,3750`) works in CSV and AD-8 names it; the message says "more than three decimals". |
| 3 | blind | CSV path untested; Norwegian 3-decimal Walk Path exports now fail | false | The rule runs on every text cell whatever the reader; `test_import_readers.py:109` pins CSV text pass-through. Rejecting such values is the decided behaviour. |
| 4 | blind | `sprint-status.yaml` action item stays `open` | low | Real tracker drift → patch (`status: done`). |
| 5 | blind | `epics.md:171` (AD-8 summary) and `:570` (Story 1.5 FR-4) don't mention the ambiguous form | low | Item 2 updated `:570` the same way → patch. |
| 6 | blind | Error message lacks the trailing-zero example | rejected | Message text is fixed in the frozen matrix; changing it edits this spec. |
| 7 | blind | Negative-number test duplicates the rejected test; `-12,000` untested | low | → patch: merge into one parametrize, add `-12,000`. |
| 8 | blind | Walk-path accepted test repeats `test_fr4_numbers_accepted` cases | low | DRY convention → patch: parametrize over the column. |
| 9 | blind | Padded `" 1,234 "` / NBSP not pinned by a test | low | Behaviour verified correct; unpinned → patch. |
| 10 | blind | Spec file untracked, not in the diff | false | The spec is committed with the change at the end of the build. |

## Verification

**Commands:**
- `uv run --directory backend --locked pytest` -- all pass
- `npm run lint:py && uv run --directory backend --locked ruff format --check && npm run lint:imports && npm run trace` -- clean
