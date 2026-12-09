// Copy (AD-11, UX-DR39): the one place that words recommendation reasons, "no space" causes,
// outdated causes, the marks toast, and the run, apply and apply all lines and toasts (Story
// 5.7). The server sends them as structured data; nothing else in the frontend turns that data
// into sentences. Class names and pick lines live here too, so the part panel and the
// recommendations say them the same way.

import type {
  AisleCounts,
  AnalysisSettings,
  AppliedInfo,
  ApplyAllDoneEvent,
  BestMark,
  ClassReason,
  ClassThreshold,
  CommandEvent,
  LocationRef,
  OtherLocation,
  MoveListHeader,
  MoveListLine,
  MoveListRound,
  NoSpaceCause,
  OutdatedInfo,
  RecentMove,
  RecommendationReason,
  RecommendationRow,
  RunMeta,
  SettingsChangedEvent,
  StepUndoneEvent,
  UndoPreview,
  WallMove,
  WarehouseCounts,
} from "@/lib/api/plans";
import type { ColourWarning, ContrastBackground, KeyColourEntry, SharedPreset } from "@/lib/colours";
import { formatDate, formatDateTime, formatNumber, formatTime } from "@/lib/format";
import type { LabelType } from "@/lib/view-state/urls";

/** The saved-plans list's title, also the label of New Plan's list of saved plans (FR-2, FR-8). */
export const SAVED_PLANS_TITLE = "Saved plans";
export const LOADING_SAVED_PLANS = "Loading saved plans…";
/** The plate menu and saved-plans row menu item that opens New Plan reusing a plan's import (FR-2). */
export const NEW_PLAN_FROM_IMPORT = "New Plan from this import";
/** The saved-plans row menu item, the confirm's title and its destructive action (FR-12, UX-DR16). */
export const DELETE_PLAN_ITEM = "Delete…";
export const DELETE_PLAN_TITLE = "Delete plan";
export const DELETE_PLAN_CONFIRM = "Delete plan";

/** The delete confirm's question (FR-12): permanent, for everyone, with no archive. */
export function deletePlanQuestion(name: string): string {
  return `Delete “${name}”? The plan, its marks, moves and recommendations are deleted for everyone. There is no archive.`;
}

export type MovementClass = "fast" | "medium" | "slow" | "dead";

/** Glossary names of the movement classes. */
export const CLASS_LABELS: Record<MovementClass, string> = {
  fast: "Fast-moving",
  medium: "Medium-moving",
  slow: "Slow-moving",
  dead: "Dead stock",
};

function plural(count: number, one: string, many: string): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

/** The three-letter code in a bin's label window, shown only when the bin is drawn ≥56px wide (DESIGN.md "Bin"). */
export const CLASS_CODES: Record<MovementClass, string> = {
  fast: "FST",
  medium: "MED",
  slow: "SLW",
  dead: "DED",
};

/** "24 or more", "6–23", "1–5" or "0", from the server's limits (never hard-coded). */
export function thresholdText(threshold: ClassThreshold): string {
  const min = formatNumber(threshold.min_picks);
  if (threshold.max_picks === null) return `${min} or more`;
  if (threshold.max_picks === threshold.min_picks) return min;
  return `${min}–${formatNumber(threshold.max_picks)}`;
}

/** "61 picks in the period (24 or more)"; singular "pick" for 1. */
export function picksLine(picks: number, threshold: ClassThreshold): string {
  return `${plural(picks, "pick", "picks")} in the period (${thresholdText(threshold)})`;
}

/** "8 shared jobs" (singular "1 shared job"). */
export function sharedJobsText(count: number): string {
  return plural(count, "shared job", "shared jobs");
}

/**
 * What a rule 1 move is for (FR-24), after the picks, as segments with the column numbers marked
 * `strong`: " · closer to column 1 (column 14 → 3)" (a fast-moving part already in a best location;
 * the columns are counted from 1, FR-28) or " · fills an empty best location" (a medium-moving
 * part). A fast-moving part on its way into a best location, and rule 2, add nothing.
 */
function purposeSegments(reason: ClassReason): TextSegment[] {
  if (reason.purpose === "closer_to_column_1") {
    if (reason.from_column === null || reason.to_column === null) return [{ text: " · closer to column 1" }];
    return [
      { text: " · closer to column 1 (column " },
      { text: formatNumber(reason.from_column), strong: true },
      { text: " → " },
      { text: formatNumber(reason.to_column), strong: true },
      { text: ")" },
    ];
  }
  if (reason.purpose === "fills_empty_best") return [{ text: " · fills an empty best location" }];
  return [];
}

/**
 * The reason of a recommendation or "no space" entry (FR-28):
 * "Fast-moving: 61 picks in the period (24 or more)",
 * "Medium-moving: 12 picks in the period (6–23) · fills an empty best location" or
 * "Pick group with 2007060 (aisle D): 12 shared jobs (5 or more)".
 */
export function reasonText(reason: RecommendationReason): string {
  if (reason.kind === "class") {
    const line = `${CLASS_LABELS[reason.movement_class]}: ${picksLine(reason.picks, reason.threshold)}`;
    return `${line}${purposeSegments(reason)
      .map((segment) => segment.text)
      .join("")}`;
  }
  const where = reason.partner_aisle === null ? "" : ` (aisle ${reason.partner_aisle})`;
  const minimum = formatNumber(reason.min_shared_jobs);
  return `Pick group with ${reason.partner}${where}: ${sharedJobsText(reason.shared_jobs)} (${minimum} or more)`;
}

/** A piece of a sentence; `strong` pieces are the numbers shown in bold. */
export type TextSegment = { text: string; strong?: boolean };

function thresholdSegments(threshold: ClassThreshold): TextSegment[] {
  const min = formatNumber(threshold.min_picks);
  if (threshold.max_picks === null) return [{ text: min, strong: true }, { text: " or more" }];
  if (threshold.max_picks === threshold.min_picks) return [{ text: min, strong: true }];
  return [{ text: `${min}–${formatNumber(threshold.max_picks)}`, strong: true }];
}

/**
 * `reasonText` as segments with its numbers marked `strong` (the detail panel bolds them, UX-DR33).
 * The segments joined are exactly `reasonText(reason)`.
 */
export function reasonSegments(reason: RecommendationReason): TextSegment[] {
  if (reason.kind === "class") {
    return [
      { text: `${CLASS_LABELS[reason.movement_class]}: ` },
      { text: formatNumber(reason.picks), strong: true },
      { text: ` ${reason.picks === 1 ? "pick" : "picks"} in the period (` },
      ...thresholdSegments(reason.threshold),
      { text: ")" },
      ...purposeSegments(reason),
    ];
  }
  const where = reason.partner_aisle === null ? "" : ` (aisle ${reason.partner_aisle})`;
  return [
    { text: `Pick group with ${reason.partner}${where}: ` },
    { text: formatNumber(reason.shared_jobs), strong: true },
    { text: ` ${reason.shared_jobs === 1 ? "shared job" : "shared jobs"} (` },
    { text: formatNumber(reason.min_shared_jobs), strong: true },
    { text: " or more)" },
  ];
}

/** The plain cause of a "no space" entry, e.g. "No space · no empty location in aisle D". */
export function noSpaceText(cause: NoSpaceCause): string {
  if (cause.rule === "rule_1") return "No space · no empty best location";
  if (cause.rule === "rule_2") return "No space · no empty location outside best locations";
  const aisle = cause.aisle === null ? "the partner's aisle" : `aisle ${cause.aisle}`;
  return `No space · no empty location in ${aisle}${cause.outside_best ? " outside best locations" : ""}`;
}

/** Why a recommendation of `part` is outdated (FR-29), as one sentence. */
export function outdatedText(part: string, outdated: OutdatedInfo): string {
  switch (outdated.cause) {
    case "moved":
      return `${part} has been moved.`;
    case "filled":
      return `${outdated.location ?? "The target"} was filled by a manual move.`;
    case "marks":
      return "The best-location marks changed.";
    case "partner_aisle":
      return `Partner ${outdated.partner ?? ""} is no longer in aisle ${outdated.aisle ?? ""}.`;
    case "moved_back":
      return `${part} was moved back, so move ${outdated.move_number ?? ""} was removed.`;
    case "undo":
      return "Outdated after undo.";
  }
}

export const MARKS_CHANGED = "Best-location marks changed.";
export const VIEW_LABEL = "View";

/**
 * The toast after a mark change (UX-DR14, UX-DR28): "Best-location marks changed · 3
 * recommendations are now outdated · Run recommendations to continue" (singular for 1); the plain
 * sentence when none are. The Recommendations step stays unchecked until the next run (UX-DR6).
 */
export function marksChangedText(outdatedCount: number): string {
  if (outdatedCount <= 0) return MARKS_CHANGED;
  const verb = outdatedCount === 1 ? "is" : "are";
  return `Best-location marks changed · ${plural(outdatedCount, "recommendation", "recommendations")} ${verb} now outdated · Run recommendations to continue`;
}

/** A move's rule as words: "Rule 1", "Rule 2", "Rule 3" or "Manual" (the move toast, the move list). */
export const RULE_LABELS: Record<MoveListLine["rule"], string> = {
  rule_1: "Rule 1",
  rule_2: "Rule 2",
  rule_3: "Rule 3",
  manual: "Manual",
};

type MoveMadeEvent = Extract<CommandEvent, { type: "move_made" }>;
type RunDoneEvent = Extract<CommandEvent, { type: "run_done" }>;

