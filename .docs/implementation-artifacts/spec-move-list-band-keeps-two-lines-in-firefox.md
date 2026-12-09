---
title: 'Move list: a ROUND band keeps two lines on its page in Firefox'
type: 'bugfix'
created: '2026-12-09'
status: 'done'
baseline_commit: '656e13189c1e742e06dd6d26d2ef35d71c1ba808'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 8.4 wants a ROUND band on the printed move list to keep at least two lines on its page. It does this with `break-after: avoid` on the band row and on the first line of a longer round. Firefox ignores `break-after: avoid` between table rows. This is the Story 8.4 open point, confirmed on 2026-12-09:
- In a Firefox 162 print-to-PDF sweep, the ROUND 2 band was pushed to every position near a page end with a spacer row (81 positions).
- At 21 of them the band ended the page alone or with only one line.
- Chromium had no bad positions.

**Approach:** In `RoundBody`, put each round's band row and its first two line rows (or fewer, if the round is shorter) in their own `<tbody>` that has `break-inside: avoid`. The round's remaining lines go in a second `<tbody>`. This was tried in the page through the DOM only, with the same sweep:
- Firefox went from 21 of 81 bad positions to 0 of 51.
- Chromium stayed at 0 bad.

The existing `break-after-avoid` classes stay, because Chromium honours them.

Page numbers in Firefox: Firefox 162 does not draw `@page` margin boxes, even with `layout.css.margin-rules.enabled`. Justas decided on 2026-12-09 that Firefox's own print footer supplies the page numbers ("Print headers and footers", on by default). The app's code does not change for this. Only the comments that call the page numbers best effort are updated to say this.

</frozen-after-approval>

## Implementation Notes

- **Structure:** each round renders one or two `<tbody>` elements.
  - The first is `<tbody data-round={n} className="break-inside-avoid">` and holds the band and the first two lines. It stays the only element carrying `data-round`.
  - The second is `<tbody data-round-rest={n}>` and holds lines 3 and later. It is rendered only when the round has more than two lines.
- **Unchanged:** `data-round-band`, `data-move-line`, the row classes and the response order. Split the existing `round.lines.map` row into a small `LineRow` component so both bodies use it.
- **Accepted trade-off:** the band's `<th scope="rowgroup">` now covers only its own body. In a long round, lines 3 and later lose that header association for screen readers. The band is a print divider and the Round column repeats the round on every line, so no information is lost.
- **Tests:**
  - `frontend/tests/move-list.test.tsx`: update `fr38_bands_per_round…` for the new tbody attributes. Add `uxdr52_band_and_first_two_lines_share_an_unbreakable_body`, covering rounds with 1, 2 and 3 or more lines.
  - `frontend/e2e/move-list-print.spec.ts`: in print media, the first band's parent tbody computes `break-inside: avoid` and holds the band plus `min(2, lines)` lines. This runs in every project.
  - Playwright's Firefox cannot print to PDF, so the page-end behaviour itself stays covered by the manual sweep.
- **Comments:** update the page-number wording in the `globals.css` print block and in the `move-list-page.tsx` header comment.
- **Built:**
  - `RoundBody` now renders a `<tbody data-round class="break-inside-avoid">` holding the band and the first two lines (`BAND_KEEPS = 2`).
  - Lines 3 and later go in `<tbody data-round-rest>`, which is rendered only when there are more than two lines.
  - The new `LineRow` component is shared by both bodies.
  - Updated the comments in `move-list-page.tsx` and `globals.css`.
  - Tests: `fr38_bands_per_round…` regex updated; new `uxdr52_band_and_first_two_lines_share_an_unbreakable_body`; `uj2 nfr9 prints the move list…` now checks the first round's head body: `break-inside: avoid`, one band, `min(2, lines)` lines.
