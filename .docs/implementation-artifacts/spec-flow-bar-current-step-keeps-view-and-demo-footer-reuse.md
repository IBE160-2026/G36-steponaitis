---
title: 'Flow bar current step keeps the view; Log in reuses the Demo version button'
type: 'bugfix'
created: '2026-12-10'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Three open entries in `deferred-work.md`. (1) The flow bar's current-step pill links to the bare step URL, so clicking it on `/plans/A/locations?aisle=3&part=P` drops the query and `RememberPlanView` stores the empty view (source: spec-epic-6-retro-item-51-launcher-and-delete-hand-offs, triage row 11). (2) The Log in page's `DemoFooter` builds its own Demo version button instead of reusing `DemoVersionButtonView` (source: spec-demo-version-asks-before-switching). (3) The Recommendations page ignores Alt+A/K/O without feedback while a change is saving (source: spec-16-0).

**Approach:** Decisions by Justas (2026-12-10): (1) Fix it like the launcher fix of retro item 51: the pill for the step on screen links to the current path and query, in both the wide track and the collapsed popover, so clicking it keeps the view; it counts as "on screen" only when the path is that step's own view (`categories/check` is not Categories' own view). Every other pill keeps its bare step URL. (2) Reuse `DemoVersionButtonView` in the Log in footer with no visible change; the demo-switch confirm still returns focus to the button. (3) Dropped for good: keyboard use is not important; close the entry as won't-fix, no code change.

</frozen-after-approval>

## Implementation Notes

- `frontend/lib/view-state/steps.ts`: `isStepView` moved here from `modules/launcher/launcher.tsx` (the toolbar in `components/common` may not import a module).
- `frontend/lib/view-state/urls.ts`: new `stepOnScreenHref(pathname, search)` (current URL on a step's own view, else undefined) and `stepLinkHref(planId, step, currentStep, currentHref)`; the launcher and the flow bar both use them (DRY). The launcher's `onStepView` prop is gone: `PlanLauncher` computes `currentHref` with `stepOnScreenHref`.
- `frontend/components/common/app-shell/toolbar.tsx`: new `PlanFlowBar` reads the query (`useSearchParams`) inside its own Suspense boundary; the fallback is the flow bar with bare step URLs, as before.
- `frontend/components/common/app-shell/flow-bar.tsx`: the current step's `Link` has `scroll={false}`, so a click on the page already on screen does not move it. Next's router replaces (not pushes) a history entry when the target equals the current URL.
- `frontend/modules/auth/login-page.tsx`: `DemoFooter` renders `DemoVersionButtonView` (`className="w-full"`, `buttonRef={demoRef}`); its busy reason was already the same text ("Logging in."), so the markup is unchanged (pinned in `tests/auth.test.tsx`).
- Tests: `fr9_flow_bar_step_on_screen_keeps_the_query` (`tests/components.test.tsx`); the UJ-3 reopen e2e clicks the Locations pill with the part panel open and checks the URL and panel stay.
- `deferred-work.md`: the three entries are marked resolved (Alt+A/K/O dropped for good by Justas).
- EXPERIENCE.md flow bar row records the 2026-12-10 decision.
- Review patch: `scroll={false}` was first tied to the current step's state, so from the Category check the Categories link (a different page) would not scroll. `FlowBar` now takes `onScreenStep` (set by the toolbar only when `stepOnScreenHref` gives a current URL), and only that link skips scrolling. The toolbar's Suspense fallback uses `stepLinkHref` too.
- Surprise (first full e2e gate): `uj7 searches for a part, opens its panel and closes it with Esc` failed in all four browsers. With the part panel open, the Parts pill's `href` became `/parts?part=…` and Next prefetched it in production (`_rsc=` request), which the test forbids (opening the panel must not hit the server). The on-screen step's link now has `prefetch={false}` too: the page is already loaded.
- EXPERIENCE.md shortcuts table: `Alt+A`/`Alt+O`/`Alt+K` do nothing while a change is saving (known; not fixed, decision 2026-12-10).
- Verified: Vitest 1093 passed; lint, typecheck, lint:imports, trace, ruff OK; `npm run e2e` 768 passed in chromium, firefox, msedge and webkit (0 failed, flaky or skipped). pytest not rerun: no backend change.

## Review Triage Log

| # | Layer | Finding | Verdict | Evidence / route |
|---|---|---|---|---|
| 1 | blind | `scroll={false}` keyed on state "current" also stops scrolling from the Category check to Categories | low, patched | `stepLinkHref` gives Categories the bare `/categories` there; `FlowBar` now takes `onScreenStep`, set only when the link is the page on screen. |
| 2 | blind | The new e2e click can pass before the navigation settles | low, rejected | The `href` assertion before the click is deterministic and is what fails on the old behaviour (bare URL); the click and panel check only demonstrate it. |
| 3 | blind | The collapsed popover is not tested | low, rejected | Both lists come from the same `items(tone)` with the same `hrefFor`/`onScreenStep`; only the wrapper (`Popover.Close`) differs, unchanged by this spec. |
| 4 | blind | `useSearchParams().toString()` may encode the query differently from the address bar, so Next would push | false | Every native history write (`aisle-mode.tsx`, `locations-page.tsx`, `marking-wall.tsx`, …) builds its URL with `planStepHref`/`URLSearchParams`, the same encoding. |
| 5 | blind | Log in's `SUBMITTING_REASON` and `DEMO_VERSION_BUSY_REASON` are two constants with the same text | low, rejected | Two buttons with their own reasons; `fr50_busy_disables_log_in_and_demo_version` still pins both disabled. |
| 6 | blind | Per-attribute assertions in the auth test duplicate the full-markup check | low, rejected | They name the look the criterion asks for (tertiary, play glyph, full width); harmless. |
| 7 | blind | Spec still `in-progress` while `deferred-work.md` marks the entries resolved | false | The spec is finalized in this same change, before the commit. |
| 8 | blind | EXPERIENCE.md still promises `Alt+A/O/K` with no caveat after the won't-fix | low, patched | Shortcuts table records that they do nothing while a change is saving (decision 2026-12-10). |
| 9 | blind | Toolbar wiring has no unit test; the fallback builds links a second way | low, patched in part | The fallback now uses `stepLinkHref`; the wiring is covered by the UJ-3 e2e `href` assertion. |
| 10 | blind | The pill drops a `#fragment` | false | No plan URL uses a fragment (grep of `app`, `modules`, `lib`, `components`). |
