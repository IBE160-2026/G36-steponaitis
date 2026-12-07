---
title: 'Manual move dialog details (epic-4 retro item 32)'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
baseline_commit: 'd860f5b815fedb3e7c4a7c5d5c21bed06c8c8e43'
route: 'dispatch'
review_loop_iteration: 1
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-4 retro R8 (action item `epic-4-retro-item-32-fix-manual-move-dialog-details-single-re`) found five small defects in the Manual move dialog:
1. A move refused by the server (409 `command_rejected`) shows its sentence twice: as a toast behind the modal and inline under the To field from the refetched preview.
2. A `busy` outcome leaves `sentWith` set, so the dialog can keep showing a stale "sent" preview.
3. The code sent on confirm is recomputed from the field (`target`) instead of the code the shown preview checked.
4. The `moves_combined` toast leaves out the part number.
5. A virtual location typed in another case (`flskrs`) gets "flskrs is not in the Locations file." instead of the virtual-location refusal.

**Approach:** Fix all five in one change.

Decisions (Justas, 2026-12-07):
- All five fixes go in one change.
- **Inline only, for Move.** A Move sent from the dialog gives no toast for a `command_rejected` refusal. The dialog stays open and shows the refetched preview's refusal under the field, next to Move. If the plan changed meanwhile, the inline sentence is the current one, not the 409's. If the refetched preview is allowed, nothing repeats the 409. Other errors (500, plan not found, 422 and the other 4xx) keep their toasts, and so do commands sent from anywhere else.
- **Swap and Put together keep their refusal toast** (Justas, 2026-12-07, after review): the server refuses them for reasons the move preview never shows (a back part left the to-location, the target is now empty, a part chosen twice), so a quiet refusal would show nowhere. The dialog stays open on the refetched preview, as for Move.

## Boundaries & Constraints

**Always:** The command flow (`frontend/lib/commands/client.ts`) still drops the command, refetches and clears `pending` on a rejection; only the toast is optional, per send. Only the dialog's Move send is quiet; its Swap and Put together sends toast a refusal as before. Toast text stays final English (UX-DR56).

**Never:** No change to how other callers of `send`/`sendWithEvents` are notified. No change to drag commands' own refusals (`drag._refusal`). No new server error code.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Refused from the dialog | Move pressed, server answers 409 `command_rejected` | no toast; dialog open; inline refusal from the refetched preview; Move disabled with it |
| Swap / Put together refused | the dialog's Swap or Put together gets 409 `command_rejected` | toast as today; dialog open on the refetched preview |
| Refused elsewhere | any other caller gets 409 `command_rejected` | toast as today |
| Busy | `sendWithEvents` returns `busy` | `sentWith` is back to what it was before the press |
| Confirm | allowed preview shown | the command's `to` is the code that preview checked |
| Combined | `moves_combined` event for part 0100 | toast `Combined into one move: 0100 G-14-04-02 → A-02-01-01 (Manual).` (also the single-move drag toast, which reuses `moveToast`) |
| Virtual, other case | to `flskrs`, virtual `FLSKRS` | refusal `FLSKRS is a virtual location, not a shelf.` in the preview and the command |

</frozen-after-approval>

## Code Map

- `frontend/lib/commands/client.ts:149-205,276-288` -- `sendWithEvents(planId, body)` and `reject()`; `reject` calls `this.effects.notify(error.message)` for every 4xx except plan_not_found and 500. Add an optional per-send option (e.g. `{ quietRejection?: boolean }`) that skips that notify only when `error.code === "command_rejected"`; thread it through `sendWithEvents` → `reject`.
- `frontend/lib/commands/react.tsx:72-86` -- `PlanCommands.sendWithEvents(body)`; pass the option through.
- `frontend/components/common/manual-move-dialog.tsx`:
  - `send()` (~406-421): call with the quiet option for Move only (`manual_move`), not for Swap/Put together; on `busy`, restore the `sentWith` from before the press. The comment at ~419 ("The flow already toasted") must change.
  - `target` (~366) vs the preview key `locationCode(codes, debounced)` (~367): send the previewed code. They are equal while `settled`, so this is structural: one variable for "the code the shown preview checked", used by the preview and by `confirm`, Swap and Put together.
  - `moveToast` (~125-133): the `moves_combined` case names `event.part`.
