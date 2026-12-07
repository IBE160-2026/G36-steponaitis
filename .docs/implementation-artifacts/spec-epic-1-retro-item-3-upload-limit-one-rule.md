---
title: 'One upload-size rule for New Plan (epic-1 retro item 3)'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
baseline_commit: 'c2eddc1283000e2584e90716d0cb018cc11d187c'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The New Plan page allows files whose sizes add up to at most `MAX_UPLOAD_BYTES` (`frontend/modules/new-plan/selection.ts:41`), but the server's `UploadLimit` middleware counts the whole multipart body (boundaries, part headers, file names, the plan name) against the same number. Files within a few hundred bytes of 4 MB pass the browser check and then get a 413 that says they are too large (epic-1 retro R3, action item `epic-1-retro-item-3-make-the-new-plan-size-pre-check-and-the`).

**Approach:** One rule on both sides: **the three files' sizes added together are at most `MAX_UPLOAD_BYTES`** — the rule the browser already checks and both messages already state ("The files are larger than 4 MB together"). The server enforces it exactly after the form is parsed, by summing the file bytes, and answers the same 413 `limit_reached` as today when it is broken. The middleware stays as the early guard against oversized bodies but allows a fixed multipart overhead on top of the limit. The frontend is unchanged.

## Boundaries & Constraints

**Always:** The file-sum check lives in `swp.app` (AD-18: limits are enforced in `swp.app`); `swp.api` only calls it. A broken limit is still 413 `limit_reached` with `upload_too_large`'s message and `details: []`, and nothing is saved. The file-sum check runs before `read_import`, so an oversized upload is never parsed as a spreadsheet. The reuse path (`import_id`, no files) is unaffected. With the default limit, the middleware's body ceiling stays under Vercel's 4.5 MB request limit.

**Never:** No change to the frontend check, its message, `GET /api/session`'s `max_upload_bytes`, or the default 4,000,000. No per-file limit. No change to `MAX_ROWS_PER_FILE` handling.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Exact limit | three files summing to exactly `MAX_UPLOAD_BYTES`, valid contents | 201, plan created (browser shows no over-size message) |
| One byte over | files summing to `MAX_UPLOAD_BYTES + 1`, body within the allowance | 413 `limit_reached`, `upload_too_large` message, nothing saved |
| Body far over | `Content-Length` or streamed body over `MAX_UPLOAD_BYTES + allowance` | 413 from the middleware before parsing (as today) |
| Reuse | `import_id` and a name, no files | unchanged (201) |

</frozen-after-approval>

## Code Map