/** "1 recommendation" / "13 recommendations". */
export function recommendationsCount(count: number): string {
  return plural(count, "recommendation", "recommendations");
}

/** "Applied · move 16, round 1": an applied recommendation's row and detail line. */
export function appliedText(applied: Pick<AppliedInfo, "move_number" | "round">): string {
  return `Applied · move ${formatNumber(applied.move_number)}, round ${formatNumber(applied.round)}`;
}

/** The toast after Apply (UX-DR33): "Applied · move 16, round 1 · 1100 C-01-01-01 → A-01-01-03". */
export function appliedToast(event: MoveMadeEvent): string {
  return `${appliedText(event)} · ${event.part} ${event.from_location} → ${event.to_location}`;
}

/** Why Apply all is disabled when the latest run has nothing open to apply (FR-30). */
export const NO_OPEN_TO_APPLY = "No open recommendations to apply.";

/** The Apply all confirm question (UX-DR34). */
export function applyAllQuestion(count: number, round: number): string {
  return `Apply ${recommendationsCount(count)} from round ${formatNumber(round)}? Undo reverses them one move at a time.`;
}

/** The toast after a confirmed Apply all that applied nothing: every row was outdated or kept at the server. */
export const APPLY_ALL_NOTHING_APPLIED = "Nothing applied: the recommendations are outdated or kept in place.";

/**
 * The toast after a confirmed Apply all: "Applied 4 recommendations from round 2." plus " 1 skipped."
 * when any were. Without an `apply_all_done` (the server applied nothing: every row was outdated or
 * kept by then), `APPLY_ALL_NOTHING_APPLIED` (retro item 42).
 */
export function applyAllToast(event: ApplyAllDoneEvent | undefined, round: number): string {
  if (event === undefined) return APPLY_ALL_NOTHING_APPLIED;
  const applied = `Applied ${recommendationsCount(event.applied.length)} from round ${formatNumber(round)}.`;
  return event.skipped.length > 0 ? `${applied} ${formatNumber(event.skipped.length)} skipped.` : applied;
}

/** The polite announcement after a run: "Recommendations, round 1, 13 recommendations, 4 no space". */
export function runAnnouncement(event: RunDoneEvent): string {
  return `Recommendations, round ${formatNumber(event.round)}, ${recommendationsCount(event.recommendations)}, ${formatNumber(event.no_space)} no space`;
}

/** The header's run line: "Run 2026-11-22 14:05 by planner · 13 recommendations · 4 no space". */
export function runLine(run: RunMeta, recommendations: number, noSpace: number): string {
  const when = `${formatDate(run.created_at)} ${formatTime(run.created_at)}`;
  return `Run ${when} by ${run.created_by} · ${recommendationsCount(recommendations)} · ${formatNumber(noSpace)} no space`;
}

// Keep in place (Story 7.1, FR-32, UX-DR37): the link, its state words and its toasts. A mark toast
// never offers Undo.

/** The link that sets the mark, and the one that removes it. */
export const KEEP_IN_PLACE = "Keep in place";
export const REMOVE_KEEP_IN_PLACE = "Remove keep in place";
/** The roster's and part panel's state words beside the pin glyph. */
export const KEPT_IN_PLACE_STATE = "kept in place";
/** A kept recommendation's row and detail line, the Kept tab label and the roster column head. */
export const KEPT_IN_PLACE = "Kept in place";
/** The Kept tab when no part is kept. */
export const NOTHING_KEPT = "Nothing kept in place.";
/** The overview fact's term. */
export const PARTS_KEPT_IN_PLACE = "Parts kept in place";
/** The Kept tab's trailing band: kept parts without an open recommendation in this run. */
export const KEPT_BAND = { tag: "Kept", name: "No open recommendation in this run", note: "Part-number order" } as const;

/** The toast after Keep in place: "0500 is kept in place. Remove the mark from the part or the Kept in place tab." */
export function keptToast(part: string): string {
  return `${part} is kept in place. Remove the mark from the part or the Kept in place tab.`;
}

/** The toast after Remove keep in place. */
export function keepRemovedToast(part: string): string {
  return `${part} is no longer kept in place.`;
}

/** Why Apply is disabled on a kept recommendation (the server's rejection, said first). */
export function keptApplyReason(part: string): string {
  return `${part} is kept in place.`;
}

// Other location (Story 7.2, FR-31, UX-DR36): the listbox of the server's allowed set. There is no
// free-text entry; the toast after an apply is `appliedToast`.

/** The detail action's label (the trigger shows a "▾" glyph after it). */
export const OTHER_LOCATION_LABEL = "Other location";
/** The listbox's accessible name. */
export const OTHER_LOCATIONS_LIST = "Other locations";
/** While the allowed set loads. */
export const LOADING_LOCATIONS = "Loading locations…";
/** When the allowed set could not be loaded. */
export const LOCATIONS_LOAD_FAILED = "Could not load the locations. Try again.";

/** The empty allowed set: "No other location fits rule 1 right now." */
export function noOtherLocationText(rule: RecommendationRow["rule"]): string {
  return `No other location fits rule ${rule.slice("rule_".length)} right now.`;
}

/**
 * An option's second line: "Aisle A · Level 1", and " · #212 goes here" when another open
 * recommendation already goes to the location (choosing it outdates that one, FR-31).
 */
export function otherLocationOptionMeta(location: Pick<OtherLocation, "aisle" | "level" | "targeted_by">): string {
  const where = `Aisle ${location.aisle} · Level ${location.level}`;
  return location.targeted_by === null ? where : `${where} · ${targetedByText(location.targeted_by)}`;
}

/** "#212 goes here": the open recommendation that already goes to an Other location option. */
export function targetedByText(number: number): string {
  return `#${formatNumber(number)} goes here`;
}

/** An option's best tag: "BEST" or "not best". */
export function otherLocationBestText(isBest: boolean): string {
  return isBest ? "BEST" : "not best";
}

/** An option's accessible name: "A-01-01-03, Aisle A · Level 1, BEST" (with " · #212 goes here"). */
export function otherLocationOptionName(location: OtherLocation): string {
  return `${location.code}, ${otherLocationOptionMeta(location)}, ${otherLocationBestText(location.is_best)}`;
}

// Undo last move (Story 7.3, FR-35, UX-DR38): every Undo surface words the server's `undo_preview`
// and `step_undone` here, and nothing else (AD-3). Mark, run, keep and Apply all toasts never offer
// Undo.

/** The control's label, the launcher action's label when there is nothing to undo. */
export const UNDO_LAST_MOVE = "Undo last move";
/** Why Undo last move is disabled when the plan has no steps. */
export const NO_MOVES_TO_UNDO = "No moves to undo";
/** Why Undo last move waits while the plan summary loads: neutral, it does not claim there are no moves. */
export const LOADING_LAST_MOVE = "Loading the last move…";
/** The toast action that undoes the move the toast is about. */
export const UNDO_ACTION = "Undo";
/** The toast when an Undo is clicked while another change is still saving: nothing was undone. */
export const UNDO_BUSY = "Undo did not run: the last change is still saving. Try again.";

/**
 * What Undo last move would do (UX-DR38): "Undo move 3: 9723950 A-03-04-02 → A-05-01-03",
 * "Undo splits move 3: 9723950 returns to A-05-01-03" or
 * "Undo restores move 4: 4410281 G-14-04-02 → A-02-01-01" (a move-back step reversed).
 */
export function undoLabel(preview: UndoPreview): string {
  const number = formatNumber(preview.effect.move_number);
  switch (preview.effect.kind) {
    case "reverts_move":
      return `Undo move ${number}: ${preview.part} ${preview.from_location} → ${preview.to_location}`;
    case "splits_combined_move":
      return `Undo splits move ${number}: ${preview.part} returns to ${preview.from_location}`;
    case "restores_removed_move":
      return `Undo restores move ${number}: ${preview.part} ${preview.to_location} → ${preview.from_location}`;
  }
}

/**
 * The toast after an undo (UX-DR38): "Undid move 3.", "Split move 3." or "Restored move 4.", plus
 * " Unapplied recommendations of round 1 are now outdated. Run recommendations to continue." when
 * the undo outdated any.
 */
export function undoneToast(event: StepUndoneEvent, outdatedCount: number, round: number): string {
  const number = formatNumber(event.undone.effect.move_number);
  const first = {
    reverts_move: `Undid move ${number}.`,
    splits_combined_move: `Split move ${number}.`,
    restores_removed_move: `Restored move ${number}.`,
  }[event.undone.effect.kind];
  if (outdatedCount <= 0) return first;
  return `${first} Unapplied recommendations of round ${formatNumber(round)} are now outdated. Run recommendations to continue.`;
}

// Reset the planning copy (Story 7.4, FR-35, UX-DR38): the "⋯" menu, the launcher action, the
// confirm dialog and the toast. The move count is the server's `move_count` and `moves_removed`
// (effective moves), never counted in the client (AD-3). A reset toast never offers Undo.

/** The aria-label of the Recommendations header's "⋯" menu button. */
export const MORE_ACTIONS = "More actions";
/** The menu item and the launcher action. */
export const RESET_ITEM = "Reset…";
/** The plan-changed dialog (FR-41, Story 15.1): someone else saved the plan since it was opened. */
export const PLAN_CHANGED_TITLE = "This plan has changed";
export const PLAN_CHANGED_TEXT =
  "Someone saved this plan after you opened it. Reload it to see their changes, or keep going and your change is added on top of theirs.";
