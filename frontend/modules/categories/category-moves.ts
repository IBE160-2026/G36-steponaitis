// Category moves list (FR-52): the state of the list Move parts to categories makes, without React.
// The list is the server's suggestion as it was when the planner pressed the button (like a run,
// it is not remade after each move). What the planner decided per row (applied, skipped) is kept
// here; whether a row still stands is read from the fresh category check, which every command
// refetches: a part that is back at its from-location outside its aisle's categories is open
// again, whatever was decided (an Undo elsewhere), and an undecided part that is no longer there
// has changed since the list was made.

import type { CommandBody } from "@/lib/commands";

import type { CategoryCheck, CategoryMoveRow, CategoryMovesView } from "./api";

/** What the planner decided for a row; a row without a decision is open. */
export type MoveDecision = "applied" | "skipped";
export type MoveDecisions = Readonly<Record<string, MoveDecision>>;

/** A row's state: open to decide, applied, skipped, or no longer as the list had it. */
export type MoveStatus = "open" | "applied" | "skipped" | "changed";

/** A row with its status; `saving` while a command about it waits for the server. */
export type ListedMove = CategoryMoveRow & { status: MoveStatus; saving: boolean };

/**
 * The list as made, the planner's decisions, and the rows of the command being saved with the
 * status each had when it was sent (a row keeps that status until the server answers).
 */
export type MovesList = {
  view: CategoryMovesView;
  decisions: MoveDecisions;
  saving: ReadonlyMap<string, MoveStatus>;
};

export function newMovesList(view: CategoryMovesView): MovesList {
  return { view, decisions: {}, saving: new Map() };
}

/** Each part of the check with the code of the location it is outside its aisle's categories at. */
export function outsideAt(check: CategoryCheck): ReadonlyMap<string, string> {
  return new Map(check.rows.map((row) => [row.part, row.current_location.code]));
}

/** A row's status from its decision and where the fresh check has the part. */
export function moveStatus(
  row: CategoryMoveRow,
  decision: MoveDecision | undefined,
  outside: ReadonlyMap<string, string>,
): MoveStatus {
  const stillOutside = outside.get(row.part) === row.from_location.code;
  if (decision === "applied") return stillOutside ? "open" : "applied";
  if (!stillOutside) return "changed";
  return decision === "skipped" ? "skipped" : "open";
}

// One `ListedMove` object per list row and state, so a row whose state did not change is the same
// object after a command and the table re-renders only the rows that changed.
const listed = new WeakMap<CategoryMoveRow, Map<string, ListedMove>>();

function listedRow(row: CategoryMoveRow, status: MoveStatus, saving: boolean): ListedMove {
  let states = listed.get(row);
  if (!states) {
    states = new Map();
    listed.set(row, states);
  }
  const key = `${status}:${saving}`;
  let found = states.get(key);
  if (!found) {
    found = { ...row, status, saving };
    states.set(key, found);
  }
  return found;
}

/** The list's rows in server order, each with its status. */
export function listedMoves(list: MovesList, check: CategoryCheck): ListedMove[] {
  const outside = outsideAt(check);
  return list.view.moves.map((row) => {
    const sent = list.saving.get(row.part);
    return listedRow(row, sent ?? moveStatus(row, list.decisions[row.part], outside), sent !== undefined);
  });
}

export type MoveCounts = { moves: number; open: number; applied: number; skipped: number; stays: number };

export function moveCounts(rows: readonly ListedMove[], stays: number): MoveCounts {
  const count = (status: MoveStatus) => rows.filter((row) => row.status === status).length;
  return { moves: rows.length, open: count("open"), applied: count("applied"), skipped: count("skipped"), stays };
}

/** `decisions` with `parts` set to `decision`, or cleared when it is undefined. */
export function withDecisions(
  decisions: MoveDecisions,
  parts: readonly string[],
  decision: MoveDecision | undefined,
): MoveDecisions {
  const next: Record<string, MoveDecision> = { ...decisions };
  for (const part of parts) {
    if (decision === undefined) delete next[part];
    else next[part] = decision;
  }
  return next;
}

/** The list while a command about `rows` is being saved. */
export function withSaving(list: MovesList, rows: readonly ListedMove[]): MovesList {
  return { ...list, saving: new Map(rows.map((row) => [row.part, row.status])) };
}

/** The list after that command: nothing is being saved, and `decide` (when given) is applied. */
export function afterSaving(
  list: MovesList,
  decide?: { parts: readonly string[]; decision: MoveDecision | undefined },
): MovesList {
  const decisions = decide ? withDecisions(list.decisions, decide.parts, decide.decision) : list.decisions;
  return { ...list, decisions, saving: new Map() };
}

export type WireMove = { part: string; from: string; to: string };

/** The rows as the commands and the toasts name them. */
export function wireMoves(rows: readonly CategoryMoveRow[]): WireMove[] {
  return rows.map((row) => ({ part: row.part, from: row.from_location.code, to: row.to_location.code }));
}

/** The command that makes these rows' moves, in list order. */
export function applyMovesCommand(rows: readonly CategoryMoveRow[]): CommandBody {
  return { type: "move_to_categories", moves: wireMoves(rows) };
}

/** The command that takes these rows' moves back. */
export function cancelMovesCommand(rows: readonly CategoryMoveRow[]): CommandBody {
  return { type: "cancel_category_moves", moves: wireMoves(rows) };
}