- `backend/swp/domain/planning.py` `_refusal` (~870-885): match `to_location` against `data.virtual_locations` ignoring case and name the virtual code as the file has it. `check_manual_move` serves the command and the preview.
- Tests:
  - `frontend/tests/commands.test.tsx` (helpers `h.effects.notify`, `envelope(409, "command_rejected", …)` ~410-441): a quiet send toasts nothing for `command_rejected` but still toasts another 4xx.
  - `frontend/tests/manual-move.test.tsx:241` and `frontend/tests/drag.test.tsx:161`: the combined-toast expectations.
  - `backend/tests/domain/test_manual_move.py` `test_fr33_refusals_agree_in_command_and_preview`: add `("9300", "B-01-03-02", "flskrs", "FLSKRS is a virtual location, not a shelf.")`.
  - `frontend/e2e/manual-move.spec.ts` `uj1 ad12 a move rejected after an allowed preview…` (~381): it asserts the 409 toast today; change it to no toast (`toHaveCount(0)`), keeping the inline refusal and disabled Move.
- Docs: `epics.md:1112` and `EXPERIENCE.md` (the "Combined into one move" example and the Manual move dialog row, line 153) — the new toast text, and dialog refusals shown inline only.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/lib/commands/client.ts`, `react.tsx` -- the per-send quiet-rejection option.
- [x] `frontend/components/common/manual-move-dialog.tsx` -- quiet sends, busy restore, previewed code, combined toast.
- [x] `backend/swp/domain/planning.py` -- case-insensitive virtual match.
- [x] Tests listed in the Code Map, one per matrix row; the e2e update.
- [x] `epics.md`, `EXPERIENCE.md` -- the toast text and the inline-only rule.

**Acceptance Criteria:**
- Given the dialog open with an allowed preview, when the server rejects the move, then no toast appears, the dialog shows the refetched refusal inline, and the plan flow is not left pending.
- Given any other screen's command rejected, then its toast shows as before.

## Implementation Notes

- Pass 1 was reverted after review (loop 1, Swap/Put together refusals). Loop 1 rebuilt it from the pass-1 diff plus the amended decisions.
- Built:
  - `SendOptions.quietRejection` (`boolean | (() => boolean)`, read when the refusal arrives) on `sendWithEvents` only.
  - The dialog's `sendShown` passes "still mounted" for `manual_move` and `false` for Swap/Put together. A `busy` result restores the sent preview with compare-and-set.
  - `previewTarget` gives one target code.
  - The combined toast names the part.
  - Server: the exact virtual match as before, then a case-insensitive virtual match only for codes not in the Locations file.
- Pass-2 patches: the real-shelf/virtual-case collision (a regression found in review), quietness decided at rejection time, the command asserted in the virtual tests, docs (`epics.md`, `EXPERIENCE.md`, `epic-4-context.md`), and `send` without options.
- Checks:
  - pytest 1570 passed, 2 skipped;
  - ruff, format, import-linter and trace clean;
  - Vitest 974 passed; tsc and ESLint clean;
  - `npm run e2e -- manual-move drag` in chromium, firefox, msedge and webkit: 56 passed (0 failed, flaky, skipped).
  - The full e2e suite was not rerun.

## Spec Change Log

- **Loop 1 (review pass 1, finding 1, intent_gap).** Swap and Put together refusals come from `drag._refusal`, which the move preview never mirrors, so the inline-only rule left them shown nowhere. Amended: the frozen decisions, Boundaries and matrix (Swap/Put together keep their toast; only Move is quiet) and the Code Map line for `send()`. Avoids: a refused Swap or Put together giving no feedback at all. Code reverted to the baseline; pass-1 diff kept at `/private/tmp/claude-501/s/916826333983/scratchpad/item32-pass1.diff` for reference only.
  - KEEP, which worked in pass 1 and must survive:
    - `SendOptions { quietRejection?: boolean }` on `CommandClient.send`/`sendWithEvents`, threaded to `reject()`, skipping `notify` only for `command_rejected`, plus `PlanCommands` in `react.tsx` passing it through.
    - The three `commands.test.tsx` tests (quiet refusal: no notify but refetch and pending cleared; quiet send still toasts 422 and plan not found; a non-quiet refusal still toasts).
    - `previewTarget(codes, to, debounced)` giving one `target` for the preview and every send.
    - `sendShown` with the sent-preview ref, and its `manual-move.test.tsx` unit tests.
    - The combined-toast text, with the part, in `moveToast` and its two test expectations.
    - The backend case-insensitive virtual match with the `flskrs` test row.
    - The e2e change in `uj1 ad12 a move rejected…` (no toast, checked after the inline refusal is visible).
    - The `epics.md` and `EXPERIENCE.md` wording.
  - ALSO apply the pass-1 low findings:
    - On `busy`, restore only if the sent preview is still the one this press set (compare-and-set).
    - The virtual match prefers an exact match, then a case-insensitive one.
    - The `epics.md` criterion says "its refusal, if any", as `EXPERIENCE.md` does, and that Swap/Put together toast.
    - `epic-4-context.md:85` gets the new combined-toast text.
    - `sprint-status.yaml` item `epic-4-retro-item-32-…` is set to `done`.
    - The test that only checks `previewTarget` is named for that.
    - A comment at the e2e no-toast checks says they rely on `notify` firing before the refetch.
    - A unit test that a Swap/Put together send from the dialog is not quiet.

## Review Triage Log

Pass 1. Three layers: blind hunter (floor 6, 10 findings), edge-case hunter (6), verification gap (no gaps).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 1 | blind + edge | Swap and Put together refusals come from `drag._refusal` (back part gone, target empty, chosen twice, both ways), which the move preview never gives; with `quietRejection` they show nowhere (no toast, no inline line) | medium | **intent_gap**: the frozen Boundaries put Swap/Put together under inline-only. Asked Justas. |
| 2 | blind + edge | A refused Move whose refetched preview is allowed gives no feedback | rejected | Accepted in the frozen decision ("If the refetched preview is allowed, nothing repeats the 409"). |
| 3 | blind | `busy` restore can write back a stale preview if the first send settles in between | low | patch on re-derive: restore only if the sent preview is still the one this press set (compare-and-set). |
| 4 | edge | `sendWithEvents` throwing leaves the sent preview set | rejected | Pre-existing (the old code set it before awaiting too); the client's flow would be stuck pending as well. |
| 5 | edge + blind | Real shelf codes / from-location in another case, or with spaces, are still case-sensitive on the server; drag's virtual check stays exact | low, rejected | API-only: the dialog normalises Locations codes (`locationCode`) and trims; drag is out of scope (Never). |
| 6 | edge | Two virtual codes differing only in case: the refusal may name the other one | low | patch on re-derive: prefer an exact match, then the case-insensitive one. |
| 7 | blind | epics.md's new criterion says the refetched preview always shows a refusal; EXPERIENCE.md says "if any" | low | patch on re-derive: align epics.md with EXPERIENCE.md. |
| 8 | blind | `sprint-status.yaml` item still open; `epic-4-context.md:85` has the old combined-toast text | low | patch on re-derive. |
| 9 | blind | `fr33_retro32_confirm_sends_the_code_the_preview_checked` only tests `previewTarget` | low | patch on re-derive: name it for what it checks. |
| 10 | blind | e2e no-toast checks rely on `notify` running before the refetch | low | patch on re-derive: a comment at the check. |

Pass 2 (after loop 1). Three layers: blind hunter (floor 6, 10 findings), edge-case hunter (4), verification gap (no gaps).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 11 | blind | The case-insensitive virtual match runs before the Locations check: a Transactions code like `a-01-01-01` (virtual, `import_.py:541`) makes the real shelf `A-01-01-01` refused as virtual | medium | patch: the case-insensitive virtual match applies only to codes not in `data.locations`, plus a collision test (preview and command). |
| 12 | edge | Dialog closed (Esc) while a quiet Move is in flight: a 409 then shows nowhere | medium | patch: quietness decided at rejection time (`quietRejection` may be a function; the dialog passes "still mounted"). |
| 13 | blind | The exact-code virtual test checks only the preview | low | patch: also the command. |
| 14 | blind | The case-insensitive virtual rule is not in the docs; `epics.md`'s "its refusal" is ambiguous; `epic-4-context.md` lacks the item-32 refusal rule | low | patch: a few words in `epics.md`, `EXPERIENCE.md`, `epic-4-context.md`. |
| 15 | blind | `SendOptions` added to `send` with no caller | low | patch: keep it on `sendWithEvents` only. |
| 16 | edge | A refetch that drops the chosen From gives an allowed preview and no feedback | rejected | carried #2: accepted in the frozen decision. |
| 17 | edge | To edited while the quiet Move is pending: the sent target's refusal is not shown | low, rejected | The planner replaced the value; the dialog shows the preview of what is in the field. |
| 18 | edge | Shelf/from codes in another case stay exact on the server | rejected | carried #5: API-only. |
| 19 | blind | No test of the body `confirm`/`onSwap`/`onPutTogether` send; the Swap-toast row is tested by composition only | low, rejected | The sent code equals the previewed one whenever Move is enabled (unobservable); the toast is the client's tested default (`commands.test.tsx`) and the dialog passes `false`. A DOM render test is not a direct correction. |
| 20 | blind | `sprint-status.yaml` set to `done` before the gate | false | It lands in the same commit, after the four-browser gate passed (56/56). |
| 21 | blind | One busy test uses a preview pair the dialog cannot produce | low, rejected | The compare-and-set rule it pins is real; the reachable case is covered by the idle half of the same test. |

## Verification

**Commands:**
- `uv run --directory backend --locked pytest` -- all pass
- `npm run lint:py && uv run --directory backend --locked ruff format --check && npm run lint:imports && npm run trace` -- clean
- `npm run test:web && npm run typecheck && npm run lint` -- clean
- `npm run e2e -- manual-move` (all four browsers) -- run by the orchestrating session only; the implementer starts no server on ports 3000/8000.