/** Cancel position: drops the held change and shows the plan as it is now. */
export const PLAN_CHANGED_RELOAD = "Reload plan";
/** Primary: sends the held change again on top of the other planner's changes. */
export const PLAN_CHANGED_KEEP = "Keep going";

/** The confirm dialog's title. */
export const RESET_TITLE = "Reset plan";
/** The confirm dialog's destructive button. */
export const RESET_CONFIRM = "Reset plan";

/**
 * The confirm question (UX-DR38): "Reset removes all 18 moves, the recommendations and the
 * no-space parts. …", "Reset removes 1 move, …" or, with no moves, "Reset removes the
 * recommendations and the no-space parts. …".
 */
export function resetQuestion(moveCount: number): string {
  const moves = moveCount === 0 ? "" : moveCount === 1 ? "1 move, " : `all ${formatNumber(moveCount)} moves, `;
  return `Reset removes ${moves}the recommendations and the no-space parts. Best-location marks and keep-in-place marks stay. The next run is round 1.`;
}

/** The toast after a reset: "Plan reset. 18 moves removed; marks kept. The next run is round 1." */
export function resetToast(movesRemoved: number): string {
  return `Plan reset. ${plural(movesRemoved, "move", "moves")} removed; marks kept. The next run is round 1.`;
}

// Move list (Story 8.3, FR-38, UX-DR52): the print view's header, round bands, rule cells and
// footnotes. Rounds, lines, their order and swap marks are the server's (AD-3, AD-17); only the
// words are made here.

export const MOVE_LIST_TITLE = "Move list";
/** The only primary button of the print view. */
export const PRINT_LABEL = "Print";
/** Why Print is disabled while it fetches the latest move list before printing. */
export const PRINT_BUSY = "Getting the latest moves…";
export const BACK_TO_RECOMMENDATIONS = "Back to Recommendations";
/** A failed move-list fetch without a server message. */
export const MOVE_LIST_LOAD_FAILED = "The move list could not be loaded.";
/** The empty move list, also why Print is disabled then. */
export const NO_MOVES_TO_PRINT = "There are no moves to print.";
/** The tick-box column: "✓" on paper, "Done" for screen readers. */
export const TICK_HEAD = "✓";
export const TICK_HEAD_SR = "Done";
/** The column heads after the tick box, in order. */
export const MOVE_LIST_COLUMNS = ["Round", "Part", "Description", "From", "To", "Rule", "Note"] as const;
/** The band of a round with moves made by a run: "one walk · from-location before to-location". */
export const ROUND_BAND_NOTE = "one walk · from-location before to-location";
export const WALK_PATH_FOOTNOTE =
  "Lines follow Walk Path; moves out of a location come before moves into it, except in a swap.";
export const SWAP_FOOTNOTE = "Swap: set one bin aside, move the other into its place, then put the first one in.";

/** "Move list · Plan A". */
export function moveListTitle(name: string): string {
  return `${MOVE_LIST_TITLE} · ${name}`;
}

/** "1 round" / "3 rounds". */
export function roundsCount(count: number): string {
  return plural(count, "round", "rounds");
}

/** "Data as of 2026-10-30 · uploaded 2026-11-22 · 2 rounds" (the upload date in the viewer's zone). */
export function moveListDataLine(header: Pick<MoveListHeader, "data_as_of" | "uploaded_at" | "rounds">): string {
  return `Data as of ${formatDate(header.data_as_of)} · uploaded ${formatDate(header.uploaded_at)} · ${roundsCount(header.rounds)}`;
}

/** "Generated 2026-11-23 14:05 · Smart Warehouse Planner" (in the viewer's zone). */
export function moveListGeneratedLine(generatedAt: string): string {
  return `Generated ${formatDateTime(generatedAt)} · Smart Warehouse Planner`;
}

/** A round band's tag: "ROUND 2". */
export function roundBandTag(round: number): string {
  return `ROUND ${formatNumber(round)}`;
}

/** A round band's words after the tag: the server's label (round 0) or the one-walk note. */
export function roundBandNote(round: Pick<MoveListRound, "label">): string {
  return round.label ?? ROUND_BAND_NOTE;
}

/** A line's rule cell: "Rule 1", or "Manual · Swap 1/2" for a swap line. */
export function ruleCellText(line: Pick<MoveListLine, "rule" | "swap">): string {
  const label = RULE_LABELS[line.rule];
  if (!line.swap) return label;
  return `${label} · Swap ${formatNumber(line.swap.index)}/${formatNumber(line.swap.size)}`;
}

/** The swap's locations under the rule cell: "A-02-01-01 ↔ G-14-04-02"; null for an ordinary line. */
export function swapLocationsText(line: Pick<MoveListLine, "swap">): string | null {
  return line.swap ? `${line.swap.locations[0]} ↔ ${line.swap.locations[1]}` : null;
}

// The Locations wall (Story 10.2, FR-42, UX-DR40/41/45/48). Every count comes from the server.

export const BEST_TAG = "BEST";
export const OPEN_AS_LIST = "Open as list";
export const OPEN_AS_WALL = "Open as wall";
export const EDIT_BEST_MARKS = "Edit best-location marks";

// The Move markers menu beside Open as list (FR-42, decided 2026-12-02): which kinds of move
// marker the One aisle wall draws. A view choice kept per plan in this browser; never the plan.

export const MOVE_MARKERS = "Move markers";
/** The menu's kinds, named with the glossary's words; each is shown beside its real marker. */
export const MOVE_MARKER_NAMES = {
  recommended: "Recommendations",
  applied: "Applied moves",
  manual: "Manual moves",
  outdated: "Outdated recommendations",
} as const;
export const MOVE_MARKERS_SHOW_ALL = "Show all";
export const MOVE_MARKERS_HIDE_ALL = "Hide all";
/** Under the menu's choices: why one marker can stay on the wall with its kind switched off. */
export const MOVE_MARKERS_SELECTED_NOTE = "The selected move is always shown.";

/** The button's text: "Move markers", "Move markers (2 of 4)" while some are hidden, "Move markers (off)". */
export function moveMarkersButtonText(shown: number, total: number): string {
  if (shown >= total) return MOVE_MARKERS;
  if (shown <= 0) return `${MOVE_MARKERS} (off)`;
  return `${MOVE_MARKERS} (${formatNumber(shown)} of ${formatNumber(total)})`;
}

export const AISLE_TABS_LABEL = "Aisles";
export const KEY_TITLE = "Key";
/** Shown in the Key colour popover when this browser cannot keep the colours (FR-42, Story 11.3). */
export const COLOURS_NOT_KEPT = "Colours can't be kept in this browser; changes last until you reload or close this page.";

/** The Key's entries, in their fixed order: glossary names, never colour words (UX-DR45). */
export const KEY_LABELS = {
  fast: CLASS_LABELS.fast,
  medium: CLASS_LABELS.medium,
  slow: CLASS_LABELS.slow,
  dead: CLASS_LABELS.dead,
  empty: "Empty",
  best: "Best location",
  selected: "Selected",
  twoParts: "2 parts",
} as const;

export type KeyEntry = keyof typeof KEY_LABELS;

export const KEY_ORDER: readonly KeyEntry[] = ["fast", "medium", "slow", "dead", "empty", "best", "selected", "twoParts"];

// The Key colour popover (Story 11.3, FR-42, UX-DR49). `label` is the entry's Key label.

/** A Key colour entry's button: "Slow-moving, change colour". */
export function keyEntryButtonName(label: string): string {
  return `${label}, change colour`;
}

/** The popover title's last word, after the label and its miniature (an SVG, never a glyph character). */
export const COLOUR_TITLE_WORD = "colour";

/** The popover's accessible name: "Slow-moving colour". */
export function colourPopoverTitle(label: string): string {
  return `${label} ${COLOUR_TITLE_WORD}`;
}

/** The preset radiogroup: "Slow-moving colours". */
export function colourPresetsName(label: string): string {
  return `${label} colours`;
}

/** The preset that is the entry's default (always the first of the eight). */
export const DEFAULT_PRESET_NAME = "Default";

/** The seven other presets, the same in every popover. Colour words name these fixed swatches only, never a Key entry. */
export const PRESET_NAMES: Readonly<Record<SharedPreset, string>> = {
  orange: "Orange",
  brown: "Brown",
  lime: "Lime",
  teal: "Teal",
  cyan: "Cyan",
  magenta: "Magenta",
  pink: "Pink",
};

export const DEFAULT_CHIP_LABEL = "Default";
export const RESET_THIS_COLOUR = "Reset this colour";
export const DONE = "Done";

/** Announced after Done or a click outside changed the colour: "Slow-moving colour changed". */
export function colourChanged(label: string): string {
  return `${label} colour changed`;
}

/** An entry as the warnings name it: the class names, "Best location" and "Selection". */
export function colourEntryName(entry: KeyColourEntry): string {
  switch (entry) {
    case "best":
      return "Best location";
    case "selection":
      return "Selection";
    default:
      return CLASS_LABELS[entry];
  }
}

const CONTRAST_WHERE: Record<ContrastBackground, string> = {
  wall: "on the wall",
  "open-slot": "on an open slot",
  "ink-text": "under BEST text",
  casing: "on its casing",
  white: "on white",
};

