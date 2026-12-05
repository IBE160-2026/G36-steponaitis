// Plan overview copy (FR-7, FR-18, FR-22, FR-32; design B "Classes and their rules together",
// user decision 2026-12-05). English, sentence case, no exclamation marks.

import { formatDate, formatNumber } from "@/lib/format";

import { EMPTY_BEST_HEADER } from "@/lib/copy";
import { PLAN_VIEWS, type ViewKey } from "@/lib/view-state/steps";

/** A plan view's name as the flow bar and launcher show it, so a rename reaches this page too. */
function viewName(key: ViewKey): string {
  return PLAN_VIEWS.find((view) => view.key === key)?.name ?? key;
}

export const OVERVIEW_TITLE = viewName("overview");
export const DATA_STRIP_LABEL = "Import";
export const FIGURES_HEADING = "Plan in numbers";

export const PARTS_CLASSIFIED = "Parts classified";
export const PARTS_CLASSIFIED_NOTE = "in four movement classes";
export const BEST_LOCATIONS = viewName("best-locations");
export const EMPTY_BEST_LOCATIONS = EMPTY_BEST_HEADER;

export const SETTINGS_HEADING = "Settings";
export const SETTINGS_EDITABLE = "Editable";
export const SETTINGS_READ_ONLY = "Read-only";
export const EDIT_SETTINGS = "Edit settings";
export const VIEW_SETTINGS = "View settings";
export const SETTINGS_LEAD =
  "The class counts below were computed with these rules: each part's class comes from its picks in the period.";
export const SETTINGS_EDITABLE_NOTE =
  "You can change the class limits and the pick group until the first run or move.";

export const MOVEMENT_CLASSES = "Movement classes";
export const CLASS_COLUMN = "Class";
export const RULE_COLUMN = "Rule: picks in the period";
/** The rule column's head on a phone, where the long one would wrap over three lines. */
export const RULE_COLUMN_SHORT = "Rule";
export const PARTS_COLUMN = "Parts";
export const SHARE_COLUMN = "Share";
export const ALL_PARTS = "All parts";
export const MOST_PICKS = "Most picks";
export const NO_PICKS = "No picks";
export const OTHER_SETTINGS = "Other settings";
export const PERIOD_FIXED = "Fixed";
export const PICK_GROUP_NOTE = "Two parts that share this many jobs form a pick group.";

function plural(count: number, one: string, many: string): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

/** "round 0 · no moves yet" / "round 2 · 14 moves". */
export function planStateLine(round: number, moves: number): string {
  return `round ${formatNumber(round)} · ${moves === 0 ? "no moves yet" : plural(moves, "move", "moves")}`;
}

/** "2025-10-01 to 2026-09-30". */
export function periodRange(start: string, end: string): string {
  return `${formatDate(start)} to ${formatDate(end)}`;
}

/** A class's share of all classified parts with one decimal: "6.2%"; "<0.1%" for a few parts of
 * many, so a class with parts never reads like an empty one; "0.0%" when it has none. */
export function shareText(count: number, total: number): string {
  const share = total === 0 ? 0 : (count / total) * 100;
  if (count > 0 && share < 0.05) return "<0.1%";
  return `${share.toFixed(1)}%`;
}

/** The total row's share: "100.0%", or "0.0%" when no part is classified. */
export function totalShareText(total: number): string {
  return total === 0 ? "0.0%" : "100.0%";
}

export function bestLocationsNote(best: number): string {
  return best === 0 ? "None marked yet" : "Marked in Best locations";
}

/** "of 12 best locations" / "of 1 best location". */
export function emptyBestNote(best: number): string {
  return `of ${plural(best, "best location", "best locations")}`;
}

export function keptInPlaceNote(kept: number): string {
  return kept === 0 ? "None yet" : "Recommendations leave them where they are";
}

/** "The 12 months up to 2026-09-30. Picks for every class are counted over this period." */
export function periodNote(months: number, dataAsOf: string): string {
  return `The ${plural(months, "month", "months")} up to ${formatDate(dataAsOf)}. Picks for every class are counted over this period.`;
}

/** The distribution bar's accessible name: every class with its count and share. */
export function distributionLabel(rows: { label: string; count: number; share: string }[]): string {
  const parts = rows.map((row) => `${row.label.toLowerCase()} ${formatNumber(row.count)} (${row.share})`);
  return `Parts by movement class: ${parts.join(", ")}.`;
}