- `backend/swp/api/upload_limit.py` -- `UploadLimit` middleware; compares `Content-Length` and the streamed size with `max_upload_bytes()`. Compare with `max_upload_bytes() + MULTIPART_ALLOWANCE` instead; update the module docstring.
- `backend/swp/app/limits.py` -- `max_upload_bytes()`, `upload_too_large()`. Add `MULTIPART_ALLOWANCE = 65_536` (bytes for boundaries, part headers, file names and the plan name; 4,065,536 is under Vercel's 4.5 MB) and `ensure_upload_fits(sizes: Iterable[int]) -> None` raising `upload_too_large(max_upload_bytes())` when the sum is over the limit.
- `backend/swp/api/routers/plans.py:44-81` -- `create_plan`; files are read into `UploadedFile` (`_uploaded`, line 29). Call `limits.ensure_upload_fits(len(f.data) for f in files.values())` after the loop and before `read_import`. Check the error mapping gives 413 for `limit_reached` raised here as it does for the row limit (`test_nfr_row_limit_rejected`).
- `backend/tests/api/test_api_errors.py:151-190` -- existing `test_nfr_upload_too_large_rejected` (limit 100, middleware) and `test_nfr_upload_streamed_past_limit_rejected` (limit 1000, 2000-byte stream): both must stay 413; the first now reaches the route or middleware depending on body size — keep its expected envelope. `_post`, `FILES`, `_counts` helpers are here.
- `frontend/e2e/new-plan.spec.ts:138` -- `uj1 blocks files over the upload limit` (client side, unchanged). Fixtures `LOCATIONS`/`INVENTORY`/`TRANSACTIONS` are the `data/sample/` `.xlsx` files.
- `backend/swp/app/imports/readers.py:17-18,53` -- unknown columns are ignored and a cell is cut at 1,000 characters: a CSV can be padded to an exact byte size with an extra column of filler text.
- `ARCHITECTURE-SPINE.md:308` (AD-18 table row) -- state the rule.

## Tasks & Acceptance

**Execution:**
- [x] `backend/swp/app/limits.py` -- add `MULTIPART_ALLOWANCE` and `ensure_upload_fits` -- the one place the rule lives.
- [x] `backend/swp/api/upload_limit.py` -- body ceiling = limit + allowance; docstring says the exact file-sum check is in the route.
- [x] `backend/swp/api/routers/plans.py` -- call `ensure_upload_fits` before `read_import`.
- [x] `backend/tests/api/test_api_errors.py` -- `test_nfr_upload_exact_limit_accepted` and `test_nfr_upload_one_byte_over_rejected`: set `MAX_UPLOAD_BYTES` to the exact sum of valid small files (sum + 1 removed for the second), real multipart POST, assert 201 / 413 envelope and `_counts()`; plus a middleware test that a body over limit + allowance is 413 before the route runs.
- [x] `frontend/e2e/new-plan.spec.ts` -- `uj1 accepts files that add up to exactly the upload limit`: valid files padded (extra filler column in a CSV) so the three sizes sum to exactly 4,000,000 bytes; no over-size message, New Plan creates the plan. Assert with one byte more that the over-size message shows and nothing is posted.
- [x] `ARCHITECTURE-SPINE.md` AD-18 row and `.memlog.md` -- the rule (file bytes together, exact in `swp.app`; middleware allows 64 KiB of multipart overhead), dated 2026-12-07.

**Acceptance Criteria:**
- Given the e2e server with the default limit, when a planner chooses valid files that add up to exactly 4,000,000 bytes and presses New Plan, then the plan is created (before this change: 413).
- Given a plan name or file names that make the multipart overhead larger than 64 KiB, when posted, then the middleware answers 413 (accepted: such names don't occur in practice).

## Implementation Notes

- Built: `limits.MULTIPART_ALLOWANCE` (65,536) and `limits.ensure_upload_fits`; the middleware ceiling is limit + allowance; `create_plan` calls the check before `read_import`. `test_nfr_upload_streamed_past_limit_rejected` now streams past the new ceiling; `test_nfr_upload_too_large_rejected` and `test_fr39_upload_too_large_stays_413` (limit 100) are now answered by the route with the same envelope.
- e2e `uj1 accepts files that add up to exactly the upload limit`: small valid CSVs, locations padded with filler columns (each cell under Python csv's 131,072-character field limit) to exactly 4,000,000 bytes together; one byte more shows the 4.1 MB message and posts nothing.
- Review patches: the origin-guard order test posts a body over the ceiling again; new tests renamed `test_fr1_upload_…`; streamed chunk count derived from `MULTIPART_ALLOWANCE`; the one-byte-over stub raises; memlog wording on long names; `sprint-status.yaml` item `done`.
- Checks: pytest 1563 passed, 2 skipped; ruff, format, import-linter, trace, tsc and ESLint clean; `npm run e2e -- new-plan` in chromium, firefox, msedge and webkit 48 passed (0 failed, flaky, skipped). The full e2e suite was not rerun.

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 5, 10 findings), edge-case hunter (3), verification gap (no gaps, 1 other finding).

| # | Source | Finding | Verdict | Evidence / route |
|---|--------|---------|---------|------------------|
| 1 | blind | `test_nfr6_origin_guard_runs_before_upload_limit` no longer discriminates: its small body is under the new ceiling, so it passes with the middlewares in either order | medium | Limit 100 + 65,536 > the `FILES` body. → patch: post a body over the ceiling. |
| 2 | VG + edge + blind | Files between the limit and the ceiling now get the route's 413 after `ensure_plan_room` (409), a blank name (422) or a missing file (422) | low, rejected | The browser blocks such files before sending; the fix needs a different size source (`UploadFile.size`) and reordering the route. |
| 3 | edge + blind | A `MAX_UPLOAD_BYTES` above ~4.43 MB puts the ceiling past Vercel's 4.5 MB | low, rejected | Operator config only; the same held before for a limit above 4.5 MB. The spec constrains the default only. A settings validator is new surface. |
| 4 | edge | `.memlog.md` says a name past 64 KiB is stopped by the middleware; it is only when the body passes limit + 64 KiB | low | Real wording error → patch the memlog line. The same wording in the spec's AC is not edited (rejected: spec edit). |
| 5 | blind | Existing 413 tests now take the route path; nothing pins the middleware's Content-Length branch | false | `test_nfr_upload_body_over_allowance_rejected_before_route` posts with Content-Length and asserts the route never ran; the streamed test pins the other branch. |
| 6 | blind | `sprint-status.yaml` item still `open`; spec untracked; Verification/logs empty | low / false | Tracker → patch (`done`). The spec is committed with the change; the logs fill during review. |
| 7 | blind | New tests carry no numbered ID (`test_nfr_upload_…`) | low | AGENTS.md naming → patch: rename the three new tests `test_fr1_upload_…`. |
| 8 | blind | The middleware's 413 says "files larger than 4 MB" for a long name; add a name length cap | rejected | The spec accepts this case; a name cap is a new rule outside the intent. |
| 9 | blind | Streamed test's `range(170)` is a magic number | low | → patch: derive the chunk count from `MULTIPART_ALLOWANCE`. |
| 10 | blind | One-byte-over stub returns `None`, so a broken check fails with an unrelated crash | low | → patch: the stub raises `AssertionError`. |
| 11 | blind | No direct unit test for `ensure_upload_fits` | low, rejected | Both sides of the boundary are pinned through the route; a new test is not a direct correction. |

## Verification

**Commands:**
- `uv run --directory backend --locked pytest` -- all pass
- `npm run lint:py && uv run --directory backend --locked ruff format --check && npm run lint:imports && npm run trace` -- clean
- `npm run e2e -- --project=chromium new-plan` -- all pass. Run by the orchestrating session only: the implementer does not start servers on ports 3000/8000 (AGENTS.md); `npm run typecheck` and `npm run lint` cover the spec file.
