
- source_spec: `.docs/implementation-artifacts/spec-16-0-production-hardening-before-going-public.md`
  summary: A busy lock in the login-throttle write (`login_attempts.reserve`) surfaces as a 500 instead of `unavailable` (503), and since Story 16.0 every login goes through that write.
  evidence: ARCHITECTURE-SPINE.md:130 lists the login-throttle writes under `write_transaction` but only maps 55P03 to 503 for commands, New Plan, Delete and category writes; `reserve` has no `is_busy` mapping. Contention needs a lock held over 3 s (Postgres) or 5 s (SQLite), which the tiny transaction makes unlikely; a concurrent-login load test on Postgres would settle it.
  resolved: 2026-11-28 — `spec-epic-16-retro-fixes.md` (Epic 16 retro item 1): `login_attempts.reserve` and `clear` raise `LoginAttemptsBusy` on a busy lock and `auth.login` answers `unavailable` (503); `clear` now runs in `write_transaction`, so the 3 s `lock_timeout` applies there too.
- source_spec: `.docs/implementation-artifacts/spec-16-0-production-hardening-before-going-public.md`
  summary: The Recommendations page ignores Alt+A (and Alt+K, Alt+O) without feedback while a change is saving.
  evidence: `recommendations-page.tsx` `onRegionKeyDown` returns when `savingReason` is set; the e2e flake at `recommendations-page.spec.ts:25` (2/20 on baseline) was this. The test now waits for Apply to be enabled; the shortcut itself still gives no feedback.

- source_spec: `.docs/implementation-artifacts/spec-16-1-live-on-the-public-vercel-url.md`
  summary: Unverified (would be medium): the `api` service's `functions."swp/main.py".excludeFiles` in `vercel.json` may resolve against the repo root instead of the service root, so `backend/tests/` and `backend/var/` (local SQLite files) could be bundled into the Vercel function.
  evidence: Vercel's Services docs do not say what a service's `functions` key is relative to; the first Production build log (function bundle contents and size) settles it.
  resolved: 2026-11-28 — verified on the live Production deployment: the function's Output tree in the Vercel dashboard has no `tests/` or `var/` folder, so `excludeFiles` resolves against the service root.

- source_spec: `.docs/implementation-artifacts/spec-epic-16-retro-fixes.md`
  summary: `POST /api/auth/login` and `POST /api/auth/demo` can answer 503 `unavailable` since the Epic 16 retro fixes, but their routes do not declare 503, so the OpenAPI document and `frontend/lib/api/schema.ts` omit it.
  evidence: `backend/swp/api/routers/auth.py:67,91` list `error_responses(401, 403, 404, 422, 429)` and `(403, 404)`; every other busy-capable route lists 503. Adding it needs `npm run gen:api` (CI diffs `schema.ts`), which the spec's "no frontend source change" boundary excluded. Nothing user-visible depends on it: the forms show any error's message.
  resolved: 2026-11-28 — `spec-epic-16-retro-followups.md`: both routes list 503 in `error_responses(...)`, `frontend/lib/api/schema.ts` is regenerated with `npm run gen:api`, and `test_fr40_login_and_demo_routes_declare_503` checks the OpenAPI document.
- source_spec: none
  summary: Change the location labels (Story 14.1, FR-48) so the QR code gives the part number the plan puts in the location: one label per part, no label for an empty location.
  evidence: Split from the 2026-11-28 follow-up intent by Justas ("Two builds, then bookkeeping"); it is built as its own spec right after the Log in and deploy fixes.
  resolved: 2026-11-28 — `840f90e`, `spec-14-1-label-qr-gives-the-part-number.md`; the hand check of the new print waits for Justas.
- source_spec: none
  summary: Bookkeeping without code: reword the Story 16.1 criterion at `epics.md:2722` as built (Epic 16 retro item 7) and reconcile the 53 older open retro items in `sprint-status.yaml` against `issue-triage-2026-11-26.md` (retro item 8).
  evidence: Split from the 2026-11-28 follow-up intent by Justas; done by hand after the two builds.
  resolved: 2026-11-28 — `3216ab5`: the Story 16.1 criterion is reworded as built, and 17 of the 53 older items are set to `done` in `sprint-status.yaml` with evidence (35 stay open; the list is in the session log of 2026-11-28).