function alikeObjects(a: KeyColourEntry, b: KeyColourEntry): string {
  const isClass = (entry: KeyColourEntry) => entry !== "best" && entry !== "selection";
  if (isClass(a) && isClass(b)) return "Bins of the two classes";
  if (a === "best" && b === "selection") return "The best-location frame and the selection frame";
  return b === "best" ? "Bins and the best-location frame" : "Bins and the selection frame";
}

/**
 * One popover warning: "Slow-moving on the wall: 1.2:1 (3:1 or more recommended)" (the ratio
 * floored to one decimal) or "Slow-moving and Selection look alike (ΔE 0). Bins and the
 * selection frame may be hard to tell apart." (ΔE floored; names in Key order).
 */
export function colourWarningText(warning: ColourWarning): string {
  if (warning.kind === "contrast") {
    const ratio = (Math.floor(warning.ratio * 10) / 10).toFixed(1);
    return `${colourEntryName(warning.entry)} ${CONTRAST_WHERE[warning.against]}: ${ratio}:1 (${warning.threshold}:1 or more recommended)`;
  }
  const names = `${colourEntryName(warning.a)} and ${colourEntryName(warning.b)}`;
  return `${names} look alike (ΔE ${Math.floor(warning.deltaE)}). ${alikeObjects(warning.a, warning.b)} may be hard to tell apart.`;
}

/** "Aisle A": the open aisle's heading. */
export function aisleHeading(aisle: string): string {
  return `Aisle ${aisle}`;
}

/** The wall's scroll box: it scrolls a wall wider than the page; the grid inside is its tab stop. */
export function wallScrollLabel(aisle: string): string {
  return `Aisle ${aisle} wall, scrollable`;
}

/** "L1": a level's label on the wall. */
export function levelLabel(level: string): string {
  return `L${level}`;
}

/** "BEST 3": a level label's count of single best locations in that level of one run. */
export function bestCountTag(count: number): string {
  return `${BEST_TAG} ${formatNumber(count)}`;
}

/** "7 moves" / "1 move": the moves touching an aisle (latest-run recommendations and this round's manual moves), on its tab. */
export function aisleTabMoves(count: number): string {
  return plural(count, "move", "moves");
}

/** "86.8%": an occupied percent from the server. */
export function percentText(percent: string): string {
  return `${percent}%`;
}

/** "79.2% whole warehouse · 1,584 of 2,000 · 416 empty · 174 best". */
export function wholeWarehouseFigure(counts: WarehouseCounts): string {
  return [
    `${percentText(counts.occupied_percent)} whole warehouse`,
    `${formatNumber(counts.occupied)} of ${formatNumber(counts.locations)}`,
    `${formatNumber(counts.empty)} empty`,
    `${formatNumber(counts.best)} best`,
  ].join(" · ");
}

// The whole-warehouse view (Story 10.6, UX-DR45/58).

/** The Locations wall's One aisle | Whole warehouse control. */
export const LOCATIONS_VIEW_LABEL = "Locations view";
export const SCOPE_LABELS = { aisle: "One aisle", warehouse: "Whole warehouse" } as const;

/** "79.2% occupied": the whole warehouse's first figure. */
export function warehouseOccupiedFigure(counts: WarehouseCounts): string {
  return `${percentText(counts.occupied_percent)} occupied`;
}

/** "416 empty locations". */
export function warehouseEmptyFigure(counts: WarehouseCounts): string {
  return plural(counts.empty, "empty location", "empty locations");
}

/** "174 best locations · 7 of them empty". */
export function warehouseBestFigure(counts: WarehouseCounts): string {
  return `${plural(counts.best, "best location", "best locations")} · ${formatNumber(counts.empty_best)} of them empty`;
}

/** "19 recommendations in round 1", or "No recommendations yet" before any run. */
export function warehouseRunFigure(run: { round: number; recommendations: number } | null): string {
  if (run === null) return "No recommendations yet";
  return `${plural(run.recommendations, "recommendation", "recommendations")} in round ${formatNumber(run.round)}`;
}

/** "194 of 228 · 34 empty": an aisle card's counts. */
export function aisleCardLine(counts: AisleCounts): string {
  return `${formatNumber(counts.occupied)} of ${formatNumber(counts.locations)} · ${formatNumber(counts.empty)} empty`;
}

/** "Selected move: 4410281 · G-14-04-02 → A-02-01-01": the route's text line. */
export function selectedMoveLine(move: { part: string; from_location: { code: string }; to_location: { code: string } }): string {
  return `Selected move: ${move.part} · ${move.from_location.code} → ${move.to_location.code}`;
}

/**
 * "86.8% occupied · 198 of 228 locations · 30 empty · 117 best locations (3 empty) · Walk Path 0–2,270":
 * the open aisle's line, its Walk Path range from the layout.
 */
export function wallAisleLine(counts: AisleCounts, walkPathFirst: string, walkPathLast: string): string {
  return [
    `${percentText(counts.occupied_percent)} occupied`,
    `${formatNumber(counts.occupied)} of ${plural(counts.locations, "location", "locations")}`,
    `${formatNumber(counts.empty)} empty`,
    `${plural(counts.best, "best location", "best locations")} (${formatNumber(counts.empty_best)} empty)`,
    `Walk Path ${formatNumber(walkPathFirst)}–${formatNumber(walkPathLast)}`,
  ].join(" · ");
}

/** "End of aisle A · Walk Path 2,270 →": the wall's end cap. */
export function endCapLabel(aisle: string, walkPathLast: string): string {
  return `End of aisle ${aisle} · Walk Path ${formatNumber(walkPathLast)} →`;
}

// The wall's keyboard grid and tooltips (Story 10.3, FR-42, UX-DR42/43). Every fact comes from the
// server's wall view and recommendations; only the words are made here.

/** "Aisle A", "Level 1 in aisle A", "Level 1 in all aisles", "Location A-01-01-01". */
export function markLabel(mark: BestMark): string {
  switch (mark.kind) {
    case "aisle":
      return `Aisle ${mark.aisle}`;
    case "level":
      return mark.aisle == null ? `Level ${mark.level} in all aisles` : `Level ${mark.level} in aisle ${mark.aisle}`;
    case "location":
      return `Location ${mark.location}`;
  }
}

/** The mark's target in a preview: "aisle A", "level 1 in aisle A", "level 1 in all aisles", "A-07-01-02". */
function markTarget(mark: BestMark): string {
  switch (mark.kind) {
    case "aisle":
      return `aisle ${mark.aisle}`;
    case "level":
      return mark.aisle == null ? `level ${mark.level} in all aisles` : `level ${mark.level} in aisle ${mark.aisle}`;
    case "location":
      return mark.location;
  }
}

/** Why the marking wall sends nothing while the chosen aisle's wall view still loads (Story 10.7). */
export const OPENING_AISLE_REASON = "Opening the aisle…";

/** The marking wall's preview (Story 10.7): "Mark aisle A" or, for an existing mark, "Unmark aisle A". */
export function markPreviewText(mark: BestMark, remove: boolean): string {
  return `${remove ? "Unmark" : "Mark"} ${markTarget(mark)}`;
}

/** The name of Level mode's toolbar of level buttons (epic-10 retro item 87): "Level marks in aisle A". */
export function levelMarksLabel(aisle: string): string {
  return `Level marks in aisle ${aisle}`;
}

/**
 * A level button's name: its preview and its run's sections, so two runs' buttons differ.
 * "Mark level 1 in aisle A, sections 01–10", or "…, section 07" for a run of one section.
 */
export function levelMarkName(preview: string, firstSection: string, lastSection: string): string {
  return firstSection === lastSection
    ? `${preview}, section ${firstSection}`
    : `${preview}, sections ${firstSection}–${lastSection}`;
}

/** A drag over several locations in Single location mode: "Mark 12 locations", "Unmark 1 location". */
export function markRangePreviewText(count: number, remove: boolean): string {
  return `${remove ? "Unmark" : "Mark"} ${plural(count, "location", "locations")}`;
}

/** Beside the Marking mode control in Single location mode on the wall. */
export const MARK_RANGE_HINT = "Click a location, or drag across several.";

// Reset of the best locations (FR-21): the Marks panel's Reset menu, its destructive confirm
// (UX-DR16) and the reasons it cannot be used. Marks have no Undo, so the confirm says what is lost.

/** The Marks panel's menu button. */
export const RESET_MARKS = "Reset";
/** The menu item that resets every aisle. */
export const RESET_MARKS_ALL = "All locations";
/** The menu item for the chosen aisle: "All locations in aisle A" (no aisle chosen: "… in the chosen aisle"). */
export function resetMarksAisleItem(aisle: string | undefined): string {
  return aisle === undefined ? "All locations in the chosen aisle" : `All locations in aisle ${aisle}`;
}
/** The confirm dialog's title. */
export const RESET_MARKS_TITLE = "Reset best locations";
/** The confirm question for one aisle, or for the whole plan (`null`). */
export function resetMarksQuestion(aisle: string | null): string {
  return aisle === null
    ? "Reset removes every best-location mark in the plan. No location is best afterwards. This cannot be undone."
    : `Reset removes the best-location marks in aisle ${aisle}. No location in aisle ${aisle} is best afterwards; the other aisles keep their best locations. This cannot be undone.`;
}
/** The confirm dialog's destructive button: "Reset aisle A" or "Reset all locations". */
export function resetMarksConfirm(aisle: string | null): string {
  return aisle === null ? "Reset all locations" : `Reset aisle ${aisle}`;
}
/** Why Reset is disabled while the plan has no best location. */
export const NO_BEST_TO_RESET = "No best locations to reset.";
/** Why the aisle item is disabled: "Aisle A has no best locations." */
export function noBestInAisle(aisle: string): string {
  return `Aisle ${aisle} has no best locations.`;
}

