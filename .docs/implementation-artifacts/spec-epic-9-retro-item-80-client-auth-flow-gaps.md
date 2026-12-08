---
title: 'Close the client auth-flow gaps (epic-9 retro item 80)'
type: 'bugfix'
created: '2026-12-08'
status: 'done'
baseline_commit: '65505d70fa85a1b7fc2887796621e7d8a5e41692'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic-9 retro action item `epic-9-retro-item-80-close-the-client-auth-flow-gaps-keep-the` (`.docs/implementation-artifacts/epic-9-retro-2026-11-23.md`, R8, R10, R11, R12). Checked 2026-12-08:
1. **R8 (open):** a deep link opened while logged out is lost after Log in. The guard (`frontend/modules/auth/auth-guard.tsx`, `followGuard`) replaces to bare `/login` and records nothing, so `afterLoginHref` (`modules/auth/api.ts`) opens the saved-plans list instead of the link.
2. **R12 (open):** if the `GET /api/session` refetch after a successful Log in, Create account or Demo version fails, the cache keeps `user: null`. The guard then sends the planner straight back to `/login`. The `invalidateSession` effects are in `login-page.tsx:190`, `signup-page.tsx:178` and `demo-version-button.tsx:76`.
3. **R11 (done):** `3ca0c42` (2026-11-25) made a 401 from New Plan (upload and reuse) and Delete plan open Log in. It is pinned by `fr40_an_ended_session_opens_log_in_instead_of_a_message` and `fr40_fr12_delete_with_an_ended_session_opens_log_in_not_a_toast`. No change.
4. **R10 (partly done):** `3ca0c42` and `276bdfd` made the module-level Log out hold expire after `LEAVE_HOLD_MS` (15 s). An aborted Log out navigation now gives at most 15 s of blank page, not a blank page until reload. The hold is still module-level state. **Decision (Justas, 2026-12-08):** count R10 as done. No code change; the expiry closed the reported sticking.

**Approach:**
1. When the guard redirects, it records the page (path and query) in `sessionExpiry` without adding a waiter, so `afterLoginHref` returns it after Log in. Add something like `SessionExpiry.remember(href)`. It must not mark a user, and must not make `isWaiting()` true.
2. After a successful POST, Log in, Create account and Demo version set the cached session's `user` to the user in the response, then refetch. A failed refetch keeps that user, so the guard lets the planner through.

## Boundaries & Constraints

**Always:**
- The first page recorded since the last restore wins, as with `expire`, and auth paths are never recorded.
- Commands held by a 401 still resume exactly as Story 16.0 decides (same user or other user).

**Never:**
- No backend change.
- No change to Log out's own target, to the 401 flow for GETs and commands, or to R11's paths.
- The hold is not persisted beyond memory.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|----------|---------------|----------|
| Deep link while logged out | open `/plans/A/locations?aisle=B` with no session | Log in opens; after Log in, `/plans/A/locations?aisle=B` opens |
| Plain visit | open `/plans` logged out, log in | `/plans` (as today) |
| Expiry then guard | a 401 recorded page P (user U), then the guard redirects from Q | P is restored, and the Story 16.0 verdict for U is unchanged |
| Guard redirect alone | no command waiting | `isWaiting()` stays false; nothing held |
| Auth path | guard on `/login` or `/signup` | nothing recorded |
| Session refetch fails | Log in POST ok, `GET /api/session` fails | the cached user is the logged-in user; the next page opens, no bounce to `/login` |
| Session refetch ok | as today | the server's session replaces the cache |
| No cached session | the session was never read (failed read) | setting the user leaves it unread; the app renders as for a failed read today |

</frozen-after-approval>

## Code Map

- `frontend/lib/api/session-expiry.ts`:
  - `SessionExpiry.expire` (28-37) records `href` with the first-page rule and adds a waiter.
  - Add the record-only method beside it. `restore` (43-55) already returns and clears `href`.
- `frontend/modules/auth/auth-guard.tsx`:
  - `followGuard` (31-34) and `followGuardAfterLogout` (66-75), called from `AuthGuard`'s effect.
  - Pass the current path and query: `usePathname` plus `useSearchParams` or `window.location.search`. Mind the Suspense rule that came with `useSearchParams` in item 51 (`modules/launcher/launcher.tsx`, `Launcher`).
  - Keep `followGuard`'s signature testable (inject the recorder).
- `frontend/modules/auth/api.ts`:
  - `runLogin` (146-160), `runSignup` (107-123) and `runDemo` (166-177) call `effects.invalidateSession()`.
  - Add an effect, or widen this one, that sets the user first: `queryClient.setQueryData<Session>(SESSION_KEY, (c) => c ? { ...c, user } : c)`, then invalidate. `Session.user` is the logged-in username (`lib/api/session.ts`).
  - The three pages above build the effects; share the builder, don't copy it three times.
- `frontend/app/query-client.ts`: the 401 `sessionExpired` effect calls `sessionExpiry.expire`. It is unchanged.
- Tests:
  - `frontend/tests/session-expiry.test.ts` (the record-only method).
  - `frontend/tests/auth.test.tsx`: guard tests 528-700, and the `runLogin`/`runSignup`/`runDemo` tests.
  - e2e: grep `frontend/e2e` for a logged-out deep-link or login spec (`auth`, `login`, `session-expiry`), and add the deep-link row there.
- Docs: `.docs/planning-artifacts/ux-designs/ux-Project-2026-11-11/EXPERIENCE.md` (the Log in row: a deep link opened while logged out opens after Log in).

## Tasks & Acceptance

