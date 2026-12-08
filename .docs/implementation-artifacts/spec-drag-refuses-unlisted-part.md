---
title: 'Drag commands refuse an unlisted part as "not in this plan"'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '9f6e79351839880b2a5d1f28ffb2bf0ee776acde'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The drag commands (`move_parts`, `put_together`, `swap`) refuse a part number the plan does not hold with "{part} has no stock at {location}.". `manual_move` says "No part {part} in this plan." for the same part (epic-4 retro item 30). So one part gets two different sentences depending on the command. Only a direct API call can hit this; the wall sends only parts it shows. See `deferred-work.md` (source `spec-epic-4-retro-item-30-refuse-unlisted-part.md`).

**Approach:** In `drag._refusal` (`backend/swp/domain/drag.py`), just before the stock loop, return `not_in_plan(part)` (`swp.domain.planning`) for the first part, moved or moved back, that is not in `data.parts`. Cover it in `backend/tests/domain/test_drag.py`:
- The "unknown part" row now expects "No part NOPE in this plan.".
- New rows cover an unknown back part, and an unknown part listed after a part with no stock, which keeps the parts' order.

All earlier rules (no part, from == to, unknown or virtual locations, twice, both ways) keep their order and their sentences.

</frozen-after-approval>

## Implementation Notes

- `backend/swp/domain/drag.py`: `_refusal` returns `not_in_plan` for the first part of `(*parts, *back)` not in `data.parts`, right before the stock loop; the comment points to `planning._refusal` for why `data.parts` equals the listed parts.
- `backend/tests/domain/test_drag.py`: the "unknown part" row now expects "No part NOPE in this plan."; new rows for an unknown back part (swap), an unknown part after one with no stock (the unknown-part rule beats the stock rule for every part), two unknown parts (the first is named) and `put_together`.
- `deferred-work.md`: the entry from item 30 is marked resolved.
- Checks: ruff, ruff format, import-linter (5 kept), `npm run test:py` 1578 passed, 2 skipped (before the review rows; the drag tests then 45 passed), trace OK. No frontend change, so Vitest and e2e were not run.

## Review Triage Log

Blind hunter only (floor 2, 9 findings).

| # | Finding | Verdict | Route |
|---|---------|---------|-------|
| 1 | With several problems at once (unknown part and unknown location, or a part chosen twice), drag names the location or "chosen twice" first, while `manual_move` checks the part first | low, rejected | API-only and needs two errors in one request; the approved intent keeps the earlier rules' order. |
| 2 | `put_together` has no unknown-part row | low | patch: row added. |
| 3 | No API-level test | low, rejected | The API turns every `command_rejected` into the same 409 body, already tested in `test_drag_api.py`; the sentence is a domain rule. |
| 4 | The row "after one with no stock" shows the unknown-part rule beating the stock rule, not list order; two unknown parts and an unknown back part plus part are untested | low | patch: the note says what the row shows; a two-unknown-parts row added. The moved-before-back order follows from `(*parts, *back)`. |
| 5 | The deferred item is not marked resolved | low | patch: `resolved:` line added. |
| 6 | Spec 12.1's refusal table still shows the old sentence | low, rejected | A done spec is a record; the resolved line names the drift. |
| 7 | An empty part number gives "No part  in this plan." | low, rejected | It gave " has no stock at X." before; `manual_move` gives the same new sentence; API-only. |
| 8 | The comment does not say why `data.parts` equals the listed parts | low | patch: points to `planning._refusal`. |
| 9 | The spec is unfinished | false | The spec is finished after review, as the workflow says. |