- **Sweep on the built code (dev server):**
  - Setup: plan "Print check Firefox" (333 moves, 3 rounds). A spacer `<tbody>` is inserted before ROUND 2's head body, and each spacer height is printed to A4 PDF through WebDriver BiDi.
  - Firefox 162: 0 of 51 positions bad, crossing the page 11 → 12 break.
  - Chromium (Playwright 1255): 0 of 51 bad.
  - Before the fix, Firefox had 21 of 81 bad.
- **Firefox margin boxes:** a minimal `@page { @bottom-right { content: counter(page) } }` page prints no page numbers in Firefox 162, with or without `layout.css.margin-rules.enabled`.
- **Repeating the sweep (manual; the scripts are not in the repo):**
  1. Install `puppeteer-core` in a scratch folder, not in the project.
  2. Open `/plans/{id}/print` in `/Applications/Firefox.app` (`browser: "firefox"`, headless).
  3. Insert `<tbody data-spacer><tr><td colspan="8" style="height:Hpx">` before `document.querySelectorAll("[data-round-band]")[1].closest("tbody")`.
  4. For H in 5 px steps, `page.pdf({ format: "A4", preferCSSPageSize: true })`.
  5. With PDFKit, check that the page holding "ROUND 2" also holds at least two `^2 \d{7}` lines.

  The position counts differ because the ranges differ:
  - Before the fix: H 300–700 (81 positions). The band was moved with a spacer row inside its own tbody.
  - After: H 250–500 (51 positions), with the spacer as its own tbody. Both ranges cross the page 11 → 12 break.
- **Verification:** `npm run lint`, `npm run typecheck` and `npm run test:web` pass (1076 tests). The e2e gate `npm run e2e` passed 760 of 760 in chromium, firefox, msedge and webkit, with 0 failed, 0 flaky and 0 skipped (30.2 min).

## Review Triage Log

Blind Hunter, one pass, 9 findings:

- `[low]` `[patch]` `keepsNext` hardcodes `index === 0 && lines >= 2` next to `BAND_KEEPS`.
  - Now `index < kept.length - 1`. The result is the same for 2 and follows the constant.
- `[low]` `[patch]` WebKit is never mentioned.
  - The `RoundBody` comment now says WebKit is unverified (Playwright's WebKit cannot print to PDF).
- `[low]` `[defer]` Planning docs (`epics.md`, `ARCHITECTURE-SPINE.md`, `EXPERIENCE.md`) still describe the old rules.
  - Recorded in `deferred-work.md`. The build rules defer edits to planning docs.
- `[medium]` `[patch]` The Firefox footer decision has side effects nobody wrote down.
  - Firefox prints "1 of N" and adds the title, URL and date, and the setting is remembered once unticked.
  - The `globals.css` comment now says so, and the summary reports it to Justas.
  - The decision itself is Justas's and stands.
- `[low]` `[patch]` The e2e test checks only the first round.
  - It now checks every `tbody[data-round]`:
    - the count equals the rounds;
    - each body is `break-inside: avoid` and holds one band and `min(2, lines)` lines;
    - rest bodies are `auto`;
    - the run requires at least one rest body.
- `[low]` `[patch]` The unit test matches the whole attribute string.
  - It now uses `classOf` and checks the `data-round` and `data-round-rest` values separately.
- `[low]` `[patch]` The sweep cannot be repeated, and 81 vs 51 positions is unexplained.
  - The steps and both ranges are now in Implementation Notes.
  - The scripts stay out of the repo, because they need `puppeteer-core` and desktop Firefox.
- `[false]` Open points and status are not reconciled.
  - The session log (sesjonslogg) closes or annotates the `issues.md` points.
  - This spec is a bugfix with no human-only criterion. Justas's eye check of the Firefox PDFs is asked for in the summary.
  - Story 8.4 stays `done`.
- `[low]` `[patch]` The accessibility trade-off is only in the spec.
  - The `RoundBody` comment now says to keep the two bodies, and explains why.
