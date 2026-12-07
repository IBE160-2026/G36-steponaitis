---
title: 'Refuse a manual move of a part not in the plan (epic-4 retro item 30)'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-4 retro R6 (action item `epic-4-retro-item-30-refuse-manual_move-…`): `planning._refusal`, the one check behind the `manual_move` command and the move preview, checks stock but not whether the part is in the plan. A `manual_move` or preview for a part the plan does not list is refused only as "{part} has no stock at {from}.". The part panel answers 404 "No part {part} in this plan." and `set_keep` refuses with the same sentence. Since Story 2.1 every Inventory part has an analysis entry (`classify.classify_parts`), and Part Description is a required cell. So `listed_parts` is exactly the Inventory parts (`data.parts`), and only an unknown part number, sent through the API, reaches this path.

**Approach:** The first rule in `planning._refusal` refuses a part not in `data.parts` with "No part {part} in this plan.", the sentence `keep.set_keep` uses. The command (409 `command_rejected`) and the preview (200, `allowed: false`) both get it, because they share `check_manual_move`. Drag commands are unchanged: they keep their own first check (`drag._refusal`), which still answers first.

Decisions:
- Check `data.parts` rather than `listed_parts(data, analysis)`. The two sets are equal for every valid import, and `data.parts` keeps `check_manual_move` free of `analysis`, so the analysis does not have to be threaded through the drag and recommendation callers.
- Hoist the sentence to one shared constant or function used by both `keep` and `planning`, so the wording has one source.
- Tests: a domain test for the refusal (unknown part, the rule ordered before the to-location checks), plus an API test for both the command (409) and the preview (200, `allowed: false`, the same sentence).

</frozen-after-approval>

## Implementation Notes

- `planning._refusal`: first rule `part not in data.parts` → `not_in_plan(part)` ("No part {part} in this plan."). `not_in_plan` sits beside `listed_parts` and is used by `keep.set_keep` and `views/parts.build_part_detail` too, so the sentence has one source.
- Changed order: an unknown part is now reported before a blank to-location or a move to its own from-location. The two order rows in `test_fr33_refusals_agree_in_command_and_preview` now expect the new sentence for `NOPE`, and two `9300` rows keep the old order for a listed part.
- Tests: the domain refusal rows; `test_fr33_plan_parts_are_the_listed_parts` pins `listed_parts` == `data.parts` on the answer key; `test_fr33_unlisted_part_is_409_with_preview_sentence` (a real source and an empty target, 409 and the preview with `target: empty`). Without the rule the 4 new cases fail.
- No frontend change: the dialog shows the server's sentence as sent.
- Checks: pytest 1567 passed, 2 skipped; ruff, format, import-linter and trace clean.

## Review Triage Log

Blind hunter only (oneshot; floor 3, 5 findings).

- Drag commands still say "has no stock at" for an unknown part — low, deferred: real but API-only, and the frozen intent keeps drag unchanged. Logged in `deferred-work.md` with the fix.
- The API test used an unknown to-location (`ZZ-99`), so it never hit the reported case — low → patched: a valid empty target and a `target` assertion.
- `no_part` is easily confused with `drag.NO_PART` — low → patched: renamed `not_in_plan`.
- `data.parts` versus `listed_parts`: the tie is untested — low → patched: `test_fr33_plan_parts_are_the_listed_parts`.
- The helper's docstring lists its callers and sits in the manual-move section — low → patched: moved beside `listed_parts` and states its meaning.

