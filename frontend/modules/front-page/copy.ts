// Demo front page copy (Story 9.6, FR-50, UX-DR54). English, sentence case, no exclamation marks.
// The demo part 4410281 is followed from its export row to its printed move-list line; every
// number here is illustrative and matches the static pictures, not a plan.

export { BEST_TAG, CLASS_CODES } from "@/lib/copy";

export const PRODUCT_NAME = "Smart Warehouse Planner";
export const HOW_IT_WORKS = "How it works";
export const HOW_IT_WORKS_ID = "how-it-works";
export const LOG_IN = "Log in";
export const CREATE_ACCOUNT = "Create account";

export const HEADLINE = "Every move comes with a reason.";
export const LEAD =
  "Smart Warehouse Planner reads your warehouse exports and suggests which parts to move where. You decide each one.";
export const DEMO_CAPTION = "Demo version skips the login and opens the app with a demo account.";

export const WALL_LABEL =
  "A shelf wall in aisle G, section 14: part 4410281 lifted out of level 4 and moved to an empty best location on level 1.";
export const WALL_SECTION = "Aisle G · Section 14";

export const DEMO_PART = { number: "4410281", description: "Brake pads, front" } as const;
export const DEMO_FROM = "G-14-04-02";
export const DEMO_TO = "G-14-01-04";

export const REASON_CARD = {
  rule: "RULE 1 · MOVE 1",
  picks: "61 picks in 12 months",
  where: "sits on L4, not best",
  target: `→ ${DEMO_TO}, best location`,
} as const;

// How it works: what the app is and how to use it, then the three rules and how many rounds to run.
// The section the header's How it works link jumps to; the four flow panels follow it.

export const GUIDE_TITLE = "How it works";
export const GUIDE_INTRO =
  "Smart Warehouse Planner turns your warehouse exports into a plan of part moves. Each move shows the rule and the numbers behind it, and nothing changes until you apply it.";

export type GuideStep = { label: string; text: string };

export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    label: "Upload",
    text: "Start a new plan with your Locations, Inventory and Transactions files. Every part is sorted by its picks in the last 12 months: fast (24 or more), medium, slow or dead stock.",
  },
  {
    label: "Tune",
    text: "In Settings, adjust the class limits and the pick-group minimum before your first run. The change applies to this plan only.",
  },
  {
    label: "Explore",
    text: "Pick groups lists parts that are often picked on the same jobs and shows whether they share an aisle. In Categories, you give each aisle its categories, and keyword rules sort parts by their description. Category check then finds parts in the wrong aisle.",
  },
  {
    label: "Decide",
    text: "Mark your best locations and run recommendations. Apply each move or keep the part in place, and see the effect aisle by aisle in Before/after.",
  },
  {
    label: "Print",
    text: "Print the move list, with one walk per round and a tick box per line. Print location or part labels for each aisle, each with a QR code of the part number.",
  },
];

export const RULES_TITLE = "The three rules";

export type GuideRule = { number: 1 | 2 | 3; name: string; text: string };

export const GUIDE_RULES: readonly [GuideRule, GuideRule, GuideRule] = [
  {
    number: 1,
    name: "Fill the best locations",
    text: "Empty best locations are filled from column 1, the closest, outwards. Fast-moving parts go first, and medium-moving parts fill what is left.",
  },
  {
    number: 2,
    name: "Clear the best locations",
    text: "Slow-moving and dead-stock parts are moved out of best locations, to make room for parts that are picked more.",
  },
  {
    number: 3,
    name: "Keep pick groups together",
    text: "A part is moved into the aisle of a partner it is often picked with, so one walk collects both.",
  },
];

export const RULES_NOTE = "Parts only move into empty locations. You can always keep a part in place or move it yourself.";

export const ROUNDS_TITLE = "How many rounds";
export const ROUNDS_TEXT: readonly string[] = [
  "Each run of the rules is a new round, and each round is one walk on the move list.",
  "Two rounds are usually what you need. Round 1 does most of the moves. Round 2 fills the best locations that round 1 cleared, and settles the pick groups that had to wait.",
  "Keep running rounds until one finds nothing more to suggest. The app tells you when that happens.",
];

export const FLOW_TITLE = "One part, start to finish";
export const FLOW_ID = "one-part";

export type FlowPanel = { title: string; subtitle: string };

export const FLOW_PANELS: readonly [FlowPanel, FlowPanel, FlowPanel, FlowPanel] = [
  { title: "In your export", subtitle: "The row you already have" },
  { title: "Classified fast", subtitle: "24 picks or more is fast" },
  { title: "You decide", subtitle: "Apply it, or keep in place" },
  { title: "On the move list", subtitle: "Printed, one walk per round" },
];

export const EXPORT_HEADERS = ["Part", "Location", "Picks"] as const;

export type ExportRow = { part: string; location: string; picks: number; highlighted?: boolean };

export const EXPORT_ROWS: readonly ExportRow[] = [
  { part: "3301877", location: "B-07-04-03", picks: 9 },
  { part: DEMO_PART.number, location: DEMO_FROM, picks: 61, highlighted: true },
  { part: "5520114", location: "C-03-03-01", picks: 33 },
  { part: "6612040", location: "D-11-04-01", picks: 2 },
];

export const CLASSIFIED_PICKS = "61";
export const CLASSIFIED_CAPTION = "picks in the last 12 months";

export const DECIDE_APPLY = "Apply";
export const DECIDE_KEEP = "Keep in place";
export const DECIDE_CAPTION = "Nothing changes until you apply it.";

export const MOVE_LIST_TITLE = "Move list · Spring re-slot 2026";
export const MOVE_LIST_ROUND = "ROUND 1";
export const MOVE_LIST_ROUND_NOTE = "one walk";

export type MoveListLine = { part: string; from: string; to: string };

export const MOVE_LIST_LINES: readonly MoveListLine[] = [
  { part: DEMO_PART.number, from: DEMO_FROM, to: DEMO_TO },
  { part: "5520114", from: "C-03-03-01", to: "A-02-01-02" },
  { part: "3301877", from: "B-07-04-03", to: "A-03-02-01" },
];