- source_spec: `.docs/implementation-artifacts/spec-epic-16-retro-followups.md`
  summary: Unverified until the push (would be medium): the `arn1` function region in `vercel.json` may not be honoured by Vercel on a `services` project, leaving the function in `iad1`.
  evidence: Vercel's docs do not say whether a top-level `regions` or a service function's `regions` applies with `services`; the JSON schema accepts both. After the push, `curl -s -o /dev/null -D - https://g36steponaitis.vercel.app/api/health | grep -i x-vercel-id` must show `arn1` as the second field, and the Keep-alive workflow now checks the same.
  resolved: 2026-11-28 — verified after the push of `3329131`: `/api/health` answers with `x-vercel-id: arn1::arn1::…`, and Keep-alive run 46168932492 is green (`pdx1::arn1::…` from the runner). `/api/health` takes 0.6–0.75 s (was 1.04 s) and `GET /api/plans` as `demo` 0.63–0.75 s (was 1.9 s).
- source_spec: `.docs/implementation-artifacts/spec-epic-16-retro-followups.md`
  summary: Create account answers 500, not 503, when the database lock is busy.
  evidence: `backend/swp/store/users.py:24-39` (`insert_user`) catches only `IntegrityError` and runs in `transaction()`, so a SQLite "database is locked" `OperationalError` is not mapped to `unavailable` the way Log in, Demo version and the seed are. Pre-existing; found by the review of the Log in follow-ups.
  resolved: 2026-11-28 — `spec-create-account-busy-lock-answers-503.md`: `insert_user` runs in `write_transaction` and raises `UsersBusy` on a busy lock, `auth.signup` answers `unavailable` (503), the route declares 503, and `test_fr39_real_write_lock_is_unavailable` holds a real lock.
- source_spec: `.docs/implementation-artifacts/spec-epic-16-retro-followups.md`
  summary: `epics.md:1995` (Story 9.7) still says "Demo version still works while `demo` is locked by the throttle", but since 2026-11-28 Log in as `demo` is not throttled while Demo version is on.
  evidence: The spec's boundary kept `epics.md` out of the build; the wording is corrected in the bookkeeping pass that follows the two builds (with `epics.md:2722`).
  resolved: 2026-11-28 — `3216ab5`: the Story 9.7 line now says a lock row left for `demo` blocks nothing and Log in as `demo` is not throttled while Demo version is on.
- source_spec: `.docs/implementation-artifacts/spec-14-1-label-qr-gives-the-part-number.md`
  summary: Label Print does not refetch before printing as the move list does (AD-17), so a save by another planner is on the labels only after the next refetch.
  evidence: `frontend/modules/labels/labels-page.tsx` disables Print while its query fetches or after a failed refetch, but calls `window.print()` on the cached data otherwise; `usePrintAfterRender` in `frontend/modules/move-list/move-list-page.tsx:76` is private to that module and would have to move to a common folder first.
  resolved: 2026-11-30 — the print flow moved to `frontend/lib/print` (`createPrintFlow`, `usePrintAfterRender`) and the labels page uses it: Print refetches the labels and prints after the new response is rendered; a failed refetch prints nothing. Covered by `fr48_ad17_*` in `frontend/tests/labels.test.tsx` and two `uj2 fr48 ad17` tests in `frontend/e2e/labels-print.spec.ts`.
- source_spec: `.docs/implementation-artifacts/spec-adjust-class-limits-in-settings.md`
  summary: An input error that appears while its field already has the focus is not announced to a screen reader, because the shared `InputError` is not a live region.
  evidence: `frontend/components/common/input.tsx` renders `InputError` as a plain `<p>` tied to the input by `aria-describedby`, which is read only when the focus moves to the field. The Settings form (Enter in the failing field), signup, New Plan, keyword rules and the manual move dialog all use it.
  resolved: 2026-12-03 — `InputErrorSlot` in `frontend/components/common/input.tsx`: an always-mounted `aria-live="polite"` region that holds the `InputError` and takes no room while empty. The Settings form, signup, New Plan (plan name, saved-plans error, file tiles) and the keyword rules use it; the manual move dialog already had its own live region and is unchanged. Covered by `nfr10_error_slot_is_a_polite_live_region_that_is_always_in_the_page` in `frontend/tests/components.test.tsx`, the forms' render tests and the `uj1 fr18 changes the fast-moving limit…` e2e test. Not checked with a real screen reader.
