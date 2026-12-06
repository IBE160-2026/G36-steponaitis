# Features menu redesign (2026-12-06)

The user asked for new designs of the features menu (the launcher). Three rounds were drawn by sub-agents; each design is an SVG with its Python generator and a short note in this folder. All rounds show the same synthetic state: plan Spring re-slot 2026 at Recommendations, round 1, 15 to apply.

**Picked: L4 "Floor markings"** (`L-light/L4-floor-markings.svg`). It is installed as `mockups/features-menu.svg` (title and description adjusted), and DESIGN.md (`launcher-floor`, `launcher-tape`, `launcher-plate`, the Launcher component text) and EXPERIENCE.md (surface table, Launcher interaction row, UJ-8) describe it.

## Round 1: three directions

- `A-side-index.svg`: a 420px sheet from the left, steps as a vertical list.
- `B-floor-route.svg`: a graphite warehouse floor, a yellow route tape snaking past the seven steps as stations. **The user liked this one.**
- `C-two-pane.svg`: a centred dialog with a list on the left and a preview on the right.

## Round 2: four variants of B (`B-variants/`)

- `B1-straight-route.svg`: one straight left-to-right tape.
- `B2-light-floor.svg`: B on a light concrete floor.
- `B3-rack-aisles.svg`: rack rows from above, steps on the end-caps.
- `B4-compact-band.svg`: a 350px band under the toolbar.

The user then asked for designs that are light, minimal and easy to understand.

## Round 3: light and minimal (`L-light/`)

- `L1-quiet-line.svg`: a metro-map line with seven stops, no boxes.
- `L2-step-cards.svg`: seven light cards, each with a short purpose line, under a progress bar.
- `L3-guided.svg`: a headline sentence with a Continue button, then a checklist.
- `L4-floor-markings.svg`: a pale floor, one yellow tape with an ink edge, the steps painted as large numbers; only the current step on a white plate. **Picked.**

## What L4 changes for the build

- The drawer covers about half the screen (448px) instead of most of it; the page stays visible under a light scrim.
- Steps lose their plates: the whole marking is the click target, and hover and focus get the white plate the current step has.
- Plans and views become plain links in one dashed zone. They show no codes, but SAV, NEW, SET, OVR, B/A and LBL still find them in search. The views group is named "Views" (the app and its tests still say "More features").
- Data and actions in `frontend/lib/launcher` stay as they are; the work is in `frontend/modules/launcher/launcher.tsx` and its tests.