/** The wall grid's accessible name: "Aisle A bin wall". */
export function wallGridLabel(aisle: string): string {
  return `Aisle ${aisle} bin wall`;
}

/** "Level 1": a level row's header and the tooltip's level line. */
export function levelName(level: string): string {
  return `Level ${level}`;
}

/** A class name inside a sentence: "fast-moving", "dead stock". */
function classInSentence(movementClass: MovementClass): string {
  return CLASS_LABELS[movementClass].toLowerCase();
}

/** "N picks" (singular "1 pick"). */
function picksText(picks: number): string {
  return plural(picks, "pick", "picks");
}

/**
 * A wall cell's accessible name: "A-07-01-02, level 1, best location, occupied, fast-moving"
 * (the top part's class), ", selected" while its part's panel is open, then its moves
 * ("move 1, selected, leaves here").
 */
export function cellName(cell: {
  code: string;
  level: string;
  best: boolean;
  occupied: boolean;
  topClass?: MovementClass;
  selected?: boolean;
  /** The cell's move texts (`cellMoveText`), in drawer order (Story 10.4). */
  moves?: readonly string[];
}): string {
  const words = [cell.code, `level ${cell.level}`];
  if (cell.best) words.push("best location");
  words.push(cell.occupied ? "occupied" : "empty");
  if (cell.occupied && cell.topClass !== undefined) words.push(classInSentence(cell.topClass));
  if (cell.selected) words.push("selected");
  words.push(...(cell.moves ?? []));
  return words.join(", ");
}

type WallPartLike = {
  part: string;
  description: string;
  movement_class: MovementClass;
  picks: number;
  stock: string;
  kept_in_place: boolean;
};

/** One line of a cell's description: "4410281 Oil filter, fast-moving, 33 picks, stock 4[, kept in place]". */
export function cellPartLine(part: WallPartLike): string {
  const line = `${part.part} ${part.description}, ${classInSentence(part.movement_class)}, ${picksText(part.picks)}, stock ${formatNumber(part.stock)}`;
  return part.kept_in_place ? `${line}, ${KEPT_IN_PLACE_STATE}` : line;
}

/** "Occupied · 3 parts", "Occupied · 1 part" or "Empty" (never a colour). */
export function occupancyText(occupied: boolean, parts: number): string {
  return occupied ? `Occupied · ${plural(parts, "part", "parts")}` : "Empty";
}

/** A covering mark in the tooltip: "Level 1 in aisle A (best-location mark)". */
export function markSourceText(mark: BestMark): string {
  return `${markLabel(mark)} (best-location mark)`;
}

/** "Walk Path 2,270". */
export function walkPathText(walkPath: string): string {
  return `Walk Path ${formatNumber(walkPath)}`;
}

/** A part line's facts in the tooltip: "Fast-moving · 33 picks · stock 4". */
export function partStatsText(part: Pick<WallPartLike, "movement_class" | "picks" | "stock">): string {
  return `${CLASS_LABELS[part.movement_class]} · ${picksText(part.picks)} · stock ${formatNumber(part.stock)}`;
}

/** A rule 3 recommendation touching a cell: "Partner 4410281 · 14 shared jobs · recommendation #2". */
export function partnerStripText(partner: string, sharedJobs: number, number: number): string {
  return `Partner ${partner} · ${sharedJobsText(sharedJobs)} · recommendation #${formatNumber(number)}`;
}

/** The pinned tooltip's link to a recommendation: "Show recommendation #2". */
export function showRecommendationLabel(number: number): string {
  return `Show recommendation #${formatNumber(number)}`;
}

/** A line of a wall cell's description, ended with a period so screen readers pause between lines. */
export function descriptionLine(line: string): string {
  return `${line}.`;
}

/** A wall gap cell's name: a section position with no location. */
export const GAP_CELL_LABEL = "No location";

/** Why the pinned tooltip's Manual move… is disabled on an empty location. */
export const EMPTY_LOCATION_REASON = "This location is empty.";

/** Why a Manual move… waits: its part is still loading. */
export const LOADING_PART = "Loading the part…";

// Moves on the wall (Story 10.4, FR-42, UX-DR44/46): the cell names' move texts, the cross-aisle
// target lines, the selected move's hover note and the "Moves touching aisle" drawer. Every entry,
// status and count is the server's wall view; only the words are made here.

/** How one end of a move is drawn on a cell (and named in its accessible name). */
export type MoveMarkKind = "lift" | "target" | "applied" | "manual" | "outdated";

/** Which end of its move a mark is drawn on. */
export type MoveMarkEnd = "from" | "to";

/**
 * A cell's move text, appended to its accessible name: "move 1, leaves here", "move 2, selected,
 * arrives here", "move 3 applied, arrived here", "manual move, arrived here", "move 4 outdated".
 * An applied or manual move drawn on its from-cell (its to-cell is in another aisle) "left here".
 */
export function cellMoveText(mark: {
  kind: MoveMarkKind;
  number: number | null;
  selected: boolean;
  end?: MoveMarkEnd;
}): string {
  const number = mark.number === null ? "" : formatNumber(mark.number);
  const selected = mark.selected ? ", selected" : "";
  switch (mark.kind) {
    case "lift":
      return `move ${number}${selected}, leaves here`;
    case "target":
      return `move ${number}${selected}, arrives here`;
    case "applied":
      return `move ${number} applied${selected}, ${mark.end === "from" ? "left here" : "arrived here"}`;
    case "manual":
      return `manual move${selected}, ${mark.end === "from" ? "left here" : "arrived here"}`;
    case "outdated":
      return `move ${number} outdated${selected}`;
  }
}

/** A target's tooltip line when its move comes from another aisle: "From G-14-04-02 (aisle G)". */
export function moveFromOtherAisleText(from: Pick<LocationRef, "code" | "aisle">): string {
  return `From ${from.code} (aisle ${from.aisle})`;
}

/** The same in the cell's hidden description: "Recommendation 2 arrives here from G-14-04-02". */
export function moveArrivesFromText(number: number, from: string): string {
  return `Recommendation ${formatNumber(number)} arrives here from ${from}`;
}

/** "A-12-04-02 → A-14-02-01". */
export function moveRouteText(move: Pick<WallMove, "from_location" | "to_location">): string {
  return `${move.from_location.code} → ${move.to_location.code}`;
}

/** The joined recommendation's reason, when the versions agree (AD-12). */
type MoveReason = RecommendationRow["reason"];

/**
 * The selected move's hover note (UX-DR44), two lines:
 * "Rule 1 · 8044172 Oil filter - Toyota Corolla" ("Manual · …" for a manual move) and
 * "33 picks (24 or more) · A-12-04-02 → A-14-02-01" (rule 3: "Partner 4410281 · 14 shared jobs ·
 * from → to"; without a joined reason: "33 picks · from → to").
 */
export function hoverNoteLines(move: WallMove, reason?: MoveReason | null): [string, string] {
  const first = `${RULE_LABELS[move.rule]} · ${move.part} ${move.description}`.trimEnd();
  const route = moveRouteText(move);
  let facts = picksText(move.picks);
  if (move.kind === "recommendation" && reason) {
    facts =
      reason.kind === "class"
        ? `${picksText(move.picks)} (${thresholdText(reason.threshold)})`
        : `Partner ${reason.partner} · ${sharedJobsText(reason.shared_jobs)}`;
  }
  return [first, `${facts} · ${route}`];
}

/** "Moves touching aisle A". */
export function movesDrawerTitle(aisle: string): string {
  return `Moves touching aisle ${aisle}`;
}

/** The drawer heading: "Moves touching aisle A · Round 1 · 7 moves · 4 to decide". */
export function movesDrawerHeading(aisle: string, round: number, moves: number, toDecide: number): string {
  return [
    movesDrawerTitle(aisle),
    `Round ${formatNumber(round)}`,
    plural(moves, "move", "moves"),
    `${formatNumber(toDecide)} to decide`,
  ].join(" · ");
}

/** The drawer with no entries: "No moves touch aisle A." */
export function noMovesTouchText(aisle: string): string {
  return `No moves touch aisle ${aisle}.`;
}

/** The collapsed drawer with nothing selected. */
export const NO_MOVE_SELECTED = "No move selected. Select a move on the wall or show all.";

/** The drawer's toggle: "Show all 7". */
export function showAllMovesText(count: number): string {
  return `Show all ${formatNumber(count)}`;
}

/** The drawer's link to the Recommendations step: "Open round 1". */
export function openRoundText(round: number): string {
  return `Open round ${formatNumber(round)}`;
}

/** The drawer table's accessible name. */
export function movesTableLabel(aisle: string): string {
  return movesDrawerTitle(aisle);
}

/** The drawer table's column heads, in order. */
export const MOVES_TABLE_COLUMNS = {
  rule: "Rule",
  part: "Part",
  classPicks: "Class · picks",
  from: "From",
  to: "To",
  status: "Status",
  action: "Action",
} as const;

