---
title: 'Demo version asks before switching a logged-in user to demo'
type: 'feature'
created: '2026-12-09'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** On the public deployment (FEATURE_AUTH and FEATURE_DEMO on) the landing page shows Demo version to every session (spec-landing-page-never-skipped). A user logged in with their own account (not `demo`) who presses it is silently switched to the shared `demo` account (open point from log 824-2026-12-09-22-03-27-forsiden-hoppes-aldri-over).

**Approach:** Decision by Justas (2026-12-09): ask first. When the session's user is set and is not `demo`, Demo version opens a confirm dialog — title "Switch to the demo account?", body "You are logged in as <username>. Demo version logs you out and logs you in as demo. To come back, log in again with your own password.", buttons Cancel and Switch. Cancel (or Escape) closes it, changes nothing and returns focus to the Demo version button; Switch runs today's Demo version flow. A logged-out visitor and a session already logged in as `demo` see no dialog (unchanged). The Log in page's Demo version (reachable by URL while logged in) behaves the same way. Reuse `components/common/confirm-dialog.tsx` (non-destructive, primary Switch). Body text renegotiated by Justas after review round 1 (2026-12-09): plans are shared by every user, so "Your own plans stay saved." was misleading; the body now says what is lost and how to return.

</frozen-after-approval>

## Implementation Notes

- `frontend/modules/auth/api.ts`: `DEMO_USERNAME`, `DEMO_SWITCH_TITLE`, `DEMO_SWITCH_CONFIRM`, `demoSwitchQuestion(user)` and the pure `demoSwitchFrom(user)` (null for logged out, `demo` in any case, or an unread session).
- `frontend/modules/auth/demo-switch-confirm.tsx` (new): `useDemoSwitchConfirm(runDemo)` reads the session, returns `press`, `openerRef` and the `ConfirmDialog` (non-destructive, Switch). One hook for both buttons (DRY). Focus goes back to the opener by hand in `onCloseAutoFocus`, because Safari does not focus a clicked button and radix would have no opener to return to.
- `frontend/modules/auth/demo-version-button.tsx` and `frontend/modules/auth/login-page.tsx`: the button's click is `press`, the button gets the ref (`buttonRef` / `demoRef`), the dialog renders next to it. The hook is called before Log in's `isPending` early return.
- Tests: `frontend/tests/auth.test.tsx` (`fr50_demo_version_asks_first_only_when_another_user_is_logged_in`, `fr50_demo_switch_confirm_names_the_user_and_keeps_their_plans`; unit tests run in Node, so the clicks are in e2e), `frontend/e2e/front-page.spec.ts` (`fr50 uj5 Demo version asks before switching …`: Cancel, Escape, Switch, demo not asked, Log in page asks too).
- EXPERIENCE.md: the demo front page paragraph records the decision.
- Surprise: running prettier reformatted the files to 80 columns; the project has no prettier config, so the files were restored and the edits reapplied by hand.


## Review Triage Log

Review round 1 (blind hunter):

- medium — "Your own plans stay saved." misstates the app: plans are shared by every user (FR-50, `LOGIN_LEAD`). Body text renegotiated by Justas; now "… logs you out and logs you in as demo. To come back, log in again with your own password." (patched)
- medium — the body did not say what is lost (the own session). Same root cause as above; fixed by the new text. (patched)
- low, rejected — Log in and Create account also replace an own session without asking: both are deliberate acts with credentials; the decision covers only Demo version.
- false — spec lacks baseline_commit, Verification and an I/O matrix: the oneshot route deletes those sections by design; status was pre-finalize.
- low — the static-render unit assertion could never fail (closed AlertDialog renders nothing): assertion removed; the hook's branching is covered by e2e, the pure `demoSwitchFrom` by unit tests. (patched)
- low — e2e `toHaveCount(0)` ran after navigation: removed; reaching `/plans` without pressing Switch plus the POST count proves no question. (patched)
- low — the Log in page part checked less: added Cancel-focused, URL still `/login`, no POST after Cancel, and Escape. (patched)
- low, rejected — the decision reads the cached session (staleTime Infinity): only wrong when another tab changed the login since this page loaded; rare, and the fix (refetch on press) adds a round trip.
- low, rejected — `"demo"` repeated on the frontend: the username is public (README) and fixed by the seed; an `is_demo` session flag is more API for no user gain.
- low, deferred — `DemoFooter` on Log in builds its own Demo version button instead of reusing `DemoVersionButtonView` (pre-existing duplication).
- low — EXPERIENCE.md said "(user decision 2026-12-09)" twice in a row: merged. (patched)
- low — uneven comment wrap in `demo-version-button.tsx`: rewrapped. (patched)
