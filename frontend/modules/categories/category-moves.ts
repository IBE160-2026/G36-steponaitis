// Category moves list (FR-52): the state of the list Move parts to categories makes, without React.
// The list is the server's suggestion as it was when the planner pressed the button (like a run,
// it is not remade after each move). What the planner decided per row (applied, skipped) is kept
// here; whether a row still stands is read from the fresh category check, which every command
// refetches: a part that is back at its from-location outside its aisle's categories is open
// again, whatever was decided (an Undo elsewhere), and an undecided part that is no longer there
// has changed since the list was made.
//
// One list moves every part that can move, so a row's to-location may hold a part another row
// takes away (`waits_for`); two or more parts may change places. Such rows go together: applying
// a row applies the open rows it waits for (`applyWith`), and taking a row back takes back the
// applied rows that moved into the locations it left (`cancelWith`). A row that waits for a
// skipped row cannot be applied until that row is put back.

import type { CommandBody } from "@/lib/commands";

import type { CategoryCheck, CategoryMoveRow, CategoryMovesView } from "./api";

/** What the planner decided for a row; a row without a decision is open. */
export type MoveDecision = "applied" | "skipped";
export type MoveDecisions = Readonly<Record<string, MoveDecision>>;

/** A row's state: open to decide, applied, skipped, or no longer as the list had it. */
export type MoveStatus = "open" | "applied" | "skipped" | "changed";

/**
 * A row with its status; `saving` while a command about it waits for the server. `after` are the
 * parts that still hold the row's to-location: their rows are open or skipped. `blockedBy` is the
 * skipped part an open row cannot be applied without; null when it can be applied.
 */
export type ListedMove = CategoryMoveRow & {
  status: MoveStatus;
  saving: boolean;
  after: readonly string[];
  blockedBy: string | null;
};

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

function listedRow(
  row: CategoryMoveRow,
  status: MoveStatus,
  saving: boolean,
  after: readonly string[],
  blockedBy: string | null,
): ListedMove {
  let states = listed.get(row);
  if (!states) {
    states = new Map();
    listed.set(row, states);
  }
  const key = JSON.stringify([status, saving, after, blockedBy]);
  let found = states.get(key);
  if (!found) {
    found = { ...row, status, saving, after, blockedBy };
    states.set(key, found);
  }
  return found;
}

const NO_PARTS: readonly string[] = [];

/** The list's rows in server order, each with its status and what it waits for. */
export function listedMoves(list: MovesList, check: CategoryCheck): ListedMove[] {
  const outside = outsideAt(check);
  const rows = new Map(list.view.moves.map((row) => [row.part, row]));
  const status = new Map<string, MoveStatus>();
  for (const row of list.view.moves) {
    status.set(row.part, list.saving.get(row.part) ?? moveStatus(row, list.decisions[row.part], outside));
  }
  const standing = (part: string) => status.get(part) === "open" || status.get(part) === "skipped";
  /** The first skipped part among the rows `part`'s row waits for, and those they wait for. */
  function blocker(part: string): string | null {
    const seen = new Set([part]);
    const todo = [...(rows.get(part)?.waits_for ?? [])];
    while (todo.length > 0) {
      const next = todo.pop() as string;
      if (seen.has(next)) continue;
      seen.add(next);
      if (status.get(next) === "skipped") return next;
      if (status.get(next) === "open") todo.push(...(rows.get(next)?.waits_for ?? []));
    }
    return null;
  }
  return list.view.moves.map((row) => {
    const own = status.get(row.part) as MoveStatus;
    const after = row.waits_for.length === 0 ? NO_PARTS : row.waits_for.filter(standing);
    const blockedBy = own === "open" && after.length > 0 ? blocker(row.part) : null;
    return listedRow(row, own, list.saving.has(row.part), after, blockedBy);
  });
}

/** The open rows that can be applied now: none of the rows they wait for is skipped. */
export function appliable(rows: readonly ListedMove[]): ListedMove[] {
  return rows.filter((row) => row.status === "open" && row.blockedBy === null);
}

/**
 * The rows to apply so that `selected` are applied: with them the open rows they wait for, and
 * those they wait for, in list order. Parts that change places are all in it. `rows` is the list
 * as it is now; a selected row that is not open in it is left out.
 */
export function applyWith(rows: readonly ListedMove[], selected: readonly { part: string }[]): ListedMove[] {
  const byPart = new Map(rows.map((listed) => [listed.part, listed]));
  const needed = new Set<string>();
  const todo = selected.map((row) => row.part);
  while (todo.length > 0) {
    const part = todo.pop() as string;
    const listed = byPart.get(part);
    if (!listed || needed.has(part) || listed.status !== "open") continue;
    needed.add(part);
    todo.push(...listed.waits_for);
  }
  return rows.filter((listed) => needed.has(listed.part));
}

/**
 * The rows to take back so that `selected` are taken back: with each applied one the applied rows
 * that moved into the location it left, and those that moved into theirs, in list order. A
 * selected row that is skipped is in it as it is (putting it back is about that row only).
 * `rows` is the list as it is now.
 */
export function cancelWith(rows: readonly ListedMove[], selected: readonly { part: string }[]): ListedMove[] {
  const byPart = new Map(rows.map((listed) => [listed.part, listed]));
  const followers = new Map<string, string[]>();
  for (const listed of rows) {
    if (listed.status !== "applied") continue;
    for (const part of listed.waits_for) followers.set(part, [...(followers.get(part) ?? []), listed.part]);
  }
  const taken = new Set<string>();
  const todo = selected.map((row) => row.part);
  while (todo.length > 0) {
    const part = todo.pop() as string;
    const listed = byPart.get(part);
    if (!listed || taken.has(part)) continue;
    taken.add(part);
    if (listed.status === "applied") todo.push(...(followers.get(part) ?? []));
  }
  return rows.filter((listed) => taken.has(listed.part));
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