/** "Fast-moving · 33 picks". */
export function moveClassPicksText(move: Pick<WallMove, "movement_class" | "picks">): string {
  return `${CLASS_LABELS[move.movement_class]} · ${picksText(move.picks)}`;
}

/** A move's marker text for screen readers in the drawer: "Move 1" (its server number) or "Manual move". */
export function moveLabel(move: Pick<WallMove, "kind" | "number">): string {
  if (move.kind === "manual" || move.number === null) return "Manual move";
  return `Move ${formatNumber(move.number)}`;
}

/** A move's status in the drawer: "To decide", "Kept in place", "Applied · move 3", "Outdated", "Manual · move 5". */
export function moveStatusText(move: Pick<WallMove, "status" | "move_number">): string {
  const number = move.move_number === null ? "" : ` · move ${formatNumber(move.move_number)}`;
  switch (move.status) {
    case "open":
      return "To decide";
    case "kept":
      return KEPT_IN_PLACE;
    case "applied":
      return `Applied${number}`;
    case "outdated":
      return "Outdated";
    case "manual":
      return `Manual${number}`;
  }
}

/** An outdated move's status with its cause, when its recommendation row agrees: "Outdated · The best-location marks changed." */
export function moveOutdatedStatusText(part: string, outdated: OutdatedInfo): string {
  return `Outdated · ${outdatedText(part, outdated)}`;
}

/** The selected drawer row's extra word for screen readers. */
export const SELECTED_ROW_TEXT = "selected";

/** Between a route's from- and to-location, for screen readers (the arrow is decorative). */
export const ROUTE_TO_TEXT = "to";

/** The drawer's Apply. */
export const APPLY_LABEL = "Apply";

// Wall crops in the recommendation detail (Story 10.5, FR-42, UX-DR34/57): the crops' names and
// headings, the rule caption, the link to the Locations wall and "Moves in the planning copy".
// Every location's aisle and level come from the import layout, every move from the server.

/** One end of a move in a crop's name: its code, and its aisle and level when the layout has it. */
export type CropEnd = { code: string; aisle?: string; level?: string; best: boolean };

function cropEndText(end: CropEnd): string {
  const words = [end.code];
  if (end.aisle !== undefined) words.push(`aisle ${end.aisle}`);
  if (end.level !== undefined) words.push(`level ${end.level}`);
  if (end.best) words.push("best location");
  return words.join(", ");
}

/** A crop's accessible name: "From G-14-04-02, aisle G, level 4 → to A-02-01-01, aisle A, level 1, best location". */
export function cropName(from: CropEnd, to: CropEnd): string {
  return `From ${cropEndText(from)} → to ${cropEndText(to)}`;
}

/** The heading over a cross-aisle move's first crop: "From aisle G". */
export function cropFromHeading(aisle: string): string {
  return `From aisle ${aisle}`;
}

/** The heading over a cross-aisle move's second crop: "To aisle A". */
export function cropToHeading(aisle: string): string {
  return `To aisle ${aisle}`;
}

/** The caption between (or under) the crops: "Rule 1 · round 1". */
export function cropCaption(rule: RecommendationRow["rule"], round: number): string {
  return `${RULE_LABELS[rule]} · round ${formatNumber(round)}`;
}

/** The detail's link that opens the Locations wall with the move selected. */
export const SHOW_ON_LOCATIONS_WALL = "Show on the Locations wall";

/** The heading of the planning copy's last moves under the crops. */
export const RECENT_MOVES_TITLE = "Moves in the planning copy";

/** "Moves in the planning copy" with no moves. */
export const NO_RECENT_MOVES = "No moves in the planning copy yet.";

/** One recent move: "Move 3 · Rule 1 · 9723950 · A-03-04-02 → A-05-01-03" ("Manual" for a manual move). */
export function recentMoveText(move: RecentMove): string {
  return `Move ${formatNumber(move.move_number)} · ${RULE_LABELS[move.rule]} · ${move.part} · ${move.from_location} → ${move.to_location}`;
}

/**
 * Under the recent moves, from the undo preview's `effect`: "Undo reverses move 3 first",
 * "Undo splits move 3 first" or "Undo restores move 4 first".
 */
export function undoFirstText(preview: UndoPreview): string {
  const number = formatNumber(preview.effect.move_number);
  switch (preview.effect.kind) {
    case "reverts_move":
      return `Undo reverses move ${number} first`;
    case "splits_combined_move":
      return `Undo splits move ${number} first`;
    case "restores_removed_move":
      return `Undo restores move ${number} first`;
  }
}

// Drag on the wall (Stories 12.2 and 12.3, FR-51, UX-DR50): the drop target hints, the drop
// dialogs and the toasts of a drop that moved several parts or swapped. One-part drops reuse the
// manual move toast.

/** The hint on an empty location the dragged part may move to. */
export const MOVE_HERE = "Move here";

/** The hint on an occupied location: a drop there opens the occupied drop dialog. */
export const SWAP_OR_PUT_TOGETHER = "Swap or put together";

/** Why the drop dialog's Move waits: no part is checked. */
export const CHOOSE_PART_TO_MOVE = "Choose at least one part to move.";

/** The drop dialog's title: "Move to G-14-01-04". */
export function dropDialogTitle(to: string): string {
  return `Move to ${to}`;
}

/** The drop dialog's heading over its checkboxes: "Parts to move from G-14-04-02". */
export function partsToMoveFrom(from: string): string {
  return `Parts to move from ${from}`;
}

/** A drop row's facts: "Fast-moving · 4"; the stock alone ("4") for a part without a class. */
export function dropPartStats(movementClass: MovementClass | null, stock: string): string {
  if (movementClass === null) return formatNumber(stock);
  return `${CLASS_LABELS[movementClass]} · ${formatNumber(stock)}`;
}

/** The toast of a drop that moved several parts: "Moved 2 parts: G-14-04-02 → G-14-01-04 (Manual, round 1)." */
export function movedPartsToast(count: number, from: string, to: string, round: number): string {
  return `Moved ${formatNumber(count)} parts: ${from} → ${to} (Manual, round ${formatNumber(round)}).`;
}

/** Why the occupied drop dialog's Swap waits: no part to move back is checked. */
export const CHOOSE_PART_TO_MOVE_BACK = "Choose at least one part to move back.";

/** Why the occupied drop dialog's Swap waits: a part is chosen on both sides (the server's own words). */
export function cannotMoveBothWays(part: string): string {
  return `${part} cannot move both ways.`;
}

/** The occupied drop dialog's buttons. */
export const SWAP = "Swap";
export const PUT_TOGETHER = "Put together";

/** The occupied drop dialog's title: "G-14-01-03 is occupied". */
export function occupiedDialogTitle(to: string): string {
  return `${to} is occupied`;
}

/** The occupied drop dialog's heading over the parts to move back: "Parts to move back to G-14-04-02". */
export function partsToMoveBackTo(from: string): string {
  return `Parts to move back to ${from}`;
}

