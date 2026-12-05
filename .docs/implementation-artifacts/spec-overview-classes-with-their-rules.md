---
title: 'Overview: classes with their rules (design B)'
type: 'feature'
created: '2026-12-05'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The plan Overview (the first page after New Plan) is a bare list of facts, counts and settings, and the link to Settings sits alone at the bottom where it is hard to see.

**Approach:** Rebuild `OverviewView` after the user's chosen mockup "B — Classes and their rules together" (2026-12-05, `/private/tmp/claude-501/s/678960850461/scratchpad/overview-designs/variant-b.html`): heading with a plan line (name · round · moves) and a data strip (Data as of, Uploaded, Period); four figure tiles (Parts classified with a mini class strip, Best locations with the BEST tag, Empty best locations, Parts kept in place with the pin); one Settings panel whose heading line holds "Settings", an Editable/Read-only state pill and an "Edit settings" button-link on the same line (user requirement), a lead sentence, then a Movement classes block (bin distribution bar, table of class · rule from the settings · parts · share, total row) beside a side column with Period (Fixed) and Pick group. All six facts, four class counts and six settings rows stay. The app shell and the mockup's toolbar stand-in are untouched.

</frozen-after-approval>

## Implementation Notes

- The mockup is kept in the repo at `.docs/planning-artifacts/ux-designs/ux-Project-2026-11-11/mockups/overview-b.html` (the scratchpad copy named in Intent is temporary).
- `frontend/modules/overview/overview-page.tsx` rebuilt; its copy lives in the new `frontend/modules/overview/copy.ts` (names reused from `PLAN_VIEWS` and `EMPTY_BEST_HEADER`).
- `classRuleText` was added to `frontend/components/common/settings-list.tsx` and now drives both the settings list and the Overview class table.
- Read-only state (no mockup for it): the pill says "Read-only", the link says "View settings", and the lead ends with `SETTINGS_LOCKED`.
- A class with no parts has no bin in the distribution bar. Shares have one decimal; a class with parts below 0.05% shows "<0.1%".
- Phone width: the rule column head shortens to "Rule" and class names do not wrap. Checked on screenshots of the real page at 1280 and 375 px; neither width scrolls sideways.
- Tests: `frontend/tests/plan-views.test.tsx` was rewritten for the new layout, with read-only and share/notes cases added. The e2e locators in `plan-overview`, `best-locations`, `keep-in-place` and `user-journeys` now use `data-overview-figure`, `tr[data-class]` and `data-settings-heading-line`.
- E2E: chromium ran green (17/17) against the reused dev server before the review patches. Later runs could not create plans: the dev database's shared e2e account answered 409 (plan limit). The two user-journey tests could not reach the Overview because the dev server runs in demo mode (`/` shows the front page). The full four-browser gate still has to run on Playwright's own server, which needs port 3000 to be free.

## Review Triage Log

- Class rule logic duplicated from `settingsRows`: medium, patched (`classRuleText` shared).
- Shares can add up to 100.1% against a "100%" total: low, rejected (one-decimal rounding; the total row states the whole). Total row with no parts said "100%": low, patched (`totalShareText`).
- Under 0.05% reads "0.0%": low, patched ("<0.1%").
- Empty plan leaves the bar empty, the "No picks" end label is off when Dead stock is 0, and the minimum bin width exaggerates tiny classes: low, rejected (an import always classifies its parts; the end labels name a direction; the minimum width keeps the glyph window readable, as in the mockup).
- Spec too thin: false (oneshot route, the template allows the short form). Scratchpad path will vanish: low, patched (mockup copied into the repo).
- UX-DR21 and the Story 1.9 AC describe the old overview: deferred (planning docs). Stale e2e intro comment: low, patched.
- "Period" used for two things and the note said "up to Data as of": low, patched (the note names the date). The term stays the settings term.
- "no moves yet" next to Read-only after a run: false (the plan line also shows the round, so a run reads "round 1").
- Copy duplicated existing constants: low, patched.
- Missing helper tests: low, patched (`fr7_overview_share_never_hides_a_class_with_parts`, `fr7_overview_notes_use_singular_and_the_data_date`).
- Tests tied to the exact markup: low, patched (`data-settings-heading-line`). Mixed locator in keep-in-place: low, patched. No e2e test for the read-only state: low, rejected (covered by the unit test).
- Locked text says "Reset the plan" with no Reset on the Overview: false (the "View settings" link opens the page that has Reset).

