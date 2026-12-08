---
title: 'Scope the plan_not_found hook to the plan on screen (epic-6 retro item 50)'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: 'b7924bd5c3502929c761deb43c8cf75d37fbb6dd'
route: 'dispatch'
review_loop_iteration: 1
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The shared error hook (`handleQueryError`, AD-12) toasts "This plan was deleted." and opens `/plans` on any `plan_not_found`, whichever plan it is for. A late 404 for plan A arrives from a refetch still in flight, an unobserved query, or a command retrying after a transient error. If the planner has meanwhile switched to plan B (plate, Ctrl+K), that 404 pulls them off B (epic-6 retro R2 and R14, action item `epic-6-retro-item-50-scope-the-plan_not_found-hook-to-the-pla`).

**Approach:** The hook acts on `plan_not_found` only when the failing request's plan is the plan on screen. Rules:
- A failed GET's plan comes from its query key, and a command's plan is the one it was sent for.
- The plan on screen is the plan id in the current path, `/plans/<id>` and below.
- A 404 for any other plan, or with no plan on screen, is ignored: no toast and no navigation.
- Plan GETs pass TanStack's abort signal to `fetch`. A query that loses its last observer is then cancelled instead of answering late.

Decisions:
- 2026-12-08, Justas: the Locations wall's drag preview does not pass the abort signal. The drop awaits the same request the hover started; with the signal, the hover's observer leaving at drag end cancels it and the drop is silently ignored. Every other plan GET passes it.

## Boundaries & Constraints

**Always:**
- A `plan_not_found` for the plan on screen behaves exactly as today (toast `PLAN_DELETED`, `router.replace("/plans")`).
- When the failing plan cannot be told (a query key with no plan id), the hook acts as today. It acts the same way when the effects have no way to tell the plan on screen, as with existing test doubles.
- 401 handling is unchanged for every request.
- The command client's state update on `plan_not_found` is unchanged. Its `notified` is true only when the hook toasted.
- An aborted fetch is never turned into an `internal` error.

**Never:**
- No new error code, endpoint or copy.
- No change to `deletePlan`'s own 404 handling, the plans list refresh or localStorage cleanup (item 51).
- No change to how a page shows a failed query (`showsLoadError`).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| On screen | GET or command for A gives 404; path `/plans/A/locations` | toast + `/plans` (as today) |
| Bare or print path | 404 for A; path `/plans/A` or `/plans/A/print` | toast + `/plans` |
| Left for B | late GET 404 for A; path `/plans/B/parts` | nothing |
| Retried command | command for A retries, planner opens B, then 404 | nothing; result `dropped`, `notified: false` |
| No plan on screen | 404 for A on `/plans` or `/plans/new?from=A` | nothing |
| Key without plan | `plan_not_found` from a query whose key has no plan id | toast + `/plans` (as today) |
| Unmounted query | last observer of A's query unmounts mid-fetch | fetch aborted; no `onError` |
| Drop during preview | a bin is dropped before its hover preview answers | the drop waits for that preview and acts on it (as today) |

</frozen-after-approval>

## Code Map

- `frontend/lib/api/query-errors.ts`:
  - `QueryErrorEffects` gains optional `planOnScreen?: () => string | null`.
  - `handleQueryError(error, effects, planId?)`: for `plan_not_found`, return early when `planId !== undefined && effects.planOnScreen && effects.planOnScreen() !== planId`.
  - Export a testable QueryCache handler, e.g. `queryErrorHandler(effects)` returning `(error, query) => handleQueryError(error, effects, planIdOfQueryKey(query.queryKey))`.
- `planIdOfQueryKey(key)`: `['plan', id, …]` (`planRootKey`, `lib/api/plans.ts:124`) → id, and `['categories', 'aisles', id]` (`planAisleCategoriesKey`, `lib/api/aisle-categories.ts:22`) → id; otherwise `undefined`. Put it beside the keys or in `query-errors.ts`.
- `frontend/lib/view-state/urls.ts`: add `planIdOfPath(pathname)`. `/plans/<id>` and anything below it give the decoded id, except `new`; everything else gives `null`. `parsePlanPath` (:291) stays as is, since it rejects the bare and print paths.
- `frontend/app/providers.tsx`:
  - QueryCache `onError` uses the new handler.
  - `shared.planOnScreen = () => planIdOfPath(window.location.pathname)`.
