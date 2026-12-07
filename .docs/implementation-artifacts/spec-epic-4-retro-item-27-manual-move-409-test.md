---
title: 'Manual move dialog after a 409 (epic-4 retro item 27)'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-4 retro R2/R3 (action item `epic-4-retro-item-27-make-the-manual-mov…`): the Manual move dialog froze its From choices when it opened, so after a 409 `command_rejected` the refetched part never reached the From select and the dialog stayed on "{part} has no stock at {from}". Nothing tested the dialog's 409 path after an allowed preview. The code half was fixed in Story 10.3 (`1cb1cf9`): `ManualMoveForm` computes `fromChoices(detail)` on every render and falls back to the first choice when the chosen one is gone (`frontend/components/common/manual-move-dialog.tsx:342-346`). The Playwright test is still missing.

**Approach:** Add one e2e test to `frontend/e2e/manual-move.spec.ts`. Open the dialog for a part with one location and enter an empty target, so the preview is allowed. Another writer then moves the part to that target through the API. The page's first move command is answered with a 409 `command_rejected` ("{part} has no stock at {from}.", the sentence the server gives for this state). The test checks:
- the toast shows that sentence;
- the dialog stays open and now shows From the target, the refreshed refusal "This is the from-location. Choose another.", and a disabled Move;
- the old "no stock" sentence is gone from the dialog.

No app code changes unless the test exposes a defect.

Decisions:
- The 409 is fulfilled by `page.route` (as the retro asks: "answers the first move command with a 409"). A real stale command would get `plan_changed` first (FR-41, Story 15.1), so the route keeps the test on the `command_rejected` path. The server state behind it is real: the other writer's move goes through `POST /api/plans/{id}/commands`.
- Assert that the allowed preview is shown and Move is enabled before pressing Move, so the refusal is shown to come from the refetch.

</frozen-after-approval>

## Implementation Notes

- Test only: `frontend/e2e/manual-move.spec.ts` `uj1 ad12 a move rejected after an allowed preview shows the refreshed part`; `postCommand` imported from `support/plan-api`. No app code change.
- The refusal text also sits in the Move button's tooltip, so the visible check takes `.first()` and the tooltip is checked as Move's accessible description.
- Proven: with the old `const [choices] = useState(() => fromChoices(detail))` the test fails (From never becomes the target); with the current code it passes.
- Prettier is not used by the project (no config or script); a default-width run reformatted the whole file and was reverted.
- Checks: tsc and ESLint clean; `npm run e2e -- manual-move` in chromium, firefox, msedge and webkit 32 passed (0 failed, flaky, skipped). The full e2e suite was not rerun.

## Review Triage Log

Blind hunter only (oneshot; floor 2, 8 findings).

- The select branch and the fallback are untested — low, rejected: the fallback (`choices.includes(chosen) ? chosen : choices[0]`) is exercised. The chosen code disappears and From falls back to the target. Only the `<select>` markup is unexercised, and a second multi-location scenario is more than a direct correction.
- The 409 is mocked and its sentence copied by hand — rejected: the frozen spec decides on `page.route`, because a real stale command gets `plan_changed` first (FR-41).
- Nothing shows the dialog is usable after the 409 (`sentWith` stuck) — false: a stuck `sentWith` keeps the old allowed preview, so the refusal and the disabled Move would not show and the test would fail. Focus and a follow-up move: low, rejected (not a direct correction).
- The part panel is not checked — low → patched: the target chip in the panel behind the dialog.
- The header comment is out of date — low → patched.
- The refusal sentence is duplicated — low → patched: `IS_FROM` constant.
- The option list is not checked as closed after Escape — low → patched (`toHaveCount(0)`). The helper refactor was rejected as not a direct correction.
- `sprint-status.yaml` item still open — low → patched (`done`).

