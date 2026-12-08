---
title: 'Make the toast Undo safe (epic-7 retro item 60)'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '13d75ff316cf409917b399bb55beff7350ae6a37'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-7 retro R2 and R3 (action item `epic-7-retro-item-60-make-the-toast-undo-safe-handle-the-busy`, `.docs/implementation-artifacts/epic-7-retro-2026-11-23.md:144-153`) are both still present (checked 2026-12-08):
1. **R2:** a move toast's **Undo** clicked while another command is saving does nothing.
   - `sendUndo` (`frontend/lib/commands/undo.ts:34-45`) ignores the `busy` outcome, and the command client returns `busy` with no notice (`client.ts:166`).
   - The toast closes in `finally` whatever happens (`components/common/toast.tsx:80-86`).
   - The header, panel and launcher Undo controls are disabled while saving. The toast action is not, so the planner loses the Undo without a word.
2. **R3:** after a Run started from the Recommendations page, the earlier move toast and its **Undo** stay on screen. The page's `run()` only announces and never toasts. Clicking that Undo undoes the move and outdates every recommendation of the new run, under a toast that does not say so. That breaks the EXPERIENCE toast rule: Undo shows only when Undo last move would reverse exactly what the toast reports.

**Approach:**
1. `sendUndo` handles `busy`. **Decision (Justas, 2026-12-08):** nothing is sent, and the planner gets a toast with a new sentence from `lib/copy` that says plainly nothing was undone: "Undo did not run: the last change is still saving. Try again." Every caller shares the change: toast actions, the header, the panel, the launcher and category moves.
2. A confirmed Run from the page closes the toast that is showing, so no earlier Undo or View action outlives the run. A dropped or busy run leaves the toast as it is.

## Boundaries & Constraints

**Always:** Copy is final English from `frontend/lib/copy` (UX-DR56). The toaster keeps one toast at a time (`showToast` replaces). `sendUndo` still returns the `SendResult` unchanged.

