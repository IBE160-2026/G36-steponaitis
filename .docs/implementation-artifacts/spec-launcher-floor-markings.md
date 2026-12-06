---
title: 'Launcher: floor markings (design L4)'
type: 'feature'
created: '2026-12-06'
status: 'done'
baseline_commit: 'f1be01c2806b5dc716944d03719e830c9003cdff'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/planning-artifacts/ux-designs/ux-Project-2026-11-11/mockups/features-menu.svg'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The user picked design L4 "Floor markings" for the launcher (2026-12-06). The app still draws the white flow map drawer with plated columns, a Plans band and big OVR/B/A/LBL plates, so the UI does not match the design of record in DESIGN.md, EXPERIENCE.md and `mockups/features-menu.svg`.

**Approach:** Re-skin only the blank-query body and the frame of the drawer. The data, search, typed results, actions, confirm, `inert` handling and the shortcut stay as they are.

## Boundaries & Constraints

**Always:**
- The drawer is a pale `ground` floor under the toolbar, over a lighter ink scrim (about `ink/30`).
- The top row holds the search field (focused on open), the hint "Actions are found by search" with "Try “round 2”, “apply all”, “undo” or “reset”.", and a Close button (`Dialog.Close`, label "Close", with a visual `Esc` hint).
- Under the top row is one sentence:
  - With a current step: "You are at step N of 7, **Name**, in the plan **Plan**. The steps run left to right along the tape."
  - Off a step (Overview, Before/after, Settings…): "You are in the plan **Plan**. …"
  - The "in the plan …" part is left out until the summary loads.
- From `xl` up there is one straight tape behind the seven steps: an 8px `brand-mark` yellow core with a 1.5px ink edge and an arrowhead at the right, `aria-hidden`.
- Each step's marker sits on the tape: an ink disc with a check (Done), a pin with a "You are here" tag above the tape (current; decorative, `aria-hidden`), or a small white ring with an ink edge (otherwise).
- Each step stays `role="group"` `aria-label={name}`. Its single link covers the whole marking, in this text order: the large Barlow step number in `ink-muted`, the code small beside it, the name, the state word and the count lines.
- The current step's link and any hovered or focus-visible step get the white plate: `surface` background with a 1.5px ink ring. A focus ring stays visible.
- One dashed zone below the steps holds three parts:
  - **Plan:** the open plan's name and meta. It is not a link.
  - **Switch plan:** a roving group with that name, holding the other recent plans and then the `BAND_ENTRIES` as plain links (name only).
  - **Views:** a roving group, `PLATES_LABEL = "Views"`, with Overview, Before/after and Location labels as plain links (name only) and the caption "Pages beside the steps, not steps themselves".
- Below `xl` the steps wrap (4 or 2 columns), the tape is hidden, and the state words carry the state.
- Test names carry their IDs (ux_dr7, ux_dr8, uj8).

**Never:**
- Change `launcherResults`, `LAUNCHER_ACTIONS`, `BAND_ENTRIES` or `PLATE_ENTRIES` data or search matching (codes stay searchable).
- Add icons to the icon set (the zone links are text-only).
- Use buttons inside step groups.
- Touch the toolbar or the flow bar.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| On a step | Recommendations open, summary loaded | Sentence names step 3 and the plan; REC link on the white plate with `aria-current="step"`; pin over REC | N/A |
| Off a step | Overview open | Sentence "You are in the plan …"; no plate, no pin | N/A |
| Summary loading | `summary` undefined | Steps show links and states without counts; sentence without the plan part; no Plan block | N/A |
| Typed query | "mov" | Body replaced by the grouped results list, unchanged | No match text unchanged |
| Minimum width | 1280px (xl) | Seven steps in one row on the tape with markers; no horizontal scroll | N/A |
| Narrow (< xl) | 1024px wide | Steps wrap; tape and markers hidden; state words carry the state; no horizontal scroll | N/A |