- `frontend/lib/commands/client.ts` `reject()` (~:302): pass `planId` to `handleQueryError`. It must report whether it acted, so `notified` is accurate; let it return a boolean.
- `frontend/lib/api/plans.ts`:
  - `getJson(url, signal?)` (:189) passes `{ signal }` to `fetch`, and rethrows when `signal?.aborted`.
  - Every `fetchPlan*` / `fetchMovePreview` takes an optional `signal`.
  - Every `queryFn` under `planRootKey` passes `({ signal }) => …`. That covers the `usePlan*` hooks (:205-361), `aisle-categories.ts:29` and `modules/categories/api.ts:56,70`.
  - Not `modules/locations/drag/drag-context.tsx:92-97` `previewQuery`: its `queryFn` stays `() => fetchMovePreview(planId, part, from, to)` with no signal. It is observed by the hover `useQuery` (:121) and awaited by `onDragEnd`'s `fetchQuery` (:190) after `reset()` drops that observer. TanStack cancels a signal-consuming fetch with `revert: true` when its last observer leaves (`query-core` `removeObserver`), so the drop would get `CancelledError`.
- Tests:
  - `tests/plan-views.test.tsx:275-290`: existing hook tests stay. Add tests for a different plan, no plan on screen, and an undefined planId.
  - Add a QueryCache test with a real `QueryClient` and the new handler: a 404 for A with B on screen gives no notify.
  - `tests/commands.test.tsx:416`: add the retried-command case, with a transient error and then a 404 while `planOnScreen` returns B.
  - Add tests for `planIdOfPath` and `planIdOfQueryKey`, and for `getJson` passing and honouring the signal.
- Docs: `ARCHITECTURE-SPINE.md:248` (AD-12 `plan_not_found` bullet) states the scope, and `.memlog.md` gets a dated line. Check `EXPERIENCE.md` for the same wording.

## Tasks & Acceptance

**Execution:**
- [x] `lib/api/query-errors.ts`, `lib/view-state/urls.ts`, `app/providers.tsx` -- scope the hook and wire the plan on screen.
- [x] `lib/commands/client.ts` -- pass the command's plan, so `notified` comes from the hook.
- [x] `lib/api/plans.ts` and the other plan `queryFn`s, not the drag preview -- pass and honour the abort signal.
- [x] Vitest for every matrix row except "Unmounted query", which is covered by the signal tests; name the tests `ad12_retro50_…`.
- [x] AD-12 bullet, `.memlog.md`; `sprint-status.yaml` item `done`.

**Acceptance Criteria:**
- Given plan A deleted in another tab and a command for A retrying, when the planner opens plan B before the 404 arrives, then B stays open and no toast shows.
- Given the open plan is deleted elsewhere, when its next refetch gets a 404, then the planner sees "This plan was deleted." on `/plans` (existing e2e `delete-plan.spec.ts` still passes).

## Implementation Notes

