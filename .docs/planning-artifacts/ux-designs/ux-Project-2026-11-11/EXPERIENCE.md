---
name: Smart Warehouse Planner
status: final
created: 2026-11-11
updated: 2026-11-16
sources:
  - ../../../../PRODUCT.md
  - ../../prds/prd-Project-2026-11-01/prd.md
  - ./.memlog.md
  - ./DESIGN.md
  - ./mockups/
  - ./.working/concepts/05-bin-wall/
---

# Smart Warehouse Planner — Experience Spine

> Draft (fast path) from concept 05 "Bin Wall", the PRD and PRODUCT.md. Guesses are tagged [ASSUMPTION]. The Open Questions at the end were all closed on 2026-11-16; the answers are written into the body. Requirement numbers (FR-n, NFR-n, UJ-n) and glossary terms refer to the PRD and are used verbatim. This spine does not restate them. The spines win on any conflict with a mock.

## Foundation

- **Form factor:** a single-surface **desktop web app** in current Chrome, Edge and Firefox (NFR-9). There is no phone or handheld surface in v1. Output is **paper**: the move list is printed from the browser.
- **UI system:** none chosen yet. The stack is decided in the architecture step (PRODUCT.md, Stack). Controls are plain, buildable web controls: buttons, tabs, tables, segmented controls, a native `<dialog>`-style modal. Whatever library is picked, it must honour these behaviours and the tokens in `DESIGN.md`.
- **Visual identity:** `DESIGN.md` is the reference. This spine names its tokens and components by path, for example `{colors.best}` or `{components.bin}`.
- **Language:** the UI is in English (NFR-11). Copy uses the PRD glossary terms exactly: best location, pick group, partner, keep in place, "no space", round, data-as-of date, planning copy, move list, outdated recommendation.
- **Scope change carried here (decided 2026-11-13; the PRD records it as FR-42, milestone 2, which also covers changing colours from the Key):** the warehouse view (FR-42) is in the core (milestone 2). It becomes the **Locations view** (aisle bin walls) and the **wall crops in the recommendation detail**. FR-42 is rewritten so occupancy shows by shape plus text, never red/green. Colour stays reserved for movement class.
- **Users in this spine:** the **planner** (in the PRD journeys this is Justas) and the **colleague**, who only meets the printed move list. Login is in the core from milestone 2 (FR-39, FR-40, decision 2026-11-14). In milestone 1 "created by" / "last edited by" show the fixed value `planner` (FR-11); from milestone 2 they show the logged-in user, as the mocks with "Justas" or a "JS" avatar do.

## Information Architecture

The saved-plans list is the start page after login (FR-8, FR-40). Everything else lives inside an open plan, under the always-visible toolbar: plan plate · flow bar · launcher button.

**Naming.** The PRD glossary's **warehouse view** (FR-42) is shown as the **Wall** mode of the Locations step (page title "Locations") and as the wall crops in the recommendation detail. This spine calls it "the wall". The `legend` component is labelled **Key** in the UI, and UI-facing text says "Key". UI labels that are not glossary terms map to the PRD like this: **Other location ▾** is FR-31's "apply a recommendation with another suggested location"; the **Kept in place** tab lists the latest run's recommendations whose part is kept in place (FR-32); **Put together** is FR-51's drop on an occupied location without a swap; **Moves touching aisle A** lists the moves whose from- or to-location is in that aisle; **Selected** in the Key is the selection colour (FR-42).

| Surface | Reached from | Purpose | Flow step |
|---|---|---|---|
| Log in | Demo front page "Log in"; any page while logged out; after Log out | Username and password (with Show), a link to Create account and, on the public deployment, **Demo version** (FR-50). Wrong details show one alert, "Wrong username or password. Check both and try again.", never saying which was wrong; the username is kept, the password is cleared and focused. After Log in or Demo version: the saved-plans list, or the page that was opened while logged out (a deep link opens again, query and all), or the page that was open when the session ended (FR-40). → [log in sheet](./mockups/login.svg) | — |
| Create account | Demo front page "Create account"; Log in page link | Username (unique, letters and numbers; hint "Letters and numbers. Must not be taken."), Password with Show, and Repeat password, since there is no password reset (FR-39). Checked on submit; focus moves to the first error: "That username is taken. Try another." / "The passwords don’t match." Then logged in on the saved-plans list, or on the page that was opened while logged out or open when the session ended (FR-40). → [log in sheet](./mockups/login.svg) | — |
| Saved-plans list | After login or Demo version; launcher **SAV**; plan plate menu | All plans, most recently edited first (FR-8): name, data-as-of date, upload date (FR-7), created/edited by and at; New Plan; delete | — |
| New Plan | Saved-plans list "New Plan"; launcher **NEW** | Name, three files *or* "Or reuse the import of a saved plan"; import errors | — |
| Plan overview | Launcher plate **OVR** (not a flow step since 2026-12-02); after a successful import | Design B "Classes and their rules together" (user decision 2026-12-05, → [overview](./mockups/overview-b.html)): heading **Overview** over a plan line ("Spring re-slot 2026 · round 0 · no moves yet") and a strip with Data as of, Uploaded and Period; four figures (Parts classified with a small class strip, Best locations with the BEST tag, Empty best locations "of N best locations", Parts kept in place with the pin); then one **Settings** panel whose heading line holds the state pill **Editable** / **Read-only** and, on the same line, the button-link **Edit settings** (**View settings** once the plan has a run or a move) to Settings. Under it a sentence saying the class counts were computed with these rules, then the movement classes as a row of bins sized by part count and a table of class, rule ("24 or more picks"), parts and share with an All parts total; beside it Period (Fixed) and Pick group. Every value is read-only here | — |
| Parts (ranked roster) | Flow step 6; **PRT**; search | Every part ranked by picks, filter by class, keep in place, open the part panel | 6 |
| Locations: **wall** (default) and list | Flow step 1; **LOC**; search; "Show on the Locations wall" | **One aisle \| Whole warehouse** switch. One aisle: aisle tabs A–I, the open aisle as a bin wall at full width, the moves touching it in a drawer under the wall. Whole warehouse: all nine aisles as small walls with the selected move as one route. Tooltip per location; "Open as list" gives the FR-14 table. → [one aisle](./mockups/warehouse-layout.svg) · [whole warehouse](./mockups/warehouse-whole.svg) | 1 |
| Pick groups | Flow step 5; **GRP** | Page heading "Overview of parts often picked together" (the step keeps the name Pick groups). A data table (not the roster): part A, part B (number and description), shared jobs, current location of each part (the location code, or "No current location"; a part with stock in more locations has "Other locations: …" on a second line), Same aisle / Different aisles (FR-20). Sorted by shared jobs, most first; ties by the lower part number, then the higher, as in FR-26 | 5 |
| Best locations | Flow step 2; **BST**; "Edit best-location marks" on the wall | Mark and unmark on the wall (whole aisle / level / single location), with the best counts and Reset (one aisle or all) | 2 |
| Recommendations | Flow step 3; **REC** | List and detail: state tabs (Open · Applied · Kept in place · Outdated · No space) with rule bands inside; apply / other location / keep in place, apply all, undo, run, reset; **recommendation detail** with the reason sentence and the wall crops → [recommendations interface](./mockups/interface.svg) | 3 |
| Before/after table | Launcher plate **B/A** (not a flow step since 2026-12-02); "Before/after table" link | Per aisle and total: moves in and out, fast-moving in best locations, pick groups in the same aisle, occupied, empty, empty best locations, and the fast-moving parts' average column (a dash when there is none) | — |
| Move list print view | Flow step 7; **MOV** | Screen preview plus browser print; black and white | 7 |
| Settings | Launcher **SET**; plan overview | **Settings** (the glossary term): the analysis settings of this plan (FR-18). While the plan has no run and no move (user decision 2026-12-03), the three class limits and the pick-group minimum are labelled number inputs ("Fast-moving: lowest number of picks", "Medium-moving: …", "Slow-moving: …", "Pick group: lowest number of shared jobs"), each with its range beside it ("30 or more picks", "6–29 picks", "5 or more shared jobs"), which follows what is typed; the period and Dead stock are text. **Save** sends the four numbers as one change and a toast says what it did ("Settings saved. 36 parts changed movement class. The plan has 127 pick groups."); **Discard changes** puts the plan's numbers back. Save is disabled with "No changes to save." while the numbers are the plan's own, and with "Saving the last change…" while a change is being saved. A wrong number is not sent: its sentence shows under the field, which gets the focus ("Enter a whole number from 1 to 1,000,000.", "The medium-moving limit must be lower than the fast-moving limit.", "The slow-moving limit must be lower than the medium-moving limit."). Once the plan has a run or a move, the numbers are read-only text with "The settings can be changed only before the first run or move. Reset the plan to change them." and a **Reset…** button that asks the Reset plan confirm; after the reset the form is editable and its first input has the focus. Numbers that were typed but not saved do not vanish silently: they stay in the form when the planner leaves Settings and comes back in the same tab, until they are saved or discarded, the plan is reset from the page, or the plan gets a run or a move. Leaving the page with such numbers, by a link, the launcher or the browser's Back or Forward, shows one toast, "The settings were not saved. The numbers you typed are still on the Settings page.", with the action **Open Settings**; while the numbers differ from the plan's, the browser asks before the page is reloaded or closed. No toast when nothing was typed, after a save or after Discard changes. Both states end with "Changes apply to this plan only. A new plan starts with the values in the config file." The overview shows the settings read-only and links here with **Edit settings** (**View settings** when locked) on the Settings heading line (user decision 2026-12-05). Colours are not settings: they are changed only from the wall's Key (FR-42; see Warehouse wall) | — |
| Launcher (features menu) | Toolbar grid button; `Ctrl+K` / `⌘K` | **Floor markings** (user decision 2026-12-06, design L4): a pale floor drops from the toolbar over half the screen; a search field on top, one sentence saying where you are, then the seven steps painted along one yellow floor tape with their number, code, name, state (Done / You are here / Output) and live counts (no actions: those are found by search); below, one dashed zone with the open plan, Switch plan (other saved plans, Saved plans **SAV**, New Plan **NEW**, Settings **SET**) and Views (Overview **OVR**, Before/after **B/A**, Location labels **LBL**) as plain links (the Keyboard box was removed on 2026-12-06: it was not useful) → [features menu](./mockups/features-menu.svg) | — |
| Part panel | Search result, roster row, tooltip part line, recommendation | One part: class and picks, locations and stock, pick groups and partners, keep in place, Manual move… | — [ASSUMPTION] |
| Manual move dialog | Part panel, location tooltip, list row action | From-location (if the part has several), to-location, confirm | — |
| Drop dialog | Dropping a dragged bin on the wall (FR-51) | Which parts move, then Move, or Swap / Put together on an occupied location; keep-in-place warning. The Manual move dialog asks the same Swap / Put together question for an occupied to-location | — |

**Later (stage 2, after the milestone 2 gate), shown in the launcher as empty slots marked "Coming in stage 2":** category settings and category check (**CAT**), location label print view (**LBL**). The concept's separate **WHV** "Warehouse view" plate is retired, because the warehouse view is now the core Locations wall.