**Decision (user, 2026-12-06):** the tape shows from 1280px (Tailwind `xl`, the app's minimum width); the steps wrap without the tape only below 1280px. This replaces the earlier matrix row that put 1280px among the narrow widths.

**Decision (user, 2026-12-06):** the actions hint's run example follows the plan's round: “round N+1” for a plan on round N (“round 1” on a new plan, “round 2” after round 1), so it always finds the run action. The other examples stay “apply all”, “undo” and “reset”.

</frozen-after-approval>

## Code Map

- `frontend/modules/launcher/launcher.tsx`:
  - Rewrite the blank-query branch of `LauncherBody` (around :441): `StepDisc` and `StepColumn` become the floor markings, `PlansBand` becomes the "Switch plan" group and `PlatesBand` becomes "Views". Add the sentence and the dashed zone.
  - In the `Dialog.Content` frame (:666-709), change the overlay opacity and the background to `bg-ground`, and add the hint and Close to the search row.
  - Reuse `RovingGroup`, `preventAnd`, `ENTRY_LINK`, `plateMeta` and `RECENT_PLANS_MAX`.
  - `ResultsList` and everything from `hrefOf` down keep their behaviour.
- `frontend/lib/launcher/index.ts:255`: `PLATES_LABEL` becomes "Views". Update the comment at the top of the file and the `PLATE_ENTRIES` comment, which mention "plates" and "band".
- `frontend/app/globals.css`: tokens already exist: `--color-ground`, `--color-brand-mark` (#F0B323), `--color-ink-muted`, `--color-selected-tint`, `--color-border`. `--color-launcher-rail*` become unused; remove them if nothing else uses them.
- `frontend/tests/launcher.test.tsx`:
  - The `column()` helper at :110 slices to the next `role="group"`; keep the step groups adjacent.
  - Update :169 ("Views").
  - Update :385-415, where the views links' text no longer contains a code: assert the names and hrefs.
  - Assert the sentence, the Close button and the "Switch plan" group.
  - :384 and :428 pin the text order "N CODE Name State counts"; keep that order.
- `frontend/e2e/support/launcher.ts:29-38`: `openPlate` matches `/^OVR/`, `/^B\/A/` and `/^LBL/`. Map the codes to the names (`Overview`, `Before/after`, `Location labels`, exact). Keep its callers' signatures.
- `frontend/e2e/launcher.spec.ts`:
  - :57-65: the group is now "Views", with 3 links named by view name.
  - :149: a Close button now sits between the search field and the steps, so the REC link is the 4th `pressTab`.
  - Add a check that Close closes the drawer and returns focus to the grid button.
- `frontend/e2e/user-journeys.spec.ts`:
  - :1243-1249, :1426 and :1488 use `/LBL/` link names; change them to "Location labels".
  - Step-group assertions stay.
- `.docs/planning-artifacts/ux-designs/ux-Project-2026-11-11/DESIGN.md`, Launcher text: remove "each with its UI icon" (the links are text-only).

## Tasks & Acceptance

**Execution:**
- [x] `frontend/lib/launcher/index.ts` -- `PLATES_LABEL` = "Views"; update the comments -- the spine names the group Views.
- [x] `frontend/modules/launcher/launcher.tsx` -- floor-markings body, sentence, dashed zone, drawer frame with hint and Close -- the design of record.
- [x] `frontend/app/globals.css` -- drop `launcher-rail` tokens if unused -- no dead tokens.
- [x] `frontend/tests/launcher.test.tsx` -- update for Views, name-only links and Switch plan; add `ux_dr7_…` tests for the sentence (on a step, off a step, no summary), Close, and the current step's `aria-current` -- covers the I/O matrix.
- [x] `frontend/e2e/support/launcher.ts`, `frontend/e2e/launcher.spec.ts`, `frontend/e2e/user-journeys.spec.ts` -- link names, Tab count, Close check -- keep the four-browser gate green.
- [x] `DESIGN.md` -- text-only zone links -- the spine matches the build.

**Acceptance Criteria:**
- Given an open plan on Recommendations, when the launcher opens, then focus is in the search field, the floor shows the sentence, the tape with markers and the seven steps, and REC is on the white plate.
- Given the launcher is open, when the planner tabs from the search field, then focus goes to Close and then to the step links in flow order, with a visible focus plate.
- Given the launcher is open, when Close is clicked or `Esc` is pressed, then the drawer closes and focus returns to the grid button.
- Given the Views group, when ↓ is pressed on Overview, then focus moves to Before/after.

## Implementation Notes

- The build follows L4 at 1440×900 and at 1280px. Below 1280px the steps wrap into 4 or 2 columns, and the tape, the markers and the "along the tape" clause hide (user decision: the tape shows from 1280px).
- The "You are here" tag above the tape draws its words with CSS (`after:content-[attr(data-tag)]`). The state line already says them as text, so `getByText("You are here")` inside a step group keeps a single match. e2e checks the `::after` content.
- The actions hint's run example comes from `actionsHintExamples(current_round)`: “round N+1”. Before the summary loads, the hint leaves the run example out.
- The where-you-are sentence has `id="launcher-where"` and describes the dialog. It renders nothing when you are off a step and the summary has not loaded.
- The `launcher-rail` colour tokens were removed from `globals.css` and the DESIGN.md front matter. `launcher-plate.code` is now `ink-secondary`, because `ink-muted` is too low in contrast for 11px text on `ground`.
- Close sits between the search field and the steps in the Tab order, so the REC link is the 4th `pressTab`.

## Spec Change Log

## Review Triage Log

| # | Source | Finding | Verdict | Evidence | Route |
|---|--------|---------|---------|----------|-------|
| 1 | verification-gap | Plate assertions cannot tell current/focused/idle steps apart | medium | Pre-verified: only the focused REC link's white background is asserted | patch |
| 2 | verification-gap + blind | Narrow test checks only the pin, not the tape or the sentence tail | medium | Pre-verified; `Tape` and `ALONG_THE_TAPE` have their own `hidden xl:*` wrappers | patch |
| 3 | verification-gap | Actions hint and the field's `aria-describedby` untested | medium | Pre-verified: no test reads the hint | patch |
| 4 | verification-gap | Pin tag words (CSS `::after`) untested | low | Pre-verified: `toBeVisible` passes on the icon alone | patch |
| 5 | edge + blind | Where-you-are `<p>` empty off a step before the summary loads | low | `where` is null when there is no step and no summary; an empty row shows below xl | patch |
| 6 | edge | Long unbroken plan name overflows the sentence | low | The sentence `<p>` has no `break-words`, unlike PlanBlock (`truncate`) | patch |
| 7 | edge + blind | Hint example “round 2” finds nothing unless the plan is on round 1 | medium | The run label is `Run round ${current_round + 1}`; the copy was frozen, so the user decided: follow the plan's round | patch (after the intent decision) |
| 8 | edge + blind | `tops()` falls back to -1, so the row checks can pass on missing boxes | low | `boundingBox() ?? -1` in launcher.spec.ts | patch |
| 9 | blind | Step code drawn in ink-secondary, DESIGN says ink-muted | low | ink-muted is about 4.2:1 on ground, too low for 11px text; the build is right, so the design token is corrected | patch (DESIGN.md) |
| 10 | blind | Drawer height of 448px not enforced | false | DESIGN says “about half the screen”; at 1280×800 the drawer ends near 490px, content-sized as intended | reject |
| 11 | blind | Sentence not announced as the dialog's description | low | `Dialog.Content` has `aria-describedby={undefined}`; a fixed id on the sentence fixes it | patch |
| 12 | blind | Hint constants not built from `LAUNCHER_ACTIONS`; no end punctuation | low | Copy stays stable unless the actions change; covered for the round by #7 | reject |
| 13 | blind | Old names (`PLATES_LABEL`, `openPlate`, `column()`, `band`) after the rename | low | Developer-only naming; renaming exported identifiers is more than a direct correction | reject |
| 14 | blind | `TAPE_TOP` comment says centre line but is the top edge; marker offsets are magic numbers | low | The comment is wrong (top edge at 42px); the offsets are tied to fixed sizes | patch (comment only) |
| 15 | blind | Pixel font sizes bypass `type-*` tokens | low | Matches the mock's sizes; no type token at 48px; refactor more than a correction | reject |
| 16 | blind | `PlanBlock` repeats the `ZoneLabel` class string | low | Same string in two places; one shared constant fixes it | patch |
| 17 | blind | Pin tag text lives in CSS | low | Deliberate: the tag is `aria-hidden` decoration and keeps `getByText` unambiguous; #4 tests it | reject |
| 18 | blind | No unit tests for Done/open markers, Tape `aria-hidden` | low | Markers are `aria-hidden` decoration; e2e #2 covers the tape | reject |
| 19 | blind | Close button has no hover state | low | Every other drawer control has one; one hover class fixes it | patch |
| 20 | blind | New imports out of alphabetical order | low | No lint rule; cosmetic | reject |

## Verification

**Commands:**
- `npm run lint && npm run typecheck` -- expected: clean.
- `npm run test:web` -- expected: all pass.
- `npm run trace` -- expected: no core FR without a test.
- `npm run e2e` -- expected: chromium, firefox, msedge and webkit all pass with 0 failed, 0 flaky and 0 skipped (run by the orchestrating session).

**Manual checks:**
- Screenshot the open launcher at 1440×900 on Recommendations and compare it with `mockups/features-menu.svg`.