- `planIdOfQueryKey` and `queryErrorHandler` live in `query-errors.ts` (it imports `planRootKey` and `CATEGORIES_KEY`; neither module imports it back). `handleQueryError` returns true only when it toasted for `plan_not_found`; 401 still calls `sessionExpired` and returns false.
- `providers.tsx` now builds the effects before the `QueryClient`, so the QueryCache gets `queryErrorHandler(shared)`; `sessionExpired` reads `client` only when it runs.
- `getJson` calls `fetch(url)` with no second argument when no signal is given, so existing `toHaveBeenCalledWith(url)` assertions hold; with a signal it calls `fetch(url, { signal })`.
- `fetchCategoryMoves` and the drag preview use `queryClient.fetchQuery` with no observer, so their signal is passed but never aborted by an unmount; harmless.
- The "Unmounted query" row has its own Vitest with a real `QueryClient` and `QueryObserver` (`ad12_retro50_unmounted_query_is_aborted_without_on_error`), beside the `getJson` signal tests.
- `EXPERIENCE.md`'s "Plan deleted while open" row gained one sentence on the scope.
- 2026-12-08: the code above was reverted for the review's intent-gap loop (see Spec Change Log). The note on the drag preview was wrong: it has an observer (the hover `useQuery`).
- 2026-12-08, rebuild: the KEEP patch was reapplied without the `drag-context.tsx` hunk. `previewQuery` is exported, keeps `() => fetchMovePreview(planId, part, from, to)` and carries a comment on why. `frontend/app/query-client.ts` (a non-component module, so `providers.tsx` keeps only components for Fast Refresh) exports `createAppQueryClient(router, notify = showToast)`, which `Providers` calls once. The retro-50 Vitests are named `ad12_fr8_retro50_…` (they test FR-8). New Vitests: `ad12_fr8_retro50_app_wiring_scopes_plan_not_found_to_the_address_bar` (`plan-views.test.tsx`; `window` stubbed to `/plans/B/parts`, GET and command for A give nothing, for B toast and `/plans`), `ad12_fr8_retro50_drag_preview_query_does_not_consume_the_signal` and `ad12_fr8_retro50_drop_during_preview_awaits_the_hover_request` (`drag.test.tsx`; a real `QueryClient`: hover observer, then the drop's `fetchQuery`, then the observer leaves, then the fetch answers; the drop gets the preview from the one fetch, and gets `CancelledError` if the signal is passed). Checked by mutation: pointing `planOnScreen` at a fixed path, wiring the QueryCache without the key's plan, or passing the signal in `previewQuery` each fail one of them. The `SendResult` comment, the AD-12 bullet, the `EXPERIENCE.md` sentence and the `.memlog.md` line (drag-preview exception) were reworded.
- Final checks after the review-2 patches: Vitest 1000 passed; tsc, ESLint and trace clean; `npm run e2e -- delete-plan launcher saved-plans drag plan-overview` in chromium, firefox, msedge and webkit: 152 passed (0 failed, flaky, skipped). Backend untouched, so pytest was not rerun. The full e2e suite was not rerun.

## Spec Change Log

- 2026-12-08, review loop 1 (intent_gap):
  - **Trigger:** edge-case finding E1. Passing the abort signal in the drag preview's `queryFn` makes a drop that lands before the hover preview answers get `CancelledError`, so the drop is silently ignored, and a hovered target is asked again.
  - **Amended:** the frozen block gains the user's decision (no signal for the drag preview) and a matrix row; the Code Map excludes `previewQuery`.
  - **Known-bad state avoided:** a drop on the wall that does nothing.
  - **KEEP:** everything else in the first build, saved as `/private/tmp/claude-501/s/916826333983/scratchpad/item50-keep.patch` (diff from the baseline): `handleQueryError(error, effects, planId?)` returning whether it toasted, `planIdOfQueryKey`, `queryErrorHandler`, `planIdOfPath`, the providers wiring, `reject()` passing the plan, `getJson(url, signal?)` calling `fetch(url)` with no second argument when no signal is given, the signal in every other plan `queryFn`, the 14 `ad12_retro50_…` Vitests and the doc lines. Reapply it, minus the `drag-context.tsx` hunk.
  - **Also apply, from the review's patch findings:**
    - Pull the effects and `QueryClient` construction out of `Providers` into an exported factory. Add a Vitest with `window.location.pathname` stubbed to `/plans/B/parts`: a `plan_not_found` for A, through both the app's QueryCache and its command effects, gives no notify and no navigation; one for B does.
    - The `SendResult` doc comment (`client.ts:22-25`): a deleted plan toasts only when it is the plan on screen.
    - The AD-12 bullet and the `EXPERIENCE.md` sentence: plain wording that names both ignored cases (another plan, no plan on screen), without contradicting the bullet's opening.
    - Add a Vitest that pins the drag preview's `queryFn` not consuming the signal, for example by calling `previewQuery(...).queryFn` with a context whose `signal` getter is a spy (export `previewQuery` if needed).

## Review Triage Log

Review 1. Three layers: blind hunter (floor 7, 10 findings), edge-case hunter (1), verification gap (2 gaps).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| E1 | edge | The drag preview's `queryFn` consumes the signal; the drop's `fetchQuery` awaits the hover's fetch, and `reset()` removes its observer, so the drop gets `CancelledError` and is ignored | high | intent_gap: confirmed in `query-core` `removeObserver` (`revert: true` when the signal was consumed). User: no signal for the drag preview. |
| V1 + B4 | VG + blind | The app's wiring (`queryErrorHandler(shared)`, `planOnScreen` from `window.location`) is untested; reverting either brings the bug back with all tests green | medium | patch (applied in the rebuild): factory plus Vitest. |
| V2 | VG | No test checks that each hook's `queryFn` passes the signal | low, rejected | Losing it only means a request is not cancelled; the scoping already stops what the planner sees. A test per hook is more than a direct correction. |
| B1 | blind | The spec is missing from the diff | false | The spec goes to the edge-case layer separately by design and is committed with the change. |
| B2 | blind | `sprint-status.yaml` is `done` before the gate | false | It lands in the same commit, after the four-browser gate. |
| B3 | blind | Key parsing instead of query meta is fragile; no guard covers future keys | low, rejected | The Code Map chose the key: every plan key starts with `['plan', id]` or is the aisle categories key (the VG layer checked this). A future key would only fall back to today's behaviour. |
| B5 | blind | Between `router.push` to B and the commit, the path still shows A, so a 404 in that window still redirects | low, rejected | A window of one navigation; closing it means tracking pending navigations, more than a direct correction. |
| B6 | blind | `notified: false` for a left plan could show the run-stopped alert on B's page; `SendResult` doc is stale | low | The alert part is false: `[planId]` is a dynamic segment, so B's page is a new mount. Patch the stale doc comment (in the rebuild). |
| B7 | blind | `planIdOfPath("/plans/new?from=A")` gives `"new?from=A"` | false | The only caller passes `window.location.pathname`, which never holds the query; the test covers `/plans/new`. |
| B8 | blind | The key-without-plan test uses a made-up key | low, rejected | It pins the fallback rule; which real keys use it does not change the rule. |
| B9 | blind | AD-12 bullet contradicts its opening; the `EXPERIENCE.md` sentence is hard to read and omits the no-plan case | low | patch (in the rebuild). |
| B10 | blind | `getJson` body read is outside the `try`; non-abort body failures are not `internal` | low, rejected | Pre-existing, unchanged by this diff; an abort there already rethrows as is. |

Review 2 (after the rebuild). Three layers: blind hunter (floor 8, 10 findings), edge-case hunter (0; it traced the scoping, the abort paths, the command client and the claims and found nothing unhandled), verification gap (1 gap).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| V2' | VG | No test checks that each hook's `queryFn` passes the signal | carried: low, rejected | Same location and claim as V2; the hooks still read as V2 describes. |
| B2-1 | blind | `planIdOfPath` returns null for a malformed `%`-encoding, and decodes the id while pages use the raw `params` value, so a 404 for the plan on screen could be ignored | low, rejected | `parsePlanPath`, which the toolbar and launcher already use for the same plan's queries, decodes the same way, so the app already assumes the two forms match; plan ids are UUIDs. A malformed `%` path is hand-typed only. |
| B2-2 | blind | The new tests carry no FR id though they test FR-8 | low | patch: rename to `ad12_fr8_retro50_…`. |
| B2-3 | blind | `createAppQueryClient` is a non-component export from the `"use client"` `providers.tsx`, which breaks Fast Refresh for that file | low | patch: move it to `app/query-client.ts`. |
| B2-4 | blind | `planIdOfPath` repeats `parsePlanPath`'s parsing and hard-codes `"plans"`/`"new"` | low, rejected | Two short functions with different contracts; a shared helper is a refactor, not a correction. |
| B2-5 | blind | `planIdOfQueryKey` holds a copy of the aisle-categories key shape; `query-errors.ts` imports `aisle-categories.ts` | low, rejected | As B3: a changed key falls back to today's behaviour. No import cycle (edge layer checked). |
| B2-6 | blind | `getJson`'s two-form `fetch` call exists only for old assertions, and the drag test pins it | low, rejected | Behaviour is correct; the assertion only makes a later refactor update one test. |
| B2-7 | blind | The "Drop during preview" row has no behavioural test | low | patch: a Vitest with a real `QueryClient` running observer, `fetchQuery` and unsubscribe. |
| B2-8 | blind | Tracking says "query meta"; spec not `done`; boxes unticked | false | The spec's Code Map chose the key; status and boxes follow the workflow and are set before the commit. |
| B2-9 | blind | No e2e covers the late 404 after switching plans | low, rejected | The timing needs a faked race; `ad12_retro50_app_wiring_…` runs the app's own QueryClient and command effects. |
| B2-10 | blind | Deleting the plan on screen can toast several times before the URL changes | low, rejected | Unchanged from before this change; the e2e `uj1 unknown plan…` pins one toast. |

## Verification

**Commands:**
- `npm run test:web && npm run typecheck && npm run lint` -- clean
- `npm run trace` -- clean
- `npm run e2e -- delete-plan launcher saved-plans drag` (four browsers) -- orchestrating session only; the implementer starts no server on ports 3000/8000.