**Never:** No backend change and no new command, event or error code. No change to the command client's `busy` rule, to the launcher's Run (it already toasts, which replaces the move toast) or to which toasts offer Undo.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Toast Undo, idle | move toast Undo clicked, nothing saving | undo sent; "Undid move N." as today |
| Toast Undo, busy | clicked while another command is pending | nothing sent; toast "Undo did not run: the last change is still saving. Try again." |
| Header/panel Undo, busy race | `sendUndo` returns `busy` | same as the row above |
| Undo dropped | `sendUndo` result `dropped` | as today (the command flow's own toast or none) |
| Page Run confirmed | a move toast with Undo is showing; Run → `confirmed` | the toast closes |
| Page Run dropped or busy | same toast; Run not confirmed | the toast stays |
| Launcher Run | as today | its run toast replaces the move toast (unchanged) |

</frozen-after-approval>

## Code Map

- `frontend/lib/commands/undo.ts`:
  - `sendUndo` (34-45): add the `busy` branch.
  - `moveUndoAction` (61-69) builds the toast action.
  - Callers: `lib/commands/apply.ts:33`, `modules/locations/drag/drag-context.tsx:182`, `components/common/manual-move-dialog.tsx:473`, `modules/categories/use-category-moves.ts:123`, `components/common/undo-last-move.tsx:37`, `lib/launcher/index.ts:152`.
- `frontend/lib/commands/client.ts`: `SAVING_REASON` (46), and `busy` at 166.
- `frontend/components/common/toast.tsx`:
  - `showToast` (37-44): add an exported `dismissToast()` that calls `toast.dismiss()`.
  - `ToastBody`'s action `finally` (80-86) stays.
- `frontend/modules/recommendations/recommendations-page.tsx`:
  - The page takes an injectable `notify = showToast` (400, 418). Add `dismissToast = dismissToast` beside it, so tests can see it.
  - In `run()` (507-529), on `result.outcome === "confirmed"`, call it before the announcement.
- `frontend/lib/copy/index.ts`: the new sentence (`UNDO_BUSY` or similar), beside `UNDO_ACTION` and `undoneToast`.
- Tests:
  - `frontend/tests/undo-last-move.test.tsx` (`sendUndo` and `moveUndoAction` live there).
  - `frontend/tests/recommendations.test.tsx`: grep it for `showsRunStopped` and the run tests that inject `onSend` and `notify`.
- Docs: `.docs/planning-artifacts/ux-designs/ux-Project-2026-11-11/EXPERIENCE.md`.
  - Toast row (163): a confirmed page Run closes the toast that is showing.
  - Undo done row (201): what a toast Undo does while a change is saving.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/lib/commands/undo.ts` (+ `lib/copy`): the `busy` branch.
- [x] `frontend/components/common/toast.tsx` and `modules/recommendations/recommendations-page.tsx`: close the toast after a confirmed page Run.
- [x] Tests: a Vitest for each matrix row, named `fr35_retro60_…`.
- [x] Docs: `EXPERIENCE.md`; set the `sprint-status.yaml` item to `done`.

**Acceptance Criteria:**
- Given each matrix row, then a test pins it.
- Given the existing undo and recommendations e2e specs, when they run in chromium, firefox, msedge and webkit, then they pass with 0 failed, flaky or skipped.

## Implementation Notes

- The page imports the toast helper as `dismissToast as dismissShownToast`: a destructured default `dismissToast = dismissToast` would read its own binding (TDZ).
- Vitest has no DOM, so `tests/recommendations.test.tsx` wraps the real `Button` in a pass-through `vi.mock` that records props; the run tests click the Run button through its recorded `onClick` with injected `onSend`, `notify` and `dismissToast` spies.
- Matrix coverage: rows 1-4 in `tests/undo-last-move.test.tsx` (`fr35_retro60_…`), rows 5-6 in `tests/recommendations.test.tsx`, row 7 in `tests/launcher.test.tsx` (the launcher Run toasts without an action, and `showToast` dismisses before it shows).

- Review patches (round 1): an e2e `uj1 fr35 retro60 a confirmed page run closes the move toast and its undo` in `recommendations-page.spec.ts` (Apply, toast Undo visible, page Run, Round 2, no Undo left); the busy sentence moved to the EXPERIENCE Toast row; one header sentence in `undo.ts`; a generic `dismissToast()` JSDoc.
- Checks: Vitest 1030 passed; tsc, ESLint and trace clean. `npm run e2e -- undo recommendations manual-move` before the patches: 48 passed. After the patches, `npm run e2e -- undo recommendations manual-move drag category-moves` in chromium, firefox, msedge and webkit: 92 passed (0 failed, flaky, skipped). The full e2e suite was not rerun; the backend was not touched, so pytest was not run.

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 6, 12 findings), edge-case hunter (7), verification gap (1 gap).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 1 | VG + blind | No test checks in the real app that a confirmed page Run closes the toast: the Vitest run tests inject a `dismissToast` spy, so a no-op default would ship green | medium | patch: an e2e step in `recommendations-page.spec.ts`: Apply, toast Undo visible, page Run, Undo gone. |
| 2 | blind | The busy sentence sits in the EXPERIENCE "Undo done" row (nothing was undone); the Toast row's "replaces it" is unclear | low | patch: move it to the Toast row; name what replaces what. |
| 3 | blind | `undo.ts` header says nothing of the busy path; `dismissToast()` JSDoc names one caller | low | patch: one sentence each. |
| 4 | blind + edge | "Try again" cannot work for the toast (its Undo is gone), and Undo last move may now reverse the newer move | low, rejected | The sentence is Justas's decision (frozen). A busy toast Undo needs a click inside one save window (rare); Undo last move's tooltip names the move it reverses. |
| 5 | blind + edge | The pending change's own toast (or a confirmed page Run) replaces `UNDO_BUSY` almost at once | low, rejected | One toast at a time is the toaster's rule; the toast that replaces it reports the change that was saving. Rare (a click inside one save window); queueing toasts adds complexity. |
| 6 | blind + edge | `dismissToast()` closes every toast, including one raised while the run was pending | low, rejected | Needs a toast Undo click during a Run; capturing the id at click time would add toast state for a rare case. |
| 7 | edge | A confirmed launcher Run with no `run_done` shows no toast, so the move toast survives | false | `rules.py:419` always emits `RunDone` for a run. |
| 8 | edge + blind | The row-7 launcher test calls `showToast` directly; the launcher's `ctx.notify` → `showToast` wiring is not exercised | low, rejected | Row 7 is unchanged behaviour; the wiring is the one line `notify: (text) => { showToast(text); }` in `launcher.tsx`. |
| 9 | blind | Page run tests: no order check, `setTimeout(0)` settle, literal button name, file-wide `Button` mock | low, rejected | Test-only style; the tests fail when the dismiss is moved to every outcome (checked by the implementer). |
| 10 | blind | The e2e list omits `drag` and `category-moves`, which click Undo | low | No change: the gate also runs `drag category-moves`. |
| 11 | blind + edge | `sprint-status.yaml` set to `done` before the gate | false | It lands in the same commit, after the four-browser gate. |
| 12 | blind | `busy` also happens while a command is held for login or the plan-changed choice, where "still saving" is the wrong reason | low, rejected | Log in replaces the page and the plan-changed dialog is modal, so a toast Undo cannot be clicked then. |
| 13 | blind | EXPERIENCE does not explain why the toast Undo is not disabled with the saving reason | low, rejected | Justas chose the toast-with-sentence option over keeping or disabling the toast (frozen). |
| 14 | blind | The Code Map's `dismissToast = dismissToast` contradicts the TDZ note | rejected | Fix is a spec edit; the Implementation Notes record the rename. |

## Verification

**Commands:**
- `npm run test:web && npm run typecheck && npm run lint && npm run trace` -- clean
- `npm run e2e -- undo recommendations manual-move` (all four browsers) -- run by the orchestrating session only; the implementer starts no server on ports 3000/8000.