**Flow order (user decision 2026-12-02).** The flow bar and the launcher columns list seven steps in this order: Locations, Best locations, Recommendations, Categories (**CAT**, flow step 4: keyword rules, aisle categories and the Category check), Pick groups, Parts, Move list. Overview and Before/after are no longer flow steps: they are launcher plates beside Location labels (**OVR**, **B/A**, **LBL**) and are found by search. A new plan still opens on Overview. The mockups and the journeys below still show the earlier eight steps (Overview first, Before/after seventh).

**Navigation model.** The flow bar is navigation, not a wizard. Any step can be opened at any time, and the check marks only report state. The launcher is the full map. The plan plate opens a small menu: switch to a recent plan, "All saved plans", "New Plan from this import" (FR-2) [ASSUMPTION]. Modals stack at most one deep. The avatar at the right end of the toolbar opens the user menu: "Logged in as" with the username ("demo" after Demo version) and **Log out**, which returns to Log in, or to the demo front page on the public deployment (FR-40).

**Demo front page (public deployment only).** The [demo front page](./mockups/landing.svg) is the first page of the public demo deployment (NFR-5; redesigned 2026-11-14 as layout B, "Follow one part"). It says in one line what the tool does ("Every move comes with a reason."), and its four numbered panels follow one demo part from its export row, to its movement class, to the planner's choice (Apply or Keep in place), to its line on the printed move list. It has three actions: **Log in** (primary), **Create account** (FR-39, FR-40) and **Demo version** (FR-50), which skips the login page and opens the saved-plans list (or the page that was opened while logged out or open when the session ended) as the seeded demo account. Opening the app (not a reload, not a tab opened from an app page) always starts on the demo front page, signed in or not, and a page opened by link opens after Log in, Create account or Demo version. Someone logged in with their own account (not `demo`) who presses Demo version, here or on Log in, is asked first: "Switch to the demo account?" with "You are logged in as <username>. Demo version logs you out and logs you in as demo. To come back, log in again with your own password.", Cancel (focused; it and Escape change nothing and return focus to Demo version) and Switch; a logged-out visitor or `demo` is never asked (user decisions 2026-12-09). In the app a demo visitor is simply that account: the user menu shows its username and Log out. The header holds only the name and a "How it works" button that opens a dialog with the steps, the three rules and how many rounds; Escape or Close returns to the page (user decision 2026-12-05). There is no README or demo-data link, no synthetic-data notice and no explanatory footer text (user decision 2026-11-14); the README states that the deployment holds synthetic data only and lists the demo account. It makes no claims about customers, savings or distances. A local install opens on Log in; after login the saved-plans list is the start page (FR-8). Demo version preloads no plan: first-time visitors upload the three files from `data/sample/` in New Plan, as the README describes (UJ-1). A local install has no Demo version; there the README's demo account is used.

**Milestone 1 surfaces** (decision 2026-11-16). Milestone 1 (PRD §7.1) has no wall, no saved-plans list and no login, so these surfaces stand in until milestone 2 adds the rest:
- **Start:** the app opens the most recently edited plan, or New Plan when there is none (FR-8). The plan plate menu holds only **New Plan**; New Plan always creates a new plan, and earlier plans stay stored. No avatar.
- **Locations:** the FR-14 table is the page (the same table as **Open as list** later), with its aisle, occupied/empty and best filters and the per-aisle and whole-warehouse occupancy line.
- **Best locations:** the same table in marking mode. **Whole aisle | Level | Single location** sets the mode as on the wall: Whole aisle marks the aisle chosen in the aisle filter; Level offers a level picker with "in this aisle | in all aisles"; Single location adds a **Mark** / **Unmark** button to each row. In Whole aisle and Level mode the mode's button reads **Unmark …** when exactly that mark exists, and removes it. The "best · empty" counts and **Reset** (the filter's aisle, or all locations) sit beside the table, as on the wall; with all aisles shown the aisle item is disabled with "Choose an aisle in the aisle filter.".
- **Search:** a part result opens the part panel; a location result opens the Locations table filtered to that location's aisle with its row focused.
- **Recommendation detail:** the reason sentence and the move line (from → to with BEST, as location codes), without the wall crops and without "Show on the Locations wall".

From milestone 2 the wall becomes the default Locations view and the Best locations marking tool, and the saved-plans list becomes the start page; the milestone 1 table stays as **Open as list**.

