---
title: 'Landing page is never skipped'
type: 'bugfix'
created: '2026-12-09'
status: 'done'
baseline_commit: 'a281c37eece345cc4c10dbc247c9066404cc7705'
route: 'dispatch'
review_loop_iteration: 1
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** On the public deployment (FEATURE_AUTH and FEATURE_DEMO on) the demo front page `/` shows only to a visitor without a session. A visitor whose session cookie is still alive (30 days) opens the app link and lands on the saved-plans list, and a link into a page opens that page; the landing page is skipped.

**Approach:** Every time the app is opened (a page load that is not a reload and does not come from an app page: link, typed address, bookmark, new tab or window, Back from another site, reopening after closing), the visitor starts on the landing page, signed in or not. Flow: open app → landing page → Log in / Demo version / Create account → work on the plan. The landing page keeps its three buttons as they are; no Continue button.

## Boundaries & Constraints

**Always:** Only with FEATURE_AUTH and FEATURE_DEMO both on (the public deployment). `/` shows the landing page for any session, including a signed-in one. A fresh open of any page except `/`, Log in and Create account replaces it with `/`, and that page opens after Log in, Create account or Demo version (`sessionExpiry.remember`, as the guard does today). After the first page of a load, in-app navigation is unchanged (Log in → saved plans, Log out → `/`).

**Never:** No change with the flags off (a local install still opens on Log in, PRD FR-50/NFR-5). No logging out of the existing session; no backend or cookie change. No Continue / Open saved plans button. Log in and Create account opened directly by URL still open (they are ways in, and redirecting them would flash the form).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Signed in, open `/` | live session, fresh load of `/` | Landing page (header, hero with Log in, Create account, Demo version) | N/A |
| Signed out, open deep link | no session, fresh load of `/plans/5/locations?aisle=A` | `/` landing page; Log in opens `/plans/5/locations?aisle=A` | N/A |
| Signed in, open deep link | live session, fresh load of `/plans` | `/` landing page; Demo version or Log in opens `/plans` | N/A |
| In-app after login | signed in, client navigation between pages | pages open normally, no landing page | N/A |
| Flags off | FEATURE_DEMO off | today's behaviour (`/` → saved plans, or Log in) | N/A |
| Reload while working | signed in, reload (F5) on `/plans/5/overview` | the same page stays open (decision 2026-12-09: reload is not opening the app) | N/A |
| Back into the app, reopened or restored tab | load of type back/forward (Back from another site, Cmd+Shift+T, browser restores its tabs) on a deep page | `/` landing page, as a fresh open (decision 2026-12-09, review round 1) | N/A |
| New tab opened from inside the app | Ctrl/Cmd/middle-click or `window.open` from an app page (same-origin `document.referrer`) | the clicked page opens, no landing page (decision 2026-12-09, review round 1) | no referrer (policy, typed address) counts as a fresh open |
| Session read fails | GET /api/session errors | today's behaviour (render, API guard protects data) | N/A |

</frozen-after-approval>

## Code Map