- source_spec: `.docs/implementation-artifacts/spec-rule-1-packs-best-locations-from-column-1.md`
  summary: Apply all on an import of the largest size (25,000 locations) takes several seconds, far over NFR-8's 1 s.
  evidence: Measured 2026-12-05 over HTTP on SQLite with `tests/app/max_size.full_max_size_import`, aisle F best: 400 recommendations, Apply all 7.5 s (a reviewer measured 18 s on the commit before this spec, `0de95cf`). `apply_all` in `backend/swp/domain/recommendations.py` calls `StepFold.replay()` after every applied step, and each replay copies the locations and indexes the whole inventory (`_copy_of` in `domain/planning.py`). No test times Apply all at this size.
  resolved: 2026-12-05 — `StepFold` keeps its stock indexes up to date step by step (`_Stock.indexes`, `_FollowedIndex` in `domain/planning.py`) and builds the locations and the part list once per fold, so a replay after one more step no longer rebuilds the stock indexes (it still copies the inventory lines and the outer indexes, so it still grows with the import). Apply all of the 400-recommendation run on 25,000 locations: about 1.1 s over HTTP on SQLite (was 7.5 s). That is still just over NFR-8's 1 s, which the PRD states for the demo data (there Apply all takes 0.6–0.8 s); the budget at the largest size is 3 s, decided in `spec-rule-1-follow-ups.md`. Timed by `test_nfr8_fr30_apply_all_on_the_largest_import_under_3_s`; the fold is held equal to a fresh replay, order and snapshots included, by `test_ad5_followed_fold_equals_a_fresh_replay_with_order_and_snapshots`. See `spec-rule-1-follow-ups.md`.

- source_spec: `.docs/implementation-artifacts/spec-overview-classes-with-their-rules.md`
  summary: Update UX-DR21/22, EXPERIENCE.md's Plan overview row and the Story 1.9 acceptance text in epics.md to describe the design-B Overview (figures, Settings panel with Edit/View settings on the heading line, classes beside their rules).
  evidence: The planning docs still list the old fact list and the Settings link under it; the user picked design B on 2026-12-05.
  resolved: 2026-12-05 — UX-DR21 and the Story 1.9 overview criterion in `epics.md`, the Plan overview and Settings rows in `EXPERIENCE.md`, and a Plan overview component entry in `DESIGN.md` now describe design B and link `mockups/overview-b.html`.
- source_spec: `.docs/implementation-artifacts/spec-recommendations-step-not-done-after-undo.md`
  summary: Decide whether a best-location marks change that outdates recommendations of the latest run should also leave the Recommendations step unchecked until the next run, as an undo now does.
  evidence: Unverified as a defect (a design choice; would be medium if wanted). `recommendations_done` treats `outdated(marks)` as settled, so right after the "N recommendations are now outdated" marks toast the flow bar reads "done", while the run was based on marks that no longer hold. Item 59 covered only the undo cause; `test_fr7_recommendations_checked_when_none_open` pins `marks` as settled.
- source_spec: `.docs/implementation-artifacts/spec-epic-4-retro-item-30-refuse-unlisted-part.md`
  summary: Drag commands (`move_parts`, `put_together`, `swap`) still refuse an unknown part number with "{part} has no stock at {location}." instead of "No part {part} in this plan.", so the same part gets different sentences through `manual_move` and through a drag.
  evidence: `drag._refusal` (`backend/swp/domain/drag.py:85-88`) runs its own stock loop before `check_manual_move`; `test_drag.py:320-321` pins the old sentence. API-only (the wall sends only parts it shows). The item-30 spec kept drag unchanged; the fix is `if part not in data.parts: return not_in_plan(part)` before the stock loop plus the drag test.

- source_spec: `.docs/implementation-artifacts/spec-epic-6-retro-item-51-launcher-and-delete-hand-offs.md`
  summary: The flow bar's current-step pill links to the bare step URL, so clicking it on `/plans/A/locations?aisle=3&part=P` drops the query and `RememberPlanView` stores the empty view (the launcher half of this was fixed in retro item 51).
  evidence: `toolbar.tsx` passes `hrefFor={(step) => planStepHref(planId, step)}` to `FlowBar`; pre-existing, and R3 and item 51's intent name only the launcher. Decide whether the current-step pill should keep the view or act as a reset.