→ Composition references (redrawn 2026-11-14, user picks): [recommendations interface](./mockups/interface.svg) · [Locations, one aisle](./mockups/warehouse-layout.svg) · [Locations, whole warehouse](./mockups/warehouse-whole.svg) · [log in and create account](./mockups/login.svg) · [features menu](./mockups/features-menu.svg) · [screen map, the planner's journey](./mockups/screen-map.svg). The spines win on conflict (DESIGN.md, Brand & Style, lists details the older mocks still show).

## Voice and Tone

Microcopy. The brand posture lives in `DESIGN.md`, Brand & Style. The voice is a careful colleague reading the shelf: short, exact, in numbers, glossary words only.

| Do | Don't |
|---|---|
| "Fast-moving: 61 picks in the period (24 or more)" | "High-velocity item" / "Hot part 🔥" |
| "Pick group with 7181839 (aisle D): 7 shared jobs (5 or more)" | "Frequently bought together" |
| "Import stopped: nothing was saved. transactions.xlsx · row 1,284 · column Date: “2026-13-02” is not a valid date. Fix the row and upload the file again." | "Something went wrong with your upload." |
| "No space · no empty best location" | "Error: allocation failed" |
| "Applied · move 3, round 1" | "Success! ✓ Moved" |
| "Outdated · A-11-02-02 was filled by a manual move." | "Stale" / "Invalid" |
| "Data as of 2026-09-30" on every plan surface | "Live stock", "real-time", "current inventory" |
| "Walk Path 0–2,270" (an ordering) | "2.3 km walk", "metres saved", "faster picking" |
| "The next run starts round 2 and uses the planning copy as it is then." | "Re-optimise!" |
| "Keep in place" (the glossary verb) | "Reject", "Dismiss", "Ignore" |
| "Coming in stage 2" | "Premium", "Upgrade", "Locked" |

Rules: sentence case. Numbers as digits with thousands separators. Dates as `YYYY-MM-DD` and times as `HH:MM` [ASSUMPTION]. No exclamation marks, no emoji, no praise. The tool suggests and never commands: "Recommended", not "Required". No company names anywhere, demo data only.

## Component Patterns

Behavioural rules. Visual specs are in `DESIGN.md`, Components.

**Shell and navigation.**

| Component | Use | Behavioural rules |
|---|---|---|
| Toolbar, current step, stage-2 plates, "You are here" `{components.app-toolbar}`, `{components.flow-step-current}`, `{components.launcher-plate-stage2}`, `{components.you-are-here-tag}` | Shell, launcher | The toolbar stays at the top, except below about 500 CSS px of viewport height, where it scrolls with the page. The current-step pill is the flow link for the open page. "You are here" marks the open page's step on the launcher's tape (pin, tag and white plate). Stage-2 plates are listed but inert, with `aria-disabled="true"`. |
| Plan plate `{components.plan-plate}` | Toolbar, every plan surface | Always shows the plan name, data-as-of date and current round ("round 0" before the first run). Click or `Enter` opens the plan menu. Opening the menu refreshes the saved-plans list (epic-6 retro item 51); the open menu never gains or reorders items, but a recent plan that is gone from the full list leaves it. The upload date is in its tooltip and on the overview. |
| Flow bar `{components.flow-bar}` | Toolbar | Seven links (user decision 2026-12-02): Locations, Best locations, Recommendations, Categories, Pick groups, Parts, Move list. The current step is `aria-current="step"`; on Overview, Before/after, Settings and Location labels no step is current, and the Category check counts as Categories. Check rules [ASSUMPTION]: Locations, Pick groups and Parts are checked once the plan exists (their data is computed on import). Best locations is checked when at least one best-location mark exists. Recommendations is checked when the latest run has no open recommendation left (kept ones included) and no recommendation outdated by an undo or by a best-location marks change: either leaves the run resting on moves or marks that no longer hold, so only the next run checks it again (epic-7 retro item 59; marks by decision 2026-12-08). Categories (its rules are shared by every plan) and Move list (an output) never get a check. The check is an ink glyph; the link name carries it as visually hidden text ("Locations, step 1, done"). |
| Launcher `{components.launcher-floor}` `{components.launcher-tape}` `{components.launcher-plate}` | Grid button or `Ctrl+K` / `⌘K` | A modal drawer that drops from the toolbar over the top half of the current page (design L4 "Floor markings", user decision 2026-12-06): focus moves to the search field ("Search features, actions and plans"), focus stays inside, and the page behind is `inert`. Under the search a sentence says where you are ("You are at step 3 of 7, Recommendations, in the plan Spring re-slot 2026."). Each of the seven steps along the tape is a group: its step link (number, code and name, the whole marking is the target), its state and live counts from the open plan (Categories shows "Keyword rules and aisle categories" in place of a done state). Hover and focus put the white step plate under the marking, so a step never reads as plain text. The steps list no actions (user decision 2026-11-29): the actions (Run round 2, Apply all, Undo last move, Reset…) are found by typing. `Tab` moves between steps; `↑`/`↓` move within the Switch plan links and the Views links (Overview, Before/after, Location labels; the group is named "Views", formerly "More features") of the dashed zone. Typing replaces the columns with one result list grouped as Steps, Actions and Saved plans (user decision 2026-11-16); `Enter` opens the highlighted item (type "REC", then `Enter`). The step on screen keeps its view: its link is the current URL with its query, and opening it (click or `Enter`) only closes the drawer (epic-6 retro item 51; the Category check still opens Categories). Opening the launcher refreshes the saved-plans list, so a plan deleted elsewhere leaves Switch plan once the list answers. No match shows "No feature or saved plan matches “xyz”." `Esc` closes and returns focus to the grid button. Stage-2 slots are announced as "Coming in stage 2" and are not activatable. |
| Search field | Parts and Locations headers, wall header, Location labels toolbar | Not in the launcher: the launcher's typed search finds steps, actions and saved plans only; `Ctrl+/` focuses this field. One field matches part numbers, part descriptions and location codes (FR-15), partial text, case-insensitive. Results list parts and locations separately. A location result opens the wall at that bin. A part result opens the part panel and selects its current location on the wall. On Location labels a result shows its label instead (Location labels print). |

**Wall.**

| Component | Use | Behavioural rules |
|---|---|---|
| Bin `{components.bin}` / open slot `{components.slot-empty}` | Wall, recommendation crops, aisle mini-walls | One focusable cell per location on the open wall (see Warehouse wall). Mini-walls in aisle cards are decorative (`aria-hidden`). Their card carries the numbers as text. |
| No location `{components.slot-none}` | Wall | Not focusable; arrow keys skip it. Counted in no total; the tooltip of a neighbouring cell never mentions it. |
| Bin label window `{components.bin-label-window}` + glyph `{components.class-glyph}` | Bins, swatches | Decorative to assistive tech: the class is in the cell's accessible name. The glyph never changes meaning. |
| Best-location frame and rail `{components.best-frame}`, `{components.best-rail}` | Wall | Always paired with the text BEST: level and whole-aisle marks show the rail and a BEST tag on each marked level label (aisle marks also tag the aisle tab and aisle card); single marks show the frame and "BEST n" on their level label. In marking mode the rail's hit area is the whole level row (at least 24px tall) and the level label is a button: hover or focus shows "Mark level 1 in aisle A". |
| BEST tag `{components.best-tag}`, `{components.best-tag-on-light}` | Wall level labels, tooltip, tables | Text, not a control. In Best locations marking mode the level label with its tag is part of the rail's hit target. |
| Lifted bin `{components.bin-lifted}` + marker `{components.move-marker}` | Wall, recommendation crops | Every recommendation of the latest run whose from-location is on the shown wall lifts its bin. Its number matches the row in the list. Selecting a marker, bin or row selects the move in both places. Only the **selected** move draws its arrow `{components.move-arrow}`. The 17px marker meets the target-size rule through equivalents: the recommendation row, the lifted bin and the "Moves touching aisle" table row select the same move. |
| Move target `{components.move-target}` | Wall | A dashed target is focusable as its location cell. Its tooltip adds "Recommendation 2 arrives here from G-14-04-02". |
| Hover note `{components.hover-note}` | Wall | Shown for the selected move only, next to its arrow. It never covers the from-bin or the target, and flips side near the wall edge. |
| Tooltip `{components.tooltip}` | Wall cells, location chips | Shows on hover or focus; dismissible, hoverable and persistent (WCAG 1.4.13); `Enter` pins it. Full rules in Interaction Primitives. |
| Location chip `{components.location-chip}` | Tooltips, recommendation detail, part panel | Shows a location code. In recommendation rows the codes are plain text, since the list is a listbox (Interaction Primitives). Activating it opens that location on the wall with its tooltip pinned. |
| Wall panel `{components.wall-panel}` | Locations, Best locations | Scrolls in both directions inside itself when the viewport is narrower than the wall (two-dimensional content, the WCAG 1.4.10 exception); the page never shrinks bins. The focused cell is scrolled into view, with `scroll-padding` for the toolbar, the save notice and toasts, so focus is never hidden (2.4.11). |
| Key `{components.legend}` | Under every wall | Always visible. Six colour entries are buttons (see Warehouse wall, Change a colour from the Key); Empty and 2 parts are text. Each entry's name is its glossary name plus "change colour" ("Fast-moving, change colour"), never a colour word or hex. |
| Colour popover `{components.colour-popover}` | Key entries | Non-modal dialog; full rules in Warehouse wall, Change a colour from the Key. |
| Aisle tab / aisle card `{components.aisle-tab}`, `{components.aisle-card}` | Locations: tabs in One aisle, cards in Whole warehouse | An aisle tab shows the letter, occupancy %, moves touching the aisle and, when the aisle has any, its categories ("Filters, Fluids", FR-45; a long list wraps inside the tab, and the tabs of a row are equally tall); tabs behave as a tab list (arrow keys), and selecting one opens that aisle's wall. The whole-warehouse figure after the tabs (total %, occupied, empty, best) switches to Whole warehouse. In Whole warehouse each aisle card shows its letter, %, "occupied of total · empty", moves and its whole wall at overview scale (decorative); selecting a card opens that aisle in One aisle. |

**Recommendations.**

| Component | Use | Behavioural rules |
|---|---|---|
| Run recommendations | Recommendations header (secondary, since Apply in the recommendation detail is the one primary) | Starts a new round (FR-23). While running (≤ 5 s, NFR-8): the button reads "Running…", is disabled, and the list is inert. Afterwards the round chip, tabs and counts update, and focus moves to the first row; after a run with no recommendations and no "no space" parts, focus stays on Run recommendations. Earlier unapplied recommendations and no-space entries are replaced. |
| Round chip `{components.round-chip}` | Recommendations header | Shows the current round ("Round 0" before the first run). Next to it, one line: "Run 2026-11-11 09:42 by planner · 19 recommendations · 31 no space" and "The next run starts round 2 and uses the planning copy as it is then." |
| Tabs + count pills `{components.tab}`, `{components.count-pill}` | Recommendations | State tabs: Open · Applied · Kept in place · Outdated · No space. Open is selected after a run. Counts are always visible, including 0, and are part of each tab's name ("Open, 13 recommendations"). Arrow keys move between tabs. |
| Rule band `{components.rule-band}` + rule tag `{components.rule-tag}` | Recommendations | Not interactive. It names the rule and its ordering rule, so the list order is explained (Explain every number). Every state tab groups its rows under bands in rule order 1, 2, 3; a rule with no rows in that state shows no band. Recommendations are numbered 1, 2, 3 … across the whole round, not per rule (rule 1's band holds two blocks of numbers, because its medium-moving parts are numbered last in the run, FR-24, 2026-12-04), so a number on the wall is never ambiguous. |
| Collapsed group | Recommendations, under each rule band | Shows the first 5 rows per rule, then "Show 4 more under rule 1" [ASSUMPTION: 5]. No-space parts with the same rule and reason collapse into one line ("30 more like this"), which expands in place. |
| Recommendation row `{components.recommendation-row}` | Recommendations | Click or `Enter` selects the row and fills the detail panel. The row itself is for scanning (number, class, part, from → to, picks); the actions sit in the detail panel's action bar: **Apply** (primary) · **Other location ▾** · **Keep in place** · **Manual move…**, with `Alt+A` / `Alt+O` / `Alt+K`. Outdated rows: Apply is disabled, with the reason shown (FR-29). Applied rows: no actions, shows "Applied · move N, round R". |
| Selected / outdated row `{components.recommendation-row-selected}`, `{components.recommendation-row-outdated}` | Recommendations | One selected row per list, kept when switching tabs if the row is visible. An outdated row moves to the Outdated tab and stays there until the next run, so the planner can see what changed. |
| Other location ▾ | Recommendation detail action bar (tertiary) | Opens a listbox of the locations FR-31 allows, in location-code order, each with aisle, level and best/not best; a location another open recommendation already goes to also says "#212 goes here" (choosing it outdates that one). Typing and arrow keys only move the highlight; `Enter` or a click applies the highlighted location, with the rule and round kept. Nothing applies while browsing. An empty list says "No other location fits rule 1 right now." There is no free text; any other placement is a Manual move. |
| Keep in place (link) | Recommendation detail action bar, part panel, roster row | Sets the mark at once (FR-32). The row moves to the "Kept in place" tab, and a toast shows "4410281 is kept in place. Remove the mark from the part or the Kept in place tab." Removing is the same link, now reading "Remove keep in place". |
| NO SPACE chip `{components.no-space-chip}` | Recommendations, No space tab | Takes the to-chip's place and is not focusable on its own. The row's accessible name includes "no space" and the cause. |
| Apply all (n) | Recommendations header | n = recommendations of the latest run that are neither applied nor outdated, minus no space and kept in place (FR-30). A confirm popover: "Apply 15 recommendations from round 1? Undo reverses them one move at a time." Disabled at n = 0. The toast after it: "Applied 15 recommendations from round 1.", plus "2 skipped." only for rows the press counted that went outdated while it ran (never rows already outdated or kept before it). When the server applies nothing (every row outdated or kept by then), the toast says "Nothing applied: the recommendations are outdated or kept in place." |
| Undo last move | Recommendations header, part panel | The tooltip names what undo will do, from the server's preview of the last step, and the launcher action and the Undo toast use the same words: a plain move, "Undo move 3: 9723950 A-03-04-02 → A-05-01-03"; the second step of a combined move (FR-34), "Undo splits move 3: 9723950 returns to A-05-01-03"; a move-back that removed a move, "Undo restores move 4: 4410281 G-14-04-02 → A-02-01-01". It reverses the most recent move only (FR-35). When that move was made after the latest run, the recommendations are again as they were before it, with no new run: an undone recommendation is back under Open, and so is one the move had made outdated. When the move is older than the latest run, every unapplied recommendation of that run becomes outdated, and the toast says so. Disabled when there are no moves. |
| Reset… | The "⋯" menu in the Recommendations header (a menu item, not a visible button); launcher search ("reset") | A confirm dialog (FR-35) with `{components.button-destructive}`: "Reset removes all 18 moves, the recommendations and the no-space parts. Best-location marks and keep-in-place marks stay. The next run is round 1." Buttons: **Reset plan** (primary) · **Cancel** (default focus). |
| Recommendation detail | Recommendations, right panel | For the selected row: "Selected · #1 · Rule 1", the part, the reason as one or two plain sentences with the numbers in bold ("61 picks in the period, so it is fast-moving (24 or more). It sits on level 4, not a best location. Rule 1 lifts it to the empty best location nearest column 1, G-14-01-04."), a **From aisle** wall crop (the 3 sections around the from-location) and a **To aisle** crop (one crop when both ends are in the same aisle), the arrow label "Rule 1 · round 1", and "Moves in the planning copy" (the last 3, newest first, "Undo reverses move 3 first"). The link "Show on the Locations wall" opens the from-aisle with the move selected. |

**Plans and parts.**

| Component | Use | Behavioural rules |
|---|---|---|
| Saved-plans row | Saved-plans list | Click opens the plan as it was left (FR-9). The row menu has Delete… and "New Plan from this import" (FR-2). Delete confirms in a dialog (FR-12): "Delete “Autumn re-slot”? The plan, its marks, moves and recommendations are deleted for everyone. There is no archive.", **Cancel** (default focus) · **Delete plan** (`{components.button-destructive}`). → [components sheet 2](./mockups/components-sheet-2.svg) |
| Import error `{components.import-error}` | New Plan | Lists errors (see State Patterns). The failing file's tile is marked. Passed files stay selected, so only the failing one is re-uploaded [ASSUMPTION]. |
| Roster row `{components.roster-row}` | Parts (Pick groups is a data table, see Information Architecture) | Ranked by picks, with ties in part-number order. The why-line names class, picks and the most relevant fact (partner, current location, "in a best location"). FR-13 fields not on the line (total stock, other locations, number of pick groups, kept in place) appear as right-hand columns. Filter by movement class with glyph chips. |
| Part panel | Side panel over Parts / Locations | Part number and description, class with glyph, picks and threshold, total stock, current location, other locations, pick groups (partner, shared jobs, aisle), keep in place toggle, "Manual move…". Opening it moves focus to its heading. `Esc` closes it and returns focus to the control that opened it. |
| Manual move dialog | Part panel, tooltip, list row | From-location (preselected when the part has one), a to-location field with autocomplete over the Locations file. It refuses the from-location and virtual locations with an inline reason (FR-33), shown as `{components.input-error}`: red boundary, warning icon and a sentence ("This is the from-location. Choose another." / "FLSKRS is a virtual location, not a shelf."; a virtual location typed in another case is refused naming the code as the import spells it), with `aria-invalid="true"` and the sentence linked by `aria-describedby`. It shows "to an empty location", "to an occupied location: 4410297 is there", or "to an occupied location: stock is added together" when the target already holds the part. A manual move follows the drag's rules (FR-51, user decision 2026-11-29). **Empty to-location:** **Move** (and `Enter` in the field) creates the move at once, with rule Manual and the current round. **Occupied to-location:** the occupied question takes the place of **Move**, inside the dialog: the heading "G-14-01-03 is occupied", *Parts to move back to G-14-04-02* (a checkbox per part, shown only when the to-location holds several parts; all are checked but the moved part), the keep-in-place warning, then **Swap** and **Put together** (both secondary, neither is the default) and **Cancel**, with the drop dialog's disabled reasons. Only the dialog's own part moves from the from-location, so there is no *Parts to move from* list. `Enter` in the field never answers the question: it moves focus to the first checkbox, else to the question itself, and `Tab` reaches **Swap**. Swap and Put together show the drop's toasts ("Swapped G-14-04-02 ↔ G-14-01-03 · 2 manual moves, round 1."). Then the FR-34 merge happens silently, and a toast says "Combined into one move: 4410281 G-14-04-02 → A-02-01-01 (Manual)." A refused **Move** is shown inline only: when the server refuses a Move sent from the dialog (because the plan changed after the preview) while the dialog is open, no toast appears; the dialog stays open and shows the current refusal, if any, from the refetched preview (not the server's own sentence) under the field, with **Move** disabled by it. A refused **Swap** or **Put together** keeps its toast, since the server refuses them for reasons the preview never shows (a part to move back left the to-location, the to-location is now empty); the dialog stays open on the refetched preview. Other errors keep their toasts. → [components sheet 2](./mockups/components-sheet-2.svg) |
| Drop dialog | Wall, after a drop (FR-51) | A popover anchored to the dropped-on location; rules in Warehouse wall, Drag to move or swap. Mouse-first, but its checkboxes and buttons also work with the keyboard. `Esc` or Cancel closes it with nothing changed. → [components sheet 2](./mockups/components-sheet-2.svg) |

**Controls and feedback.**

| Component | Use | Behavioural rules |
|---|---|---|
| Buttons `{components.button-primary}`, `{components.button-secondary}`, `{components.button-tertiary}`, `{components.button-link}`, `{components.button-disabled}` | Everywhere | At most one primary per surface (New Plan, Print, or Apply in the recommendation detail). Secondary for repeatable commits (Run recommendations, Apply all, Apply in the moves drawer). Tertiary for reversible or navigational actions (Undo last move, Open as list, Other location ▾). Reset… is a menu item in the "⋯" menu, not a button. Link for low-commitment verbs (Keep in place, Before/after table). A disabled button keeps its label, stays focusable with `aria-disabled="true"`, and shows its reason on hover and on focus, linked with `aria-describedby` ("No moves to undo"). Labels end with "…" when a dialog follows. |
| Input `{components.input}` | Search, plan name, launcher | `Enter` submits, `Esc` clears and then blurs. The plan name is required: "Give the plan a name." inline under the field. Plan names need not be unique [ASSUMPTION]. A field's error (`{components.input-error}`) sits in a polite live region that is always in the page under the field, empty and taking no room until there is an error, so the sentence is announced also when it appears while the field already has the focus (Create account, New Plan, the keyword rules, Settings and the Manual move dialog). It is linked to the field by `aria-describedby` as before and is never `role="alert"`. |
| Segmented control `{components.segmented-control}` | Wall header, Locations (One aisle \| Whole warehouse), Best locations | Behaves as a radio group: arrow keys switch, and the selection persists per plan [ASSUMPTION]. |
| Toast `{components.toast}` | Global, bottom-left | One at a time, at least 10 s (longer for longer text), paused while hovered or focused, at most one action. **Undo** appears only when Undo last move would reverse exactly what the toast reports, that is, a move ("Applied · move 16, round 1 · 4410281 G-14-04-02 → A-02-01-01" · Undo). A toast about marks never offers Undo, because FR-35 undo never reverses marks: "Best-location marks changed · 3 recommendations are now outdated · Run recommendations to continue" · **View** (opens the Outdated tab). Every toast action also exists elsewhere (Undo last move, the Outdated tab). A confirmed Run from the Recommendations page closes the toast that is showing, so no earlier Undo or View outlives the run; the page announces the run without a toast. A dropped or busy Run leaves the toast. A Run from the launcher shows its own run toast, which replaces the earlier toast. A toast's **Undo** stays clickable while another change is saving; clicked then, nothing is sent and a toast says so: "Undo did not run: the last change is still saving. Try again." Under reduced motion it appears without sliding. Announced via `aria-live="polite"`. → [components sheet 1](./mockups/components-sheet.svg) |
| Focus ring `{components.focus-ring}` | Everything focusable | Fixed: the Key colours never change it. On graphite (wall, toolbar, launcher) the dark inner and white outer ring; on paper the ink ring with a white gap. |

**Print.**

| Component | Use | Behavioural rules |
|---|---|---|
| Print move list `{components.print-move-list}` | Move list | Print view only; rules in Move list print. |

## State Patterns

| State | Surface | Treatment |
|---|---|---|
| No plans yet | Saved-plans list | "No plans yet. A plan starts from the three files the warehouse exports: Locations, Inventory and Transactions." **New Plan** (primary). The README demo files are named: "Demo files: data/sample/". |
| Import running | New Plan | Two stages. First upload progress: "Uploading 3 files · 1.2 of 2.8 MB", with **Cancel**, which stops the upload and saves nothing. Then one server step, with no Cancel: "Checking files and computing classes and pick groups…". It ends with the plan opening or with the import errors. Under 10 s on the demo data (NFR-8). Before uploading, the total size is checked in the browser (see "Upload too large"). |
| Upload too large | New Plan | Before anything is sent: "These files are 5.2 MB together. One New Plan can upload at most 4 MB." Submit stays disabled until a file is replaced. A file with too many rows is reported by the server like an import error: "transactions.xlsx has more than 25,000 rows. One file can hold at most 25,000." |
| Import error: missing column | New Plan | "Import stopped: nothing was saved. Inventory.xlsx is missing the column Quantity. Required: Part, Part Description, Quantity, Location." (FR-3) |
| Import error: invalid value | New Plan | "Import stopped: nothing was saved." followed by "transactions.xlsx · row 1,284 · column Date: “2026-13-02” is not a valid date. Fix the row and upload the file again." All errors in the failing file are listed by row, up to 20, then "and 37 more in this file" [ASSUMPTION]. (FR-4) |
| Import error: unknown location | New Plan | "Inventory.xlsx · row 512 · column Location: “K-01-01-01” is not in the Locations file." (FR-5) |
| Import error: unreadable / two warehouses | New Plan | "Inventory.pdf can't be read as .xlsx or .csv." / "Locations.xlsx holds more than one warehouse. One import holds one warehouse." (FR-4, FR-6) |
| Import passed | → Plan overview | The plan opens on the overview with a toast: "Spring re-slot 2026 created. Data as of 2026-09-30." |
| Opening a plan | Any plan surface | The toolbar shows the plan plate at once; the page shows "Opening Autumn re-slot…" as text (no spinner) and fills in when the data is ready. |
| Saving | Plan plate tooltip, launcher open-plan card; every plan-changing control | "Saved automatically" after every change (FR-10). There is no Save button, with one exception: the Settings form, whose four numbers are saved with **Save**, as one change (FR-18). A change shows on screen only once the server has saved it. Until then every plan-changing control is disabled with the reason "Saving the last change…"; a dragged bin or "Running…" may show meanwhile. |
| Save failed | Global notice under the toolbar | Edits wait until the last change is saved. While it retries (up to about 15 s): "The last change was not saved yet. Trying again." If it still fails, the change is dropped, the plan is reloaded as the server has it, and the notice says "The change was not saved. Try again." A failed run shows "Run failed" instead. |
| Plan deleted while open | Any plan surface | A toast "This plan was deleted." and the saved-plans list opens (milestone 1: New Plan). This happens only for the plan on screen. Nothing shows when the deleted plan is one the planner has already left, or when no plan is open. |
| Session expired | Any plan surface | Log in opens; after login the unsaved change is sent again and the plan reopens where it was. |
| Login locked | Log in | After 5 failed logins for one username: "Too many failed logins for this username. Wait a minute and try again." Demo version still works. |
| Demo limits reached | New Plan; Create account (public deployment only) | "The demo holds at most 50 plans. Delete a plan to make room." / "The demo has reached its account limit. Use Demo version instead." |
| Empty plan: no best locations | Best locations; Recommendations | "No best locations yet. The tool never guesses: mark a whole aisle, a level or single locations." On Recommendations: "Rule 1 and rule 2 need best locations. Rule 3 runs without them." Run stays enabled. |
| Empty plan: no run yet | Recommendations | Round chip "Round 0". "No run yet. Run recommendations to start round 1 on the planning copy as it is now." |
| Loading a run | Recommendations | See "Run recommendations" in Component Patterns. The list keeps its old content, dimmed and inert, until the new round replaces it. |
| Run failed | Recommendations | The run is all or nothing [ASSUMPTION]: "The run stopped before it finished. Nothing changed: still round 1. Run recommendations to try again." The list keeps the previous round; the button is enabled again and focused. When the server refused the run with a message, that message shows as a toast instead, and the inline sentence does not show as well. |
| No moves found | Recommendations after a run | "Round 3 found no recommendations and no “no space” parts. The rules have nothing more to suggest for these best-location marks." Undo, Reset and the move list stay available. |
| No space | Recommendations row, "No space" tab | The NO SPACE chip replaces the to-chip, with the rule's reason in numbers (FR-28) and a plain cause: "no empty best location" (rule 1), "no empty location outside best locations" (rule 2), "no empty location in aisle D outside best locations" (rule 3). No actions apart from Keep in place and opening the part. |
| Outdated | Recommendations row, wall marker | Hatched row, struck-through target, "Outdated" with a clock icon and the cause from FR-29: "A-11-02-02 was filled by a manual move." / "4410281 has been moved." / "The best-location marks changed." / "Partner 2007060 is no longer in aisle D." (rule 3) / "4410281 was moved back, so move 16 was removed." (an applied recommendation whose move FR-34 removed; undoing the move-back shows it as applied again) / "Outdated after undo." (a move older than the latest run was undone). When several causes hold, the first in this order is shown. Apply disabled until the next run, or until the move that made it outdated is undone. On the wall: the grey dashed marker, no lift. |
| Keep in place | Row, roster, tooltip, overview | The row goes to "Kept in place" with "Kept in place · Remove". In roster and tooltip: a pin glyph with "kept in place" text. The overview shows the count. |
| Applied | Row, wall | An ink check with "Applied · move 3, round 1" / "In the planning copy". On the wall the bin sits in its new slot with an applied marker (ink disc and white check) for the current round [ASSUMPTION]. |
| Move back removes it (FR-34) | Manual move dialog, wall | When the to-location is the part's first from-location in this round, the dialog says "This undoes move 4: 4410281 returns to G-14-04-02 and the move is removed." The confirm button reads **Remove move**. |
| Undo done | Recommendations, wall | A toast: "Undid move 3." When the undone move was older than the latest run, the toast goes on: "Undid move 3. Unapplied recommendations of round 2 are now outdated. Run recommendations to continue." For a combined or removed move the first sentence follows the Undo last move wording: "Split move 3." / "Restored move 4." |
| Reset done | Recommendations | A toast: "Plan reset. 18 moves removed; marks kept. The next run is round 1." |
| Kept/Outdated/No space tab empty | Recommendations | "Nothing kept in place." / "No outdated recommendations." / "No “no space” parts in this run." |
| Part with no current location | Part panel, tooltip, roster | "No current location (no stock above zero)" in place of the code; with no stock it gets no recommendation and Manual move… is disabled with that reason. |
| No pick groups | Pick groups | "No pick groups: no two parts share 5 or more jobs in the period." |
| Before = after | Before/after table | The table renders with equal values and the note "No moves yet: before and after are the same." |
| No moves to print | Move list | "There are no moves to print." (FR-38) Print is disabled. A link goes to Recommendations. |
| Search: no match | Search field | "No part or location matches “xyz”." |
| Search: no label | Location labels | "Part 70455 has no label: it is not stocked in any location." / "Location A-01-01-02 has no label: no part is stocked there." |
| Chosen label gone | Location labels | "The chosen label is no longer in the plan. Choose another label." Print label is disabled and nothing prints. |
| Launcher: no match | Launcher | "No feature or saved plan matches “xyz”." |
| Key colours can't be kept | Key colour popover | When browser storage is blocked (private window, blocked site data), the defaults are used and a note says "Colours can't be kept in this browser; changes last until you reload or close this page." Changes still apply until then. |
| Focus | All | The fixed `{components.focus-ring}`: on graphite a 2px white ring outside a 2px dark ring, on paper a 2px ink ring with a 2px white gap. The Key colours never change it, and it never looks like selection (a single cased violet line). |
| If time allows: plan changed by someone else | Any plan surface | FR-41 warning: "Someone saved this plan after you opened it. Reload it to see their changes, or keep going and your change is added on top of theirs." Not in core. |

## Interaction Primitives

**Keyboard-complete (NFR-10).** Every action has a keyboard path. The mouse is never required, with one exception: dragging on the wall (FR-51) is mouse-only (user decision 2026-11-14). Every move a drag makes can also be made from the keyboard with **Manual move…**, one part at a time, so a swap is two manual moves.

- `Tab` / `Shift+Tab` follow reading order: toolbar → page header actions → main content → side panel.
- Destructive actions (Delete…, Reset…) always open a confirm dialog or popover with **Cancel** focused.

**Shortcuts.** There are no single-character shortcuts (WCAG 2.1.4): every shortcut uses a modifier, and plain letters, digits and `/` never trigger anything. The launcher no longer lists them (Keyboard box removed 2026-12-06).

| Windows / Linux | macOS | Action | Where |
|---|---|---|---|
| `Ctrl+K` | `⌘K` | Open the launcher. Type a plate code or a name, then `Enter` (`Ctrl+K`, REC, `Enter` opens Recommendations). This is how to jump to any flow step. | Everywhere, also in text fields |
| `Ctrl+/` | `⌘/` | Focus the page's search field | Pages with a search field |
| `Alt+A` | `⌥A` | Apply the selected recommendation | Focus in the recommendations list or the recommendation detail |
| `Alt+O` | `⌥O` | Open Other location ▾ for the selected recommendation | Same |
| `Alt+K` | `⌥K` | Keep the selected recommendation's part in place | Same |
| `Esc` | `Esc` | Close the topmost layer: tooltip, popover, dialog, panel or launcher, in that order | Everywhere |

The app takes `Ctrl+K` from the browser's search-bar shortcut, as most web apps do. Flow steps get no direct key: `Alt+digit` switches tabs in Chrome and Firefox on Linux, and `Alt+F/E/V/S/B/T/H/D` open browser menus or the address bar, so those stay with the browser. The `Alt` shortcuts never fire while a text field has focus.

**Lists and tables.** The recommendations list has no actions in its rows (they sit in the detail panel's action bar), so it is a single-select `listbox`, one option per recommendation, with `aria-controls` pointing at the detail panel; location codes in its rows are plain text. `↑`/`↓` move the selection and fill the detail, and `Tab` moves on to the detail panel's action bar. The roster, pick groups, saved plans and other tables are tables with focusable rows. Each list or table is a single tab stop: `↑`/`↓` move between rows, `Enter` selects or opens, and `Tab` moves into the selected row's actions where a row has them (saved plans, the moves drawer).

**Selecting a bin on the wall.** The open wall is one composite widget: `role="grid"` with `aria-rowcount` and `aria-colcount`. Each run is a row group; the level labels (L4 at the top of a run down to L1) are row headers and the section numbers are column headers. Exactly one cell is in the tab order.

- `←`/`→` move one position, crossing section boundaries. `↑`/`↓` move one level; `↓` from L1 of the top run continues to the top level of the bottom run at the same column, and `↑` goes back. `Page Up`/`Page Down` jump between the top run (sections 01–10) and the bottom run (11–19). `Home`/`End` go to the first or last location of the level in that run, and `Ctrl+Home`/`Ctrl+End` to the first cell of the top run and the last cell of the bottom run.
- Positions with no location stay in the grid as empty, non-focusable cells (so column indexes stay aligned), and arrow keys skip over them.
- Each cell's accessible name is short and complete: code, level, best, occupied or empty with the class, and the move state, for example "A-07-01-02, level 1, best location, occupied, fast-moving, move 2 arrives here". The part lines form its description (`aria-describedby`). The selected move is stated in text ("move 1, selected, leaves here"), not with `aria-selected`, because a move spans two cells.
- **Tooltip (WCAG 1.4.13).** Focusing a cell, or hovering it for 150 ms [ASSUMPTION], shows its tooltip, so every tooltip is reachable by keyboard. It is *dismissible*: `Esc` hides it without moving focus or the pointer. It is *hoverable*: the pointer can move from the cell onto the tooltip without it closing. It is *persistent*: there is no timeout; it stays until focus or the pointer leaves both cell and tooltip, `Esc` is pressed, or its content changes. It opens above the run (below it for the bottom run's lowest level near the panel edge), so it never covers the next cell in the direction of travel. The visual tooltip is `aria-hidden`, because the cell's name and description already carry its content.
- `Enter` (or a click) pins the tooltip as a non-modal `role="dialog"` labelled by the location code, with actionable content (part lines open the part panel, "Manual move…", "Show recommendation #1"). "Show recommendation #n" stays on the Locations page: it selects that move and scrolls to its line in the "Moves touching aisle A" drawer under the wall, which takes focus (the recommendation with Apply, Other location ▾ and Keep in place). Focus moves to the dialog's first action; `Esc` closes it and returns focus to the cell. The cell has `aria-haspopup="dialog"` and `aria-expanded`. The dialog itself is focusable, so a mouse click on one of its actions keeps focus inside it in every browser (Safari does not focus a clicked button).
- Clicking a lifted bin or a marker selects that move.
- The focused cell is scrolled into view inside the wall panel, clear of the toolbar, the save notice and toasts (2.4.11).

**Markers link both ways.** Selecting a move anywhere (row, marker, lifted bin, "Moves touching aisle A" table) selects it everywhere, scrolls the other view into place (smoothly only when reduced motion is not requested) and draws its arrow.

**Banned:** drag and drop as the only way to move a part (Manual move… is always the keyboard path; drag on the wall is a mouse shortcut, FR-51), hover-only information, single-character shortcuts, auto-advancing steps, infinite scroll, modal stacks deeper than one, and any animation longer than 200 ms apart from the bin lift (see Accessibility Floor).

## Warehouse wall

This section covers the Locations view and the recommendation detail. It realises FR-14 and the rewritten FR-42, plus FR-22 on the wall. → [one aisle](./mockups/warehouse-layout.svg) · [whole warehouse](./mockups/warehouse-whole.svg) · [components sheet 1](./mockups/components-sheet.svg) (Key and colour popover)

**Two views: One aisle | Whole warehouse** (user decision 2026-11-14). A segmented control in the page header switches between them; the choice persists per plan.
- **One aisle** (default): a row of aisle tabs in walk order A → I, each with the letter, occupancy %, the moves touching the aisle and the aisle's categories, then the whole-warehouse figure: "79.2% whole warehouse · 1,584 of 2,000 · 416 empty · 174 best" (FR-14, FR-22). Below them, the open aisle's wall at full width. Opening the Locations view shows the aisle last opened in this plan, or aisle A [ASSUMPTION].
- **Whole warehouse**: four figures on top (79.2% occupied, 416 empty locations, 174 best locations · 7 of them empty, 19 recommendations in round 1), then the nine aisles as cards in walk order (3 × 3), each with its letter, %, "occupied of total · empty", the aisle's categories when it has any ("Filters, Fluids", FR-45), moves, and its whole wall at overview scale. The selected move is drawn as one route from its from-bin to its target, also across aisles. Overview bins are pictures (no glyph, not focusable); selecting a card opens that aisle in One aisle.

**Open aisle.** The header shows "Aisle A", followed in brackets by the aisle's categories when it has any ("Aisle A (Filters, Fluids)", FR-45; the same in the Best locations step), and the text line "86.8% occupied · 198 of 228 locations · 30 empty · 117 best locations (3 empty) · Walk Path 0–2,270". On the right: **Open as list** (the FR-14 table filtered to this aisle, with filters for aisle / occupied-empty / best) and **Edit best-location marks** (switches to the Best locations step with this aisle open). The page header holds **One aisle | Whole warehouse** and the search field. The wall always shows the planning copy; there is no read-only Import wall, because the before/after table already shows "before" (user decision 2026-11-16).

**Layout rules.**
- One wall per aisle (Aisle column). Levels come from the Level column, with the highest level on top and L1 at the bottom, like the real shelf.
- Locations are placed left to right in Walk Path order within their aisle and level. Section and position come from the optional Section and Position columns when the Locations file has them (FR-3; the demo files do), otherwise from the location code when it matches `<aisle>-<section>-<level>-<position>`. When a code follows another pattern (FR-6 allows several) and the columns are absent, its aisle's locations are drawn as one continuous run per level in Walk Path order, without section labels (user decision 2026-11-16).
- **Sections are split into two runs**: the first ⌈n/2⌉ sections on top (01–10 of 19) and the rest below (11–19), each run with its own level labels. An end cap closes the aisle: "End of aisle A · Walk Path 2,270 →".
- Positions with no location in the file are hatched `{components.slot-none}`, are not focusable, and are skipped by arrow keys.
- The **Key** (`{components.legend}`) is always visible under the wall. Its colour entries are buttons that open the colour popover (see Change a colour from the Key below).

**The wall always shows movement class.** Bins are in class colours with glyphs. The concept's colour-mode switch is removed, because the FR-42 rewrite drops red/green occupancy and occupancy is already readable by shape (bin against open slot) and by the text counts.

**Best-location marking on the wall.** How a best location is drawn depends on its mark (DESIGN.md, Components, Best location): a **level mark** (in this aisle or in all aisles) gives the level the green rail and a **BEST** tag on its level label; a **whole-aisle mark** does the same on every level and adds a BEST tag to the aisle letter plate and aisle card; a **single-location mark** draws the green frame `{components.best-frame}` around that location, and its level label shows "BEST n". The tooltip names the mark that makes it best ("Level 1 in aisle A (best-location mark)"). If several marks cover it, all are listed.

In the Best locations step the wall becomes the marking tool. **Whole aisle | Level | Single location** sets the mode. In Level mode a scope toggle "in this aisle | in all aisles" covers FR-21 [ASSUMPTION]. Hovering or focusing a cell previews the mark for the current mode ("Mark level 1 in aisle A", "Mark aisle A", "Mark A-07-01-02"), and `Enter` or click sets it; the level labels are also buttons in Level mode, and the rail's hit area is the whole level row. In Single location mode a click marks one location as before, and a press dragged across cells (4px starts it, mouse or pen) marks several: a dashed box runs from the press point to the pointer in any direction, every location it touches that the drag changes is framed (the best frame when marking, a dashed frame when unmarking), and the preview counts them ("Mark 12 locations", "Unmark 3 locations"). The drag does what a click on its first cell does: from a cell without its own mark it marks the covered cells without one, from a cell with its own mark it unmarks the covered cells that have one. Releasing saves it as one change with one toast; `Esc` cancels it; the wall scrolls when the pointer reaches an edge of its scroll box; no tooltip shows during the drag. Beside the mode control the hint "Click a location, or drag across several." shows in this mode. The drag is a shortcut only: a click or `Enter` on each cell does the same without dragging (WCAG 2.5.7), and touch scrolls the wall instead. Beside the wall the Marks panel shows only the live counts ("174 best · 7 empty") and **Reset**; the single marks are not listed, since the wall shows them (decision 2026-11-30). **Reset** opens a menu with "All locations in aisle A" (the open aisle) and "All locations"; either asks a destructive confirm with Cancel first ("Reset best locations", **Reset aisle A** / **Reset all locations**), because marks have no Undo, and saves as one change with the usual toast. Resetting an aisle leaves none of its locations best and the other aisles as they were: a level marked in all aisles stays marked in every other aisle. Reset is disabled with "No best locations to reset." while nothing is best, and the aisle item with "Aisle A has no best locations." when that aisle has none. Changing marks makes affected recommendations outdated (FR-29) and says so in a toast with **View** and no Undo: "Best-location marks changed · 3 recommendations are now outdated · Run recommendations to continue".

**Moves on the wall.** Every recommendation of the latest run whose from-location is on this wall shows a **lifted bin** with its numbered marker. Targets on this wall show as dashed slots with a plus glyph and the same number. A move from another aisle into this one shows only its target, with the tooltip "From G-14-04-02 (aisle G)". Applied moves of the current round show applied markers. Manual moves show "M". Outdated ones show the grey dashed marker and no lift. **Only the selected move** draws the accent arrow and the hover note ("Rule 1 · 8044172 Oil filter - Toyota Corolla / 33 picks (24 or more) · A-12-04-02 → A-14-02-01"). This keeps the wall readable when a round has many moves. Below the wall, a drawer **"Moves touching aisle A · Round 1 · 7 moves · 4 to decide"** lists the same moves with matching numbers. Collapsed, it shows only the selected move (number, rule, part, class · picks, from → to with BEST, Apply · Other location · Keep in place); **Show all 7** opens the full table with Rule, Part, Class · picks, From, To, Status and Action, plus "Open round 1".

**Move markers** (added 2026-12-02). Right of **Open as list** in the open aisle's header, a tertiary menu button **Move markers ▾** chooses which kinds of move marker the wall draws. Its menu lists four checkbox items, each beside its real 17px marker: **Recommendations** (to decide and kept in place: the numbers), **Applied moves** (the check), **Manual moves** ("M") and **Outdated recommendations** (the grey number); then **Show all** and **Hide all**, and the note "The selected move is always shown." Toggling a kind keeps the menu open; Show all and Hide all close it. A kind that is switched off is not drawn at all: no marker, lifted bin, dashed target or outdated outline, and the cell's name no longer states that move. The selected move is always drawn, with its arrow and note, so a move chosen in the drawer or by a link still shows where it goes. The button says what is shown: "Move markers", "Move markers (2 of 4)", "Move markers (off)". The choice is a view choice kept per plan in this browser (`swp:plan:<id>:wall-markers`); the tab's move count, the drawer and the plan do not change, and Whole warehouse, Open as list, the wall crops and the marking wall are not affected.

**Drag to move or swap (FR-51).** Mouse-only (user decision 2026-11-14), and only on the Locations wall in **One aisle**: not in Whole warehouse, not in the Best locations step (where a click sets a mark) and not on the recommendation crops.
- **Start.** Pressing on an occupied bin and moving the pointer more than 4px starts a drag; a press without movement is still a click (select, pin the tooltip). The bin follows the pointer as a lifted bin, and its slot shows the dashed outline it leaves behind. With a split label (two parts), the half under the pointer is the part that is dragged; with three or more parts, the part with the most picks is. The other parts can be added in the drop dialog.
- **Targets.** Hovering a location shows what a drop does: an empty slot shows the plus glyph and "Move here"; an occupied one shows ⇄ and "Swap or put together". Virtual locations, hatched positions and the bin's own slot show no target and the not-allowed cursor. `Esc` during a drag, or a drop outside the wall, cancels with nothing changed.
- **One aisle at a time.** The drag stays inside the open aisle. A move to another aisle uses **Manual move…**; there is no drop on aisle tabs or cards (user decision 2026-11-16, with the three details above and below).
- **Drop on an empty location, one part.** No dialog: the manual move is made at once, with the rule Manual and the current round, and a toast names it: "Moved 4410281: G-14-04-02 → G-14-01-04 (Manual, round 1)." The bin settles into its new slot with the "M" marker.
- **Drop dialog.** Opens when the from-location holds several parts or the drop is on an occupied location. Title: "Move to G-14-01-04" or "G-14-01-03 is occupied".
  - *Parts to move from G-14-04-02*: a checkbox per part (glyph, part number, description, class · stock), shown only when the from-location holds several parts; the dragged part is checked.
  - *Parts to move back to G-14-04-02 (Swap only)*: a checkbox per part, shown only when the dropped-on location holds several parts; all are checked.
  - Buttons: **Move** on an empty location; **Swap** and **Put together** on an occupied one (both secondary, neither is the default), then **Cancel**. A button with no part checked is disabled with its reason: "Choose at least one part to move." / "Choose at least one part to move back."
  - **Keep-in-place warning:** when a part in the swap is kept in place, a warning triangle and a sentence in ink sit above the buttons: "4410297 is kept in place. Swap anyway?" The warning is not an error: Swap stays enabled, and the mark stays.
- **After a swap.** Each moved part gets its own manual move in the current round, the bins settle with "M" markers, and a toast says "Swapped G-14-04-02 ↔ G-14-01-03 · 2 manual moves, round 1." Undo last move reverses one move at a time (FR-35), so undoing a swap of two parts takes two undos. FR-34 merges still happen silently, as in the Manual move dialog.

**Selection and tooltip.** As in Interaction Primitives. The tooltip content is the location code, its level ("Level 1", from the Level column, not parsed from the code), BEST tag, "Occupied · 2 parts" or "Empty", the mark source, Walk Path, one line per part (glyph swatch, part number, description, class · picks · stock), and a partner strip when a partner is relevant ("Partner 4410281 · 14 shared jobs · arrives with move 2"). It never shows capacity or distance.

**Density limits.**
- Bins stay **≥ 27px wide** (DESIGN.md, Layout & Spacing). At 27px the label window holds the glyph only. The three-letter code (FST/MED/SLW/DED) appears only at about 56px or wider.
- Two parts in a location get a split label. Three or more show the glyph of the part with the most picks plus a small "+" tick, and the full list is in the tooltip [ASSUMPTION].
- One aisle is open at a time for working. Whole warehouse shows all 2,000 locations as a picture at overview scale, for orientation only: no tooltips, drag or marking there.
- One arrow at a time.

**Recommendation detail crops.** These are the same wall at the same bin size, cropped to the three sections around the from-location and the to-location, stacked "From aisle G" over "To aisle A" with the rule and round between them. A cross-aisle move needs no long arrow: the crops are the arrow. The crops are pictures, not grids: each is `role="img"` with a text name ("From G-14-04-02, aisle G, level 4 → to A-02-01-01, aisle A, level 1, best location"), so they add no tab stops; "Show on the Locations wall" opens the full grid.

**Change a colour from the Key (FR-42).** The only way to change a colour is to click its entry in the Key under the wall; there is no colours page and no colour entry in Settings. The six colour entries are Fast-moving, Medium-moving, Slow-moving, Dead stock, Best location and Selected; Empty and 2 parts are not clickable. Each entry is a button named by its glossary name, never by a colour ("Fast-moving, change colour"), with `aria-haspopup="dialog"` and `aria-expanded`. Clicking it, or pressing `Enter` or `Space` on it, opens a small colour popover above it, a non-modal `role="dialog"` labelled by its title:
- a title naming what is being changed, with its fixed glyph or cue ("Fast-moving ▲ colour");
- eight preset colours (`{components.colour-presets}`), a `radiogroup` ("Fast-moving colours") of named `radio` swatches with the current one ringed and checked. They are eight clearly different colours, not shades of one hue: the entry's default first ("Default"), then the same seven in every popover, named by their colour ("Orange", "Brown", "Lime", "Teal", "Cyan", "Magenta", "Pink"). These fixed swatches are the only place a colour word is used. Every preset passes that entry's contrast check, and with the other five colours at their defaults no preset gives a likeness warning;
- a Default chip showing the default swatch;
- nothing else to choose from: the eight presets are the only colours that can be chosen. The popover has no colour picker, no colour code and no field for typing a code (user decision 2026-11-29);
- the contrast and likeness warnings for this colour (the checks below), shown under the presets only when a check fails, linked to the presets with `aria-describedby` and announced with `role="status"`. Since every preset passes its contrast check, a warning shows only when two entries are given the same or a similar colour, or for a colour kept in this browser before 2026-11-29 that is none of the eight;
- **Reset this colour** (back to the default for this colour only) and **Done**.

Focus starts on the current preset, or on the first one when the current colour is none of the eight. Arrow keys move between presets and preview each one live on the wall behind the popover, so the choice is judged on the real wall. **Done** or a click outside keeps the pick and announces it ("Fast-moving colour changed"). `Esc` restores the colour the entry had when the popover opened, then closes. Either way focus returns to the Key entry. The popover flips or shifts to stay inside the viewport, also at 200% zoom.

**Key colours (FR-42).** Each of the six colours (fast-moving, medium-moving, slow-moving, dead stock, best location and selection) keeps its fixed glyph or cue (▲, ◆, ▼, slashed ring, the BEST tag, the selection frame) whatever its colour. A change applies at once to every wall, mini-wall, wall crop and class swatch; the printed move list stays black and white.

The popover's checks measure each colour where it is drawn (pairs and default ratios in DESIGN.md, Colors):
- **Movement classes:** against the wall face `{colors.wall}` and against an open slot `{colors.slot-empty}`. Not against white: on paper a class swatch always has an ink outline.
- **Best location:** against the wall and an open slot, plus ink text on it (the BEST tag) at 4.5:1.
- **Selection:** against its dark casing `{colors.slot-empty}` on the wall, and against white `{colors.surface}` on paper.

A failing pair shows a warning naming the colour and the background, for example "Slow-moving on the wall: 2.1:1 (3:1 or more recommended)". A second warning appears when two of the six colours are **too alike** (CIELAB ΔE below 20) and names both: "Slow-moving and Selection look alike (ΔE 12). Bins and the selection frame may be hard to tell apart." The planner can keep either choice. All six defaults pass both checks, so a fresh browser shows no warnings. For best location the planner picks the wall shade; the paper shade is derived by darkening the same hue until white text on it reaches 4.5:1 and the colour reaches 3:1 on white. **Reset this colour** restores that entry's DESIGN.md default; nothing resets every colour at once. The choice is stored in the browser, survives a reload, and changes no plan or import; if storage is blocked, see State Patterns. Focus is never affected: it uses the fixed `{components.focus-ring}`.

## Move list print

Realises FR-38 and UJ-2. The reader is the colleague, who has never seen the app. → [screen map, Move list panel](./mockups/screen-map.svg)

- **Screen view:** a paper preview of the list with a toolbar holding **Print** (primary) and "Back to Recommendations". The toolbar and the app shell are hidden in print (`@media print`).
- **Paper:** A4 portrait. Pure black on white `{components.print-move-list}`. No colour, no tints, no bin swatches. Legible on a black-and-white office printer.
- **Header (every page):** "Move list · Spring re-slot 2026"; "Data as of 2026-09-30 · uploaded 2026-10-02 · 2 rounds" (FR-38); "Generated 2026-11-11 10:05 · Smart Warehouse Planner". The page number "Page 1 of 3" sits in the footer where the browser draws `@page` margin boxes. Firefox draws no `@page` margin boxes, so there its own print footer ("Print headers and footers", on by default) numbers the pages as "1 of N", and its header carries the tab title "Move list · <plan>", the URL and the date, which a page cannot turn off (decided 2026-12-09). The header and column heads repeat on every page regardless.
- **Rounds:** each round starts with a band that survives printing without backgrounds (browsers' default): bold **ROUND 1** in a 1.5px black box, then "one walk · from-location before to-location", between 2px black rules. `print-color-adjust: exact` may be added, but nothing depends on it. Manual moves made before the first run are round 0, and their band reads **ROUND 0** "before the first run". Round numbers print as stored, so a gap (no moves in round 2) stays a gap, and the header's round count is the number of rounds that have a move. A band never ends a page alone: it keeps at least two lines with it. Column heads repeat on each page.
- **Swap lines (FR-51):** the Rule cell reads "Manual · Swap 1/2" with "G-14-01-03 ↔ G-14-04-02" under it, and the lines of one swap follow each other where the order allows. The footnote adds: "Swap: set one bin aside, move the other into its place, then put the first one in."
- **Line:** tick box · Round · Part · Description · From · To · Rule · Note. Every line prints its Round value (FR-38), even under its band. Note is a blank ruled space for the colleague's remark, for example "not at from-location". The from-location is always printed before the to-location. Codes and part numbers are in Barlow bold at 12pt, text at about 10pt, rules 1px.
- **Order:** exactly FR-38's order. The UI never re-sorts the printed list, and the footnote states the rule in plain words: "Lines follow Walk Path; moves out of a location come before moves into it, except in a swap."
- **Reprint:** the generated time is the only thing that tells two printouts apart (UJ-3). It is printed in the header, not in small print.

## Location labels print

Realises FR-48 (stage 2, launcher **LBL**). The reader is whoever sticks the labels on the shelves after the moves.

- **Screen view:** a toolbar with **Print** (primary), **Label type**, the aisle picker and, on the right, the search field; then the heading ("Location labels · Aisle A" or "Part labels · Aisle A"), the count and a line saying the labels show the stock after the moves. Below is an A4 paper preview of the aisle's labels in rows of 3. The toolbar and the app shell are hidden in print.
- **Find a label (decided 2026-12-05):** a search result shows the first aisle with a label of the part or location, marks those labels with the selection tint and outline, scrolls to the first and says "Part 70455: 2 labels in aisle A."; no label says why (States). Choosing another aisle clears the marks.
- **Print one label (user decision 2026-12-06):** each label on the screen paper is a toggle button ("Label A-19-03-01, part 70455"); a click, `Enter` or `Space` chooses it, and a search result chooses its first label. A bar under the heading shows "Chosen label: part 70455 in A-19-03-01", **Copies** (1 to 99, default 1), **Print label** (secondary) and **Clear**. Print label prints only that label, Copies times, in rows of 3 and in the label type on screen; the aisle's paper is not printed. The choice stays when the aisle changes. Like Print, Print label fetches the labels again first and never prints a label the plan no longer has.
- **Paper:** A4, pure black on white; the screen marks (found, chosen, focus) never print.

## Accessibility Floor

Behavioural. Visual contrast lives in `DESIGN.md`.

- **Target WCAG 2.2 AA** for the screen UI [ASSUMPTION: the PRD sets only NFR-10; AA is this spine's proposed floor].
- **No information by colour alone** (NFR-10, PRODUCT.md). Movement class = colour + glyph + name in the legend, tooltip and accessible name. Occupied/empty = bin compared with open slot + the words "occupied"/"empty" + counts. Best location = green frame/rail + "BEST" tag + "best" in text. Rule = "Rule 1/2/3/Manual" text. Outdated = hatch + strike + the word "Outdated" + a cause. No space = the chip text. Applied = ink check + "Applied · move N". Selection = a cased frame, the numbered marker and the arrow, plus "selected" in text. Focus = the fixed double ring, never a recolourable colour.
- **Keyboard:** every form, button, tab, list, the wall grid and the launcher work with the keyboard (Interaction Primitives). Tooltips appear on focus, not only on hover. Nothing is hover-only.
- **Focus** is always visible on paper and on graphite (`{components.focus-ring}`, fixed). Focus is never trapped except inside an open modal dialog (the launcher, Reset…, Delete…). Closing a dialog returns focus to the control that opened it.
- **Screen readers:** each page announces its surface ("Recommendations, round 1, 19 recommendations, 31 no space"). Run results, toasts, save status and the error under a form field use `aria-live="polite"`. Import errors use `role="alert"` and are linked to the failing file tile.
- **Text size and reflow:** the UI stays usable at 200% browser zoom and reflows to one column down to 320 CSS px (Responsive & Platform). Only the wall panel and wide data tables scroll in two dimensions, inside their own regions. With text-spacing overrides, rows, chips and plates grow rather than clip.
- **Targets:** at least 24 × 24px (`{spacing.control-sm}`), except the 17px move markers, which have equivalent targets (row, lifted bin, table row).
- **Motion:** the bin lift animates (≤ 200 ms) only when a move is selected. With `prefers-reduced-motion` it appears instantly, scrolling jumps instead of gliding, and toasts and popovers appear without sliding. Nothing blinks or loops; "Running…" is text, not a spinner.
- **Print:** the move list is legible in black and white with background printing off. Nothing in it depends on colour, grey tone or a filled background.

## Responsive & Platform

Desktop only (NFR-9). There is no phone or tablet layout.

The design width is 1280–1440px, and that is where the two-panel layouts below apply. Narrower viewports, including browser zoom (200% on a 1280–1440px laptop gives 640–720 CSS px), reflow instead of scrolling the whole page sideways (WCAG 1.4.10).

| Viewport width (CSS px) | Behaviour |
|---|---|
| ≥ 1440 | As drawn: aisle tabs over a full-width wall panel (bins 35px), recommendations list 640px plus the detail panel. |
| 1280–1439 | Aisle tabs drop the %, keeping letter and moves. The wall's bins shrink toward 27px, never below. The recommendation detail narrows, and its wall crops show 2 sections instead of 3. |
| 1024–1279 | The recommendation detail stacks under the list. The aisle tabs scroll sideways inside their row; Whole warehouse shows the aisle cards in two columns. The part panel overlays the page. The wall panel scrolls inside itself. |
| < 1024 (zoom or a narrow window), down to 320 | One column. The flow bar collapses to "Step 3 of 7 · Recommendations ▾" (a menu of the seven steps) and the plan plate to one line; side panels, the detail panel, forms, settings, the saved-plans list, dialogs and the recommendation list stack. Only the wall panel, the wall crops and data tables wider than the viewport scroll in two dimensions inside their own regions (the two-dimensional-content exception); the page itself never scrolls sideways. Below about 500 CSS px of viewport height the toolbar scrolls with the page. No "too narrow" notice is shown. |

Browser print is part of the platform: Chrome, Edge and Firefox print dialogs, with no PDF export (out of scope).

## Inspiration & Anti-patterns

The direction came from a round of ten divergent concepts (memlog 2026-11-11). The user chose **05 Bin Wall** as "very intuitive and easy to use".

- **Lifted from the real shelf:** the elevation view, coloured picking bins, label windows and louvre panels. A planner who walks the aisles recognises the wall at once.
- **Lifted from parts catalogues:** condensed codes as the main typographic voice, and every item identified by its number first.
- **Kept from the concept round as a discipline:** "every bin is a real location code, every move shows from, to and why".
- **Not chosen:** 01 Exploded Parts Catalogue (dimetric exploded view, very dense at 10px cells), 02 Orienteering Course (plan as a course to walk; long legs tangle), 03 Visible Record Index (card-cabinet strips; shape cues only work when a drawer is pulled out), 04 Construction Drawing Set (drawings and revisions; hatching turns grey at small sizes), 06 Floor Marking (floor signage; a dense hybrid), 07 Network Diagram (metro map; mirrored rows could read as physical layout), 08 Guide Map (visitor map; risk of reading as decoration), 09 Exposure Sheets (overlay sheets; hatches blur on weak printers), 10 Coupon Book (rounds as tear-off coupons; it also set aisle A to 99% occupied, against the 65–87% in the data). The risks are the ones each concept card named. The memlog does not record the user's reasons for not choosing them.
- **Rejected for this product:** a red/green occupancy grid (colour-only, and it fights the class colours), heat maps, KPI tile dashboards, distance or "metres saved" visuals, AI-sounding copy, gamified progress.

## Key Flows

UJ-1 to UJ-3 are the PRD's journeys. UJ-4 to UJ-8 are UX journeys written in this spine only (drafted and accepted by the user on 2026-11-16); the PRD does not number them.

### UJ-1. Justas builds a re-slotting plan from a fresh export

Justas, the warehouse planner, suspects the fast-moving parts have drifted to the far aisles.

1. Justas logs in and lands on the saved-plans list (FR-40). There Justas clicks **New Plan**, types "Autumn re-slot" and chooses the Locations, Inventory and Transactions files.
2. The files upload, and the server checks them and computes classes and pick groups. The import passes, and the plan opens on the **Plan overview**: data as of the newest transaction date, uploaded today, the period, the settings, and counts per movement class.
3. Justas opens **Locations** (step 3). The wall shows aisle A. Justas tabs into the wall, arrows across a level and reads tooltips: which parts sit where, occupied or empty.
4. Justas goes to **Best locations**, chooses Whole aisle and marks aisle A, then chooses Level · in all aisles and marks level 1. Green frames and rails appear, the BEST tags appear on the L1 labels, and "best · empty" counts update.
5. In **Recommendations** Justas clicks **Run recommendations**. Round 1 lists rule 1, rule 2 and rule 3 recommendations, each with its reason in numbers, and the "No space" tab shows a count.
6. Justas selects #1 under rule 1. The detail panel lifts the bin out of G-14-04-02 and shows the target A-02-01-01. Justas applies it, and applies most of the others the same way.
7. For one rule 1 part, Justas opens **Other location ▾**, picks another empty best location and applies it.
8. One part would not fit physically, so Justas clicks **Keep in place**. It moves to the Kept in place tab.
9. From the part panel Justas makes a **Manual move** to another location, and the move appears with "M" on the wall.
10. **Climax:** Justas opens **Before/after**. Aisle by aisle, the table shows more fast-moving parts in best locations, more pick groups in the same aisle, and which parts move in and out. On the wall, aisle A's lifted bins have settled into their new slots with applied markers.
11. **Resolution:** the plan is saved automatically. Justas runs again: round 2 offers rule 1 the best locations that the applied rule 2 moves freed.

**Failure path:** the Inventory file lacks the Quantity column. The import stops: "Import stopped: nothing was saved. Inventory.xlsx is missing the column Quantity." The Inventory tile is marked and the other two files stay chosen. Justas fixes the export, re-chooses Inventory.xlsx and runs the import again.

### UJ-2. A colleague carries out the move list

1. Justas opens **Move list** and prints it from the browser.
2. The colleague takes the printout. The header shows the plan name, the data-as-of date and when it was generated.
3. The colleague starts at the boxed "ROUND 1 · one walk" band and works top to bottom. For each line they go to the from-location, take the part, carry it to the to-location and tick the box.
4. A line into a location always comes after the line that empties it, so no target is ever still full.
5. **Climax:** the last box of round 1 is ticked. Every move out of a location came before the moves into it (a swap excepted, where one bin was set aside), and the walk ended without a single blocked shelf.
6. The colleague turns to the "Round 2" band, whose moves use locations that round 1 freed, and starts the second walk.

**Failure path:** a part is not at its from-location because someone moved it after the export. The colleague writes it in the line's Note space and carries on. Justas decides later. The tool does not track whether moves were carried out.

### UJ-3. Justas continues a saved plan a week later

1. Justas opens the app. The saved-plans list shows "Autumn re-slot" at the top with its last-edited time.
2. Justas opens it. The plan plate shows the same data-as-of date and round, and every mark, move, recommendation (outdated ones included) and no-space part is exactly as it was left.
3. In Recommendations Justas clicks **Undo last move**. The toast names the undone manual move, and the recommendation that the move had made outdated is open again.
4. Justas runs again to get fresh recommendations, then applies two more.
5. Justas prints the move list again.
6. **Climax:** the new printout's header carries a new generated time, so the fresh list is clearly told apart from last week's paper on the desk.
7. To try a different set of best locations without losing this plan, Justas uses **New Plan from this import** from the plan plate menu. The new plan has the same import and none of the marks or moves.

**Failure path (if time allows):** another planner has saved the same plan meanwhile. Justas's next change shows the FR-41 warning. Justas reloads or continues, and a continued change is added on top of theirs.

### UJ-4. Justas changes a colour from the Key

1. On the Locations wall, Justas finds slow-moving bins and the violet selection frame hard to tell apart on the office's old monitor.
2. Justas clicks **Slow-moving** in the Key under the wall. A popover opens above it: "Slow-moving ▼ colour", eight different colours, the current one ringed.
3. Justas arrows through the colours; each one previews live on the wall behind the popover.
4. Teal reads clearly and no warning shows. Justas clicks **Done**. "Slow-moving colour changed" is announced, and focus returns to the Key entry.
5. **Climax:** every wall, mini-wall, wall crop and class swatch uses the new colour. The ▼ glyph is unchanged, and the printed move list stays black and white.
6. **Resolution:** the next morning the colour is still there. It is kept in this browser; no plan changed.

**Failure path:** Justas has changed Fast-moving to Orange and now tries Orange for Slow-moving too. The popover warns "Fast-moving and Slow-moving look alike (ΔE 0). Bins of the two classes may be hard to tell apart." Justas presses `Esc`, and the colour returns to what it was when the popover opened.

### UJ-5. An examiner tries the public demo

1. The examiner opens the public deployment. The demo front page says "Every move comes with a reason." and follows one part through four panels.
2. The examiner clicks **Demo version** and lands on the saved-plans list as `demo`, with no login page (FR-50). Plans are shared, so the list shows plans others have saved, or "No plans yet." with "Demo files: data/sample/".
3. Following the README, the examiner takes the three files from `data/sample/`, clicks **New Plan**, names the plan and chooses the files. The files upload and pass the check, and the plan opens on the Plan overview.
4. From here the examiner goes on as in UJ-1, step 3: the Locations wall, best-location marks, Run recommendations.
5. **Climax:** recommendation #1 shows its reason in numbers and its bin lifted on the wall: the story the front page told, now on the demo data.
6. **Resolution:** Log out in the avatar menu returns to the demo front page.

**Other ways in:** Log in with the README's demo account (`demo`/`demo`), or Create account (username, and the password typed twice).

**Failure path:** on Create account the username is taken: "That username is taken. Try another." Focus moves to the username field, and the examiner picks another.

### UJ-6. Justas checks which parts are picked together

1. After the import Justas opens **Pick groups** (step 4), sorted by shared jobs, most first. Each row shows both parts, the shared jobs, each part's current location, and "Same aisle" or "Different aisles" (FR-20).
2. Near the top: 8044172 (a location in aisle G) with 7181839 (a location in aisle D), 7 shared jobs, different aisles.
3. Justas opens 8044172's part panel: its pick groups and partners, and its current location as a chip. The chip opens the Locations wall at that bin.
4. Justas runs recommendations. A rule 3 row moves 7181839 into aisle G, its partner's aisle, with the reason "Pick group with 8044172 (aisle G): 7 shared jobs (5 or more)". Justas applies it.
5. **Climax:** back on Pick groups the row now says "Same aisle" and shows the part at its new location, because locations come from the planning copy, and Before/after counts one more pick group in the same aisle.

**Empty case:** "No pick groups: no two parts share 5 or more jobs in the period."

### UJ-7. Justas looks through the parts before a run

1. Justas opens **Parts** (step 2): every part ranked by picks, ties in part-number order, each with a why-line ("Fast-moving · 61 picks · G-14-04-02").
2. Justas clicks the Fast-moving ▲ chip, and only fast-moving parts remain.
3. One of them is a bulky part that would not fit a lower bin. Justas opens its part panel and clicks **Keep in place**. A toast says "4410281 is kept in place. Remove the mark from the part or the Kept in place tab." The roster row shows the pin and "kept in place".
4. `Ctrl+/` focuses the search field. Justas types "oil filter", and the results list parts and locations apart. Choosing 8044172 opens its part panel.
5. Justas uses **Manual move…** to put it in an empty location near the dispatch end, and the wall shows it with "M".
6. **Climax:** in the next run the kept-in-place part gets no recommendation, and the manual move is already in the planning copy the run starts from.

**Failure path:** a part with no stock shows "No current location (no stock above zero)", and Manual move… is disabled with that reason.

### UJ-8. Justas jumps around with the launcher

1. Deep in Recommendations, Justas wants the move list and presses `Ctrl+K` (`⌘K`). The launcher drops from the toolbar as a pale floor, the seven steps painted along its yellow tape with their state and live counts, and focus is in the search field.
2. Justas types "mov". The columns give way to one grouped list: Steps (MOV Move list), Actions (Undo last move) and Saved plans. MOV is highlighted, and `Enter` opens the Move list.
3. Later Justas opens the launcher again, types "run" and presses `Enter` on "Run round 2".
4. To compare with another plan, Justas types "spring", and `Enter` opens "Spring re-slot 2026".
5. **Climax:** any step, action or saved plan is `Ctrl+K` and a few letters away, with no mouse.

**Failure path:** "xyz" shows "No feature or saved plan matches “xyz”." `Esc` closes the drawer and returns focus to the grid button. Stage-2 plates read "Coming in stage 2" and cannot be opened.

## Open Questions

**Resolved on 2026-11-13** (each is written into the body; history in `.memlog.md`): applied state, the two best greens, the wall always showing movement class, the demo front page and no demo shortcut, violet selection, Key colours (FR-42, changed only from the Key), and from the review pass: the fixed focus ring, modifier-only shortcuts, reflow, the print band, a Round value on every printed line, and the class defaults `#D85144` / `#417DDC`.

**Resolved on 2026-11-14:** the demo front page redesign (layout B, "Follow one part", with no synthetic-data notice) login in the core (FR-39, FR-40, milestone 2), the Demo version button (FR-50, milestone 2), and FR-41 moved to "if time allows"; the Log in and Create account details in [the log in sheet](./mockups/login.svg): Repeat password, letters-and-numbers usernames, Demo version also on Log in, and Log out to the front page on the public deployment. Later the same day: drag to move or swap on the wall moved into the core (FR-51, milestone 2, mouse-only), with Swap or Put together on an occupied location, chosen parts when a location holds several, undo one move at a time, a keep-in-place warning, and marked swap lines on the move list.

**Mocks redrawn on 2026-11-14 (user picks from three alternatives each):** Locations = alternative A "Aisle in focus" plus the **One aisle | Whole warehouse** switch from alternative B, whose overview is now the Whole warehouse view; screen map = A "Journey storyboard"; recommendations interface = B "List and detail" (state tabs with rule bands); features menu = B "Flow map drawer"; components sheet 1 = B "In context"; components sheet 2 = C "Storybook states" (it also draws the drop dialog). Alternatives and notes: `.working/alternatives-2026-11-14/`.

**Resolved on 2026-11-16 (user decisions; every one is written into the body):**

1. **Wall placement for other code patterns:** Section and Position columns when present, else parsed from the code; codes that match neither are drawn as one continuous run per level in Walk Path order, without section labels (Warehouse wall, Layout rules).
2. **Design width:** 1280px stays the minimum for the two-panel layouts (Responsive & Platform).
3. **Planning copy | Import toggle:** dropped. The wall always shows the planning copy; the before/after table covers "before".
4. **"Effect if applied" panel:** dropped, to stay within FR-37. The reason sentence and the wall crops explain the move.
5. **Apply all:** confirms first, as drafted.
6. **Move list:** blank Note column kept, A4 portrait.
7. **Paper shade of a chosen best colour:** derived from the chosen hue, as drafted.
8. **Colour popover `Esc`:** restores the colour from when the popover opened; Done or a click outside keeps the pick.
9. **Colour presets:** eight per entry and the "too alike" warning below ΔE 20, as drafted. Changed 2026-11-29 (user decision): the eight are different colours instead of shades of one hue, and they are the only choices: the popover has no colour picker, no colour code and no hex field.
10–14. **Journeys:** drafted from the spine and the PRD and accepted as UJ-4 to UJ-8 (Key Flows).
15. **Drag details (FR-51):** all kept as drafted: the drag stays inside the open aisle, the part with the most picks is dragged when there are three or more, all back-parts are checked in a swap, and a drag starts after 4px. The text spec is enough; no separate drag mock is drawn.
16. **Recommendations details:** all kept as drafted: numbered 1, 2, 3 … across the round, Run recommendations secondary, Reset… in a "⋯" menu, actions only in the detail panel's action bar.
17. **Launcher typed search:** one result list grouped as Steps, Actions and Saved plans while typing.

**Updated on 2026-11-16 from the architecture spine** (its Upstream Updates): import as upload progress plus one server step, with Cancel only while uploading; edits wait while a change is saved, then retry or fail; new states for an upload that is too large, a deleted plan, an expired session, login lockout and demo limits; the partner-aisle and moved-back outdated causes; the colour fallback lasts until reload; round 0 and round gaps on paper; "Page X of Y" best effort; undo wording for combined and removed moves; FR-41 adds a change on top instead of replacing the plan.

**Updated on 2026-11-29** (user decision): undoing a move made after the latest run leaves the recommendations as they were before it, so no new run is needed after an undo; only undoing a move older than the latest run makes that run's unapplied recommendations outdated (Undo last move, Outdated, Undo done, UJ-3 step 3).

**No open questions remain.** Unconfirmed defaults are still marked [ASSUMPTION] in the body; they do not block architecture.