**Execution:**
- [x] `session-expiry.ts` and `auth-guard.tsx`: record the deep link.
- [x] `modules/auth/api.ts` and the three pages: set the user, then refetch.
- [x] Tests:
  - a Vitest for each matrix row (`fr40_retro80_…`);
  - an e2e for the deep-link row (`uj… fr40 retro80 …`).
- [x] Docs: `EXPERIENCE.md`. (R11 needs no change). Set the `sprint-status.yaml` item to `done`.

**Acceptance Criteria:**
- Given each matrix row, then a test pins it.
- Given the auth e2e specs, when they run in chromium, firefox, msedge and webkit, then they pass with 0 failed, flaky or skipped.

## Implementation Notes

- `SessionExpiry.remember(href)` holds the first-page rule; `expire` now calls it, so the two cannot drift. It sets no user and no waiter.
- The guard reads the query from `window.location.search` inside its effect, not `useSearchParams`: the guard sits in the root layout, and `useSearchParams` there would need a Suspense boundary around the whole app. `followGuard(decision, router, href?, recorder = sessionExpiry)` and `followGuardAfterLogout(…, now, search?, recorder)` record only when given a page, so the existing guard tests touch no global state.
- A redirect that follows a Log out hold that ran out (aborted navigation) records nothing: the page Log out was leaving is not a deep link. `leaving.lapsed` marks it until the guard next acts on a non-wait decision.
- The front page `/` is not recorded: after Log in it resolves to the saved-plans list anyway, and recording it would add one hop (`/` then `/plans`) to the `goto("/")` → Log in journeys.
- `refreshSessionAs(queryClient, user)` in `lib/api/session.ts` is the shared builder; the effect keeps its name `invalidateSession` and is widened to take the user, so the existing effect stubs still type-check.
- Known side effect: on the demo front page, Demo version now sets the user before the refetch, so `HomePage` replaces `/` with `/plans` while the refetch runs; `afterLoginHref` then replaces again (normally also `/plans`). Before, the two happened in the same tick.

- Review patches (round 1): a guard redirect after a Log out hold that ran out records nothing (`leaving.lapsed`); e2e `uj3 fr40 retro80 a failed session refetch after Log in still opens the next page` in `login.spec.ts`; EXPERIENCE's Create account row and Demo front page paragraph updated.
- Checks: Vitest 1044 passed; tsc, ESLint and trace clean. `npm run e2e -- login session-expiry signup demo-version front-page user-journeys` in chromium, firefox, msedge and webkit: 140 passed before the patches, 144 passed after (0 failed, flaky, skipped). The full e2e suite was not rerun; the backend was not touched, so pytest was not run.

## Spec Change Log

## Review Triage Log

Three layers: blind hunter (floor 7, 12 findings), edge-case hunter (2), verification gap (1 gap, 1 other).

| # | Source | Finding | Verdict | Route |
|---|--------|---------|---------|-------|
| 1 | blind + edge | After an aborted Log out navigation the 15 s hold expires and the guard's redirect records the page being left; the next Log in (any user) opens it instead of the saved-plans list | medium | patch: a redirect that follows a Log out hold records nothing; Vitest for the expired hold. |
| 2 | VG + blind | No test checks that the real pages wire `refreshSessionAs`: a page reverted to bare `invalidateQueries` still type-checks and passes | medium | patch: e2e in `login.spec.ts` where the session refetch after Log in fails and the planner still reaches `/plans`. Create account and Demo version share the same one-line wiring. |
| 3 | blind | EXPERIENCE's Create account and Demo version rows still promise the saved-plans list, though both now open a recorded page | low | patch: update both rows. |
| 4 | blind | The front-page rule lives in `followGuard`, so a 401 on `/` (through `expire`) still records `/` | low, rejected | The 401 path records `/` as before this change; after Log in `/` opens the saved-plans list anyway. |
| 5 | blind | Demo version after a recorded deep link navigates twice (`HomePage` → `/plans`, then the link) | low, rejected | Needs a deep link, then the demo front page, then Demo version; the final page is the recorded link. |
| 6 | blind + VG | `sprint-status.yaml` set to `done` before the gate | false | It lands in the same commit, after the four-browser gate. |
| 7 | blind | The R10 waiver is not noted in the retro or sprint-status text | low, rejected | The decision is in this spec's frozen block and the session log; the action text is historical. |
| 8 | blind | The timer reads `window.location.search` up to 15 s after the effect captured `pathname` | false | A pathname change re-runs the effect and clears the timer; a query-only change records the page that is open. |
| 9 | blind | `invalidateSession` keeps its name though it now sets the user first | low, rejected | Cosmetic; the doc comments say what it does. |
| 10 | blind | A 401 on the session refetch after Log in reads the just-set user as the expired user | low, rejected | A 401 right after a successful Log in (cookie not stored) went to `/login` before too; no command is held at that point. |
| 11 | blind | `AuthGuard`'s `window.location.search` and the default recorder are covered only by e2e | low, rejected | The deep-link e2e runs in four browsers; Vitest has no DOM. |
| 12 | blind | The Verification e2e list is a placeholder and Code Map line numbers shifted | rejected | Fix is a spec edit; the gate runs `login session-expiry signup demo-version front-page user-journeys`. |
| 13 | blind | `followGuardAfterLogout` has three trailing optional parameters | low, rejected | Style; both callers pass them explicitly. |
| 14 | edge | `usePathname() ?? ""` could record `""` and `afterLoginHref` would return `""` | low, rejected | In the App Router `usePathname()` always returns a path on a rendered page. |

## Verification

**Commands:**
- `npm run test:web && npm run typecheck && npm run lint && npm run trace` -- clean
- `npm run e2e -- <the auth, login, session and demo specs>` (all four browsers) -- run by the orchestrating session only; the implementer starts no server on ports 3000/8000.