/** "A", "A and B", "A, B and C" (no Oxford comma). */
function andList(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/**
 * The warning over the occupied drop dialog's buttons when a swap moves a kept part (FR-32):
 * "4410297 is kept in place. Swap anyway?" or "4410297 and 4410300 are kept in place. Swap anyway?".
 */
export function keptSwapWarning(parts: readonly string[]): string {
  return `${andList(parts)} ${parts.length === 1 ? "is" : "are"} kept in place. Swap anyway?`;
}

/** The toast of a confirmed swap: "Swapped G-14-04-02 ↔ G-14-01-03 · 2 manual moves, round 1." */
export function swappedToast(from: string, to: string, moves: number, round: number): string {
  const noun = moves === 1 ? "manual move" : "manual moves";
  return `Swapped ${from} ↔ ${to} · ${formatNumber(moves)} ${noun}, round ${formatNumber(round)}.`;
}

// Categories page (Story 13.2, FR-43, FR-45): keyword rules and aisle categories.

export const CATEGORIES_TITLE = "Categories";
export const KEYWORD_RULES_TAB = "Keyword rules";
export const AISLE_CATEGORIES_TAB = "Aisle categories";
export const KEYWORD_RULES_NOTE =
  "A part gets the category of the first rule whose keyword is a whole word in its description. The rules are the same in every plan.";
export const AISLE_CATEGORIES_NOTE =
  "Each aisle of this plan's import with its categories. An aisle's categories apply to every plan with that aisle.";
export const KEYWORD_LABEL = "Keyword";
export const CATEGORY_LABEL = "Category";
export const POSITION_LABEL = "Position";
export const ADD_RULE = "Add rule";
export const EDIT_RULE_ITEM = "Edit";
export const EDIT_RULE_TITLE = "Edit rule";
export const SAVE_RULE = "Save";
export const DELETE_RULE_ITEM = "Delete…";
export const DELETE_RULE_TITLE = "Delete rule";
export const DELETE_RULE_CONFIRM = "Delete rule";
export const MOVE_UP = "Move up";
export const MOVE_DOWN = "Move down";
export const FIRST_RULE_REASON = "This is the first rule.";
export const LAST_RULE_REASON = "This is the last rule.";
export const NO_KEYWORD_RULES = "No keyword rules yet.";
export const LOADING_KEYWORD_RULES = "Loading the keyword rules…";
export const LOADING_AISLE_CATEGORIES = "Loading the aisle categories…";
export const SAVING_CATEGORIES = "Saving the last change…";
export const NO_RULE_GIVES_CATEGORY = "no keyword rule gives this category";
export const ADD_RULE_FIRST = "Add a keyword rule first to give aisles categories.";
export const NO_AISLE_CATEGORIES = "No categories";
export const EVERY_CATEGORY_ON_AISLE = "Every rule category is on this aisle.";
export const ADD_CATEGORY = "Add";
export const NO_AISLES = "This plan's import has no aisles.";

/** The delete confirm's question: "Delete the rule “oil” → Oils?". */
export function deleteRuleQuestion(keyword: string, category: string): string {
  return `Delete the rule “${keyword}” → ${category}?`;
}

/** The accessible name of a chip's × button: "Remove Oils from aisle A". */
export function removeCategoryLabel(category: string, aisle: string): string {
  return `Remove ${category} from aisle ${aisle}`;
}

/** The accessible name of an aisle's category picker: "Category to add to aisle A". */
export function categoryPickerLabel(aisle: string): string {
  return `Category to add to aisle ${aisle}`;
}

/** The accessible name of an aisle's Add button: "Add the category to aisle A". */
export function addCategoryLabel(aisle: string): string {
  return `Add the category to aisle ${aisle}`;
}

/** A rule row button's accessible name: "Edit oil", "Delete oil…", "Move up oil". */
export function ruleButtonLabel(label: string, keyword: string): string {
  return label.endsWith("…") ? `${label.slice(0, -1)} ${keyword}…` : `${label} ${keyword}`;
}

// Category check (Story 13.3, FR-46): parts outside their aisle's categories.

export const CATEGORY_CHECK_TITLE = "Category check";
export const CATEGORY_CHECK_NOTE =
  "Parts whose category is not one of the categories of the aisle they are in now. Parts without a category, parts with no stock and aisles without categories are not checked.";
export const CATEGORY_CHECK_EMPTY = "Every checked part is in an aisle meant for its category.";
export const CATEGORY_CHECK_PART = "Part";
export const CATEGORY_CHECK_DESCRIPTION = "Description";
export const CATEGORY_CHECK_CURRENT_LOCATION = "Current location";
export const CATEGORY_CHECK_AISLE = "Aisle";
export const CATEGORY_CHECK_AISLE_CATEGORIES = "Aisle categories";

/** "12 parts outside their aisle's categories · 4 aisles without categories" (singular "1 part
 * outside its aisle's categories", "1 aisle without categories"). */
export function categoryCheckCountLine(outside: number, aislesWithout: number): string {
  const parts =
    outside === 1 ? "1 part outside its aisle's categories" : `${formatNumber(outside)} parts outside their aisle's categories`;
  const aisles =
    aislesWithout === 1 ? "1 aisle without categories" : `${formatNumber(aislesWithout)} aisles without categories`;
  return `${parts} · ${aisles}`;
}

/** An aisle with its categories: "Aisle A (Filters, Fluids)"; "Aisle A" when it has none. */
export function aisleWithCategories(aisle: string, categories: readonly string[]): string {
  const heading = aisleHeading(aisle);
  return categories.length === 0 ? heading : `${heading} ${categoriesInBrackets(categories)}`;
}

/** An aisle's categories as they follow its name: "(Filters, Fluids)"; "" when it has none. */
export function categoriesInBrackets(categories: readonly string[]): string {
  return categories.length === 0 ? "" : `(${categories.join(", ")})`;
}

/** An aisle in the aisle filter: "A (Filters, Fluids)"; "A" when it has no categories. */
export function aisleOptionLabel(aisle: string, categories: readonly string[]): string {
  return categories.length === 0 ? aisle : `${aisle} ${categoriesInBrackets(categories)}`;
}

/** An aisle's categories on its tab and on its Whole warehouse card: "Filters, Fluids". */
export function aisleCategoriesLine(categories: readonly string[]): string {
  return categories.join(", ");
}

// Category moves (FR-52): Move parts to categories on the Category check, its list and toasts.
// The server suggests the moves and words every refusal (AD-3); the page only shows them.

export const MOVE_TO_CATEGORIES = "Move parts to categories";
export const MAKING_CATEGORY_MOVES = "Making the list…";
export const CATEGORY_MOVES_LOAD_FAILED = "Could not make the list. Try again.";
export const NOTHING_OUTSIDE_CATEGORIES = "No part is outside its aisle's categories.";
export const CATEGORY_MOVES_TITLE = "Moves to category aisles";
export const CATEGORY_MOVES_NOTE =
  "Each part moves to a location in an aisle that has its category: an empty one, or one that another move on the list leaves (marked “after” that part). Apply on such a row also makes the moves it waits for, and Cancel also takes back the moves that followed it. Best locations are left alone: a part in a best location stays, and no part moves into one. A location that holds several parts is left alone too. A move is saved as a manual move.";
export const CATEGORY_MOVES_EMPTY = "No part can be moved to an aisle that has its category.";
export const CATEGORY_MOVE_FROM = "From";
export const CATEGORY_MOVE_TO = "To";
export const CATEGORY_MOVE_TO_AISLE = "To aisle";
export const CATEGORY_MOVE_DECISION = "Change";
export const CATEGORY_MOVE_APPLY = "Apply";
export const CATEGORY_MOVE_SKIP = "Skip";
export const CATEGORY_MOVE_CANCEL = "Cancel";
export const CATEGORY_MOVES_APPLY_ALL = "Apply all";
export const CATEGORY_MOVES_SKIP_ALL = "Skip all";
export const CATEGORY_MOVES_CANCEL_ALL = "Cancel all";
export const CATEGORY_MOVES_CLOSE = "Close the list";
/** The Cancel all confirm's two buttons (its dismiss button cannot be called Cancel too). */
export const CATEGORY_MOVES_KEEP = "Keep the changes";
export const CATEGORY_MOVES_MOVE_BACK = "Move them back";
export const CATEGORY_MOVE_APPLIED = "Applied";
export const CATEGORY_MOVE_SKIPPED = "Skipped";
export const CATEGORY_MOVE_SAVING = "Saving…";
export const CATEGORY_MOVE_CHANGED = "Changed since the list was made";
export const NO_CATEGORY_MOVES_TO_APPLY = "No moves left to apply.";
export const NO_CATEGORY_MOVES_TO_SKIP = "No moves left to skip.";
export const NO_CATEGORY_MOVES_TO_CANCEL = "Nothing is applied or skipped.";
export const CATEGORY_STAYS_TITLE = "Parts that stay";
export const CATEGORY_STAY_CAUSE = "Why it stays";

/** "Apply all (12)", "Skip all (12)", "Cancel all (3)". */
export function countedLabel(label: string, count: number): string {
  return `${label} (${formatNumber(count)})`;
}

/** A row button's accessible name: "Apply 9723950", "Skip 9723950", "Cancel 9723950". */
export function categoryMoveButtonLabel(label: string, part: string): string {
  return `${label} ${part}`;
}

/** Under a to-location another row has to leave first: "after 9723950", "after 9723950 and 9723951", "after 3 other moves". */
export function categoryMoveAfter(parts: readonly string[]): string {
  if (parts.length > 2) return `after ${formatNumber(parts.length)} other moves`;
  return `after ${andList(parts)}`;
}

/** Why Apply is off on a row that waits for a skipped row. */
export function categoryMoveBlocked(part: string): string {
  return `${part} has to move first, and it is skipped.`;
}

/** "12 moves" / "1 move". */
function movesCount(count: number): string {
  return plural(count, "move", "moves");
}

/** The list's count line: "12 moves · 3 applied · 1 skipped · 4 parts stay" ("1 part stays"). */
export function categoryMovesCountLine(counts: {
  moves: number;
  applied: number;
  skipped: number;
  stays: number;
}): string {
  const stays = counts.stays === 1 ? "1 part stays" : `${formatNumber(counts.stays)} parts stay`;
  return `${movesCount(counts.moves)} · ${formatNumber(counts.applied)} applied · ${formatNumber(counts.skipped)} skipped · ${stays}`;
}

/** The polite announcement after the list is made: "Moves to category aisles: 12 moves, 4 parts stay". */
export function categoryMovesAnnouncement(moves: number, stays: number): string {
  const staying = stays === 1 ? "1 part stays" : `${formatNumber(stays)} parts stay`;
  return `${CATEGORY_MOVES_TITLE}: ${movesCount(moves)}, ${staying}`;
}

/** The Apply all confirm: "Move 12 parts to an aisle that has their category? …". */
export function applyAllCategoryMovesQuestion(count: number): string {
  const parts = count === 1 ? "1 part to an aisle that has its category" : `${formatNumber(count)} parts to an aisle that has their category`;
  return `Move ${parts}? Each move is saved as a manual move. Cancel all takes them back.`;
}

/** The Cancel all confirm: "Move 12 parts back to where they were? 3 skipped moves go back on the list." */
export function cancelAllCategoryMovesQuestion(applied: number, skipped: number): string {
  const back = applied === 1 ? "Move 1 part back to where it was?" : `Move ${formatNumber(applied)} parts back to where they were?`;
  if (skipped <= 0) return back;
  const again = skipped === 1 ? "1 skipped move goes back on the list." : `${formatNumber(skipped)} skipped moves go back on the list.`;
  return `${back} ${again}`;
}

/** " · 2 recommendations are now outdated" after a category toast; "" when none are. */
function nowOutdated(outdatedCount: number): string {
  if (outdatedCount <= 0) return "";
  const verb = outdatedCount === 1 ? "is" : "are";
  return ` · ${plural(outdatedCount, "recommendation", "recommendations")} ${verb} now outdated`;
}

/**
 * The toast after category moves: "Moved 9723950 A-01-01-01 → H-01-01-02 (Manual, round 0)" for
 * one, "Moved 12 parts to aisles that have their category (Manual, round 0)" for several, plus
 * the outdated recommendations when the moves outdated any.
 */
export function categoryMovesToast(
  moves: readonly { part: string; from: string; to: string }[],
  round: number,
  outdatedCount: number,
): string {
  const tail = `(Manual, round ${formatNumber(round)})${nowOutdated(outdatedCount)}`;
  if (moves.length === 1) return `Moved ${moves[0].part} ${moves[0].from} → ${moves[0].to} ${tail}`;
  return `Moved ${formatNumber(moves.length)} parts to aisles that have their category ${tail}`;
}

/** The toast after a cancel: "Moved 9723950 back to A-01-01-01" or "Moved 12 parts back to where they were". */
export function categoryMovesCancelledToast(
  moves: readonly { part: string; from: string }[],
  outdatedCount: number,
): string {
  const first =
    moves.length === 1
      ? `Moved ${moves[0].part} back to ${moves[0].from}`
      : `Moved ${formatNumber(moves.length)} parts back to where they were`;
  return `${first}${nowOutdated(outdatedCount)}`;
}

/** "B", "B and C", "B, C and D" after "aisle"/"aisles". */
function aislesText(aisles: readonly string[]): string {
  return `${aisles.length === 1 ? "aisle" : "aisles"} ${andList(aisles)}`;
}

/** Why a part of the check gets no move (FR-52), from the server's cause. */
export function categoryStayText(stay: {
  cause: "kept" | "best_location" | "no_aisle" | "shared_location" | "no_space";
  category: string;
  aisles: readonly string[];
}): string {
  switch (stay.cause) {
    case "kept":
      return KEPT_IN_PLACE;
    case "best_location":
      return "In a best location";
    case "no_aisle":
      return `No aisle has the category ${stay.category}`;
    case "shared_location":
      return "Shares its location with another part";
    case "no_space":
      return `No room outside the best locations in ${aislesText(stay.aisles)}`;
  }
}

// Labels (Story 14.1, FR-48): the print view's title, label type menu, aisle picker, heading, count
// and the line of an aisle without stock. Aisles, labels and their order are the server's (AD-3);
// only the words are made here.

export const LABELS_TITLE = "Location labels";
/** The button next to Print that opens the choice between the label types (decided 2026-12-02). */
export const LABEL_TYPE = "Label type";
/** The label types by name: the menu's two choices, and the first words of the heading. */
export const LABEL_TYPE_NAMES: Record<LabelType, string> = {
  location: LABELS_TITLE,
  part: "Part labels",
};
export const LABELS_AISLE = "Aisle";
export const LABELS_LOAD_FAILED = "The labels could not be loaded.";
/** Shown on screen (never printed) when the chosen aisle has no label. */
export const LABELS_EMPTY_AISLE = "No parts are stocked in this aisle.";
/** Why Print is disabled on an aisle without labels. */
export const NO_LABELS_TO_PRINT = "There are no labels to print.";
/** Why Print is disabled while the labels are fetched again (they follow the plan's stock). */
export const LABELS_PRINT_BUSY = "Getting the latest labels…";
/** Shown on screen (never printed) next to the count: the labels are the stock after the plan's moves. */
export const LABELS_AFTER_MOVES =
  "The labels show each part where the plan puts it. Print them after the moves are carried out.";

/** "Location labels · Aisle A", or "Part labels · Aisle A". */
export function labelsHeading(aisle: string, type: LabelType = "location"): string {
  return `${LABEL_TYPE_NAMES[type]} · ${LABELS_AISLE} ${aisle}`;
}

/** "123 labels" (singular "1 label"). */
export function labelsCountLine(count: number): string {
  return plural(count, "label", "labels");
}

/** What the Labels page's search found: a part number or a location code, exactly as the server gave it. */
export type LabelTarget = { kind: "part" | "location"; value: string };

/** "Part 70455: 2 labels in aisle A." (on screen, never printed). */
export function labelsFoundLine(target: LabelTarget, count: number, aisle: string): string {
  const what = target.kind === "part" ? "Part" : "Location";
  return `${what} ${target.value}: ${plural(count, "label", "labels")} in aisle ${aisle}.`;
}

/** The most copies of one label a print of it makes. */
export const MAX_LABEL_COPIES = 99;
/** Printing one label (decided 2026-12-06): a label is chosen on the paper or with Search. */
export const CHOOSE_LABEL_HINT = "To print one label, click it on the paper or find it with Search.";
export const LABEL_COPIES = "Copies";
export const PRINT_ONE_LABEL = "Print label";
export const CLEAR_CHOSEN_LABEL = "Clear";
/** The chosen label left the plan's stock (another planner moved its part): nothing prints. */
export const CHOSEN_LABEL_GONE = "The chosen label is no longer in the plan. Choose another label.";
export const LABEL_COPIES_INVALID = `Enter a whole number of copies from 1 to ${MAX_LABEL_COPIES}.`;

/** "Chosen label: part 70455 in A-19-03-01". */
export function chosenLabelLine(part: string, code: string): string {
  return `Chosen label: part ${part} in ${code}`;
}

/** A label card's accessible name: "Label A-19-03-01, part 70455". */
export function labelCardName(code: string, part: string): string {
  return `Label ${code}, part ${part}`;
}

/** Why a search result has no label: an unstocked part, or a location that holds no part. */
export function noLabelLine(target: LabelTarget): string {
  return target.kind === "part"
    ? `Part ${target.value} has no label: it is not stocked in any location.`
    : `Location ${target.value} has no label: no part is stocked there.`;
}

// Settings (FR-18, decided 2026-12-03): the class limits and the pick-group minimum are changed on
// the plan's Settings page while the plan has no run and no move; the period is not. The two order
// sentences are the server's (`validation_failed`), word for word, so the page and the server say
// the same thing.

/** The terms of the two settings that are not a movement class. */
export const PERIOD_TERM = "Period";
export const PICK_GROUP_TERM = "Pick group";

/** The four numbers the planner can change, by their field in the plan's settings. */
export type SettingsField = Exclude<keyof AnalysisSettings, "period_months">;

/** The visible label of each number input. */
export const SETTINGS_FIELD_LABELS: Record<SettingsField, string> = {
  fast_min_picks: `${CLASS_LABELS.fast}: lowest number of picks`,
  medium_min_picks: `${CLASS_LABELS.medium}: lowest number of picks`,
  slow_min_picks: `${CLASS_LABELS.slow}: lowest number of picks`,
  pick_group_min_shared_jobs: `${PICK_GROUP_TERM}: lowest number of shared jobs`,
};

/** The highest number a setting can be given. */
export const SETTING_MAX = 1_000_000;
/** Under a field that is empty, not a whole number, below 1 or above the highest number. */
export const SETTING_NOT_IN_RANGE = `Enter a whole number from 1 to ${formatNumber(SETTING_MAX)}.`;
export const MEDIUM_NOT_BELOW_FAST = "The medium-moving limit must be lower than the fast-moving limit.";
export const SLOW_NOT_BELOW_MEDIUM = "The slow-moving limit must be lower than the medium-moving limit.";
/** Shown in place of a range while the numbers typed do not give one. */
export const NO_RANGE = "—";

// Before/after (FR-37): the two measures of what rule 1 does (FR-24).
/** The column head of the empty best locations. */
export const EMPTY_BEST_HEADER = "Empty best locations";
/** The column head of the fast-moving parts' average column. */
export const FAST_BEST_COLUMN_HEADER = "Fast-moving, average column";
/** An average with nothing to take it of (no fast-moving part in a best location). */
export const NO_AVERAGE = "—";

export const SETTINGS_SAVE = "Save";
export const SETTINGS_DISCARD = "Discard changes";
/** Why Save is disabled while the numbers are the plan's own. */
export const SETTINGS_NO_CHANGES = "No changes to save.";
/** Why Discard changes is disabled while nothing was typed. */
export const SETTINGS_NOTHING_TO_DISCARD = "No changes to discard.";
/** The toast after the planner left Settings with typed numbers that were not saved. */
export const SETTINGS_NOT_SAVED = "The settings were not saved. The numbers you typed are still on the Settings page.";
/** That toast's action: back to the plan's Settings page, where the typed numbers still are. */
export const OPEN_SETTINGS = "Open Settings";
/** Under the form and under the locked list: which plan a change reaches. */
export const SETTINGS_THIS_PLAN_ONLY =
  "Changes apply to this plan only. A new plan starts with the values in the config file.";
/** Why the numbers are read-only once the plan has a run or a move; Reset… follows it. */
export const SETTINGS_LOCKED =
  "The settings can be changed only before the first run or move. Reset the plan to change them.";

/**
 * The toast after a save, from the server's `settings_changed`: "Settings saved. 36 parts changed
 * movement class. The plan has 127 pick groups." Without the event the server changed nothing.
 */
export function settingsSavedToast(event: SettingsChangedEvent | undefined): string {
  if (event === undefined) return "The settings were already saved.";
  const parts = `${plural(event.parts_reclassified, "part", "parts")} changed movement class`;
  return `Settings saved. ${parts}. The plan has ${plural(event.pick_groups, "pick group", "pick groups")}.`;
}