- `frontend/modules/front-page/home-page.tsx` -- `homeDecision`: today front page only when `user == null`; drop that condition. Update the header comment.
- `frontend/modules/auth/auth-guard.tsx` -- `guardDecision` / `followGuard` / `AuthGuard`. Add the fresh-open rule here: on the document's first answered session, with both flags on, a navigation of type `navigate` (`performance.getEntriesByType("navigation")[0].type`), and a path that is neither `/` nor an auth path → remember `pathname + search` and `router.replace(FRONT_PAGE_HREF)`. A module-level "first page handled" flag (reset only by a new document) makes it fire once per load. Keep the pure decision testable (inject navigation type and the flag).
- `frontend/lib/api/session-expiry.ts` -- `sessionExpiry.remember(href)`: reuse, unchanged.
- `frontend/modules/auth/api.ts` -- `afterLoginHref` restores the remembered page after Log in, Create account and Demo version; unchanged.
- `frontend/components/common/app-shell/bare-on-front-page.tsx` -- comment says `/` renders nothing when logged in; update the comment only.
- `frontend/lib/view-state/urls.ts` -- `FRONT_PAGE_HREF`, `isFrontPagePath`, `isAuthPath`: reuse.
- `frontend/tests/front-page.test.tsx` (`fr50_home_decision_for_every_session_state`), `frontend/tests/auth.test.tsx` (guard tests near lines 529, 635) -- update and extend.
- `frontend/e2e/front-page.spec.ts` -- uses `turnDemoOn` (flag on in the browser only); add journeys here. `e2e/demo-version.spec.ts` and `e2e/production/demo-front-page.spec.ts` open `/login` directly and must keep passing.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/modules/front-page/home-page.tsx` -- front page whenever both flags are on -- a signed-in visitor sees the landing page.
- [x] `frontend/modules/auth/auth-guard.tsx` -- fresh-open rule sending the first page of a load to `/` and remembering it -- deep links never skip the landing page.
- [x] `frontend/components/common/app-shell/bare-on-front-page.tsx` -- comment only.
- [x] `frontend/tests/front-page.test.tsx`, `frontend/tests/auth.test.tsx` -- unit tests for the matrix rows (signed-in `/`, fresh-open deep link signed in/out, reload, second page of a load, flags off, auth paths), named `fr50_…`/`nfr5_…`.
- [x] `frontend/e2e/front-page.spec.ts` -- `uj5` e2e: after Demo version, opening `/` shows the landing page; opening `/plans` in a fresh load lands on `/`, and Demo version then opens `/plans`; a reload of `/plans` stays on `/plans`.

**Acceptance Criteria:**
- Given the demo flags on and a live session, when the visitor opens the app link in a new tab, then the landing page shows with Log in, Create account and Demo version.
- Given the demo flags on, when the visitor opens a link into a plan page, then the landing page shows first and after Log in the linked page opens.
- Given the flags off, when any page opens, then behaviour is as before.

## Verification

**Commands:**
- `npm test` -- all pass
- `npm run lint && npm run typecheck` -- clean
- `npm run trace` -- passes
- `npm run e2e` -- 4 browsers, 0 failed/flaky/skipped

## Spec Change Log

- Review round 1 (2026-12-09): edge-case finding "reopened/restored tab reports back_forward and skips the landing page" and blind-hunter finding "Ctrl/middle-click new tab from the app opens the landing page" were intent gaps. The human decided: back/forward loads count as opening the app (only a reload keeps its page); a load whose `document.referrer` is same-origin (a tab opened from an app page) opens its page. Amended: Approach and matrix (frozen, by the human). KEEP: the `guardDecision` / `followGuard` / `firstPageOf` / `noteFirstPage` design, the `leavingFrom` blank-until-gone handling, the remembered page restored by `afterLoginHref`, and the existing tests.

## Review Triage Log

| # | Layer | Finding | Verdict | Evidence / route |
|---|-------|---------|---------|------------------|
| 1 | edge | Hard navigation mid-session (deploy skew) counts as a fresh open | low | Real (Next.js falls back to `location.href` from an app page); the same-origin referrer rule from #4 covers it. Fixed with #4. |
| 2 | edge | `prerender` navigation type skips the rule | low | Chrome can report a prerendered activation as `prerender`; trivial fix: count it as fresh → patch. |
| 3 | edge, blind, gap | Signed-in non-demo user who presses Demo version becomes `demo` | false | The human chose "same buttons" knowing they switch account; the guard logs no one out, the click does. |
| 4 | edge | Reopened/restored tab (back_forward) skips the landing page | medium | Real; intent gap → human decided landing page (Spec Change Log) → patch. |
| 5 | edge | "No logging out" claim broken by Demo version | false | Same as #3. |
| 6 | blind | Ctrl/middle-click new tab from the app opens the landing page | medium | Real (`launcher.tsx:179` lets modified clicks open tabs); intent gap → human decided the clicked page opens → patch via same-origin referrer. |
| 7 | blind | Signed-in Kari7 has no way in that keeps the session | false | As #3. |
| 8 | blind | e2e hides the account switch | false | As #3; behaviour intended. |
| 9 | blind | No user menu / Log out on `/` while signed in | false | The intent keeps the landing page unchanged for any session. |
| 10 | blind | Blank page forever if `router.replace("/")` is aborted | low | A superseding navigation changes the path and clears `leavingFrom`; a failed RSC fetch falls back to a hard load. Rejected: unlikely, fix adds a timer. |
| 11 | blind | Planning docs not updated | low | EXPERIENCE.md demo front page paragraph still says the front page is for logged-out visitors only; direct text fix → patch. |
| 12 | blind | Effect wiring not unit-tested; module state not resettable | low | e2e covers the wiring (deep link → `/` → Log in → linked page). Rejected: no failing scenario. |
| 13 | blind | "No flash, no plan query" not asserted | low | Rejected: guard returns null before children render, pinned by `fr50_the_guard_renders_nothing_on_a_deep_link_opened_fresh`. |
| 14 | blind | Back/forward, Create account restore, signed-in Log in not e2e-tested | low | Unit tests cover them; rejected. |
| 15 | blind | Spec bookkeeping | false | Edits this spec; rejected. |
| 16 | blind | `app/page.tsx` comment omits FEATURE_AUTH | low | Real, direct correction → patch. |
| 17 | blind | URL hash dropped from the remembered page | low | Pre-existing (retro item 80 records path+query); the app's links carry no hash. Rejected. |

## Implementation Notes

- Verified after review round 1: `npm test` (pytest 1581 passed, 2 skipped; Vitest 1090 passed), `npm run lint`, `npm run typecheck`, `npm run lint:imports`, `npm run trace` clean; `npm run e2e` 764 passed in chromium, firefox, msedge and webkit (0 failed, flaky or skipped); `npm run e2e:production` 3 passed.
- `app/page.tsx` comment and `EXPERIENCE.md` (demo front page paragraph) updated to the new rule; `turnDemoOn` in `e2e/support/auth.ts` now also takes a `BrowserContext`.
