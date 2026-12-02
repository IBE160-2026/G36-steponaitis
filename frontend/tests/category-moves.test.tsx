import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { planRootKey } from "@/lib/api/plans";
import {
  aisleWithCategories,
  applyAllCategoryMovesQuestion,
  cancelAllCategoryMovesQuestion,
  categoriesInBrackets,
  categoryMoveAfter,
  categoryMoveBlocked,
  categoryMovesAnnouncement,
  categoryMovesCancelledToast,
  categoryMovesCountLine,
  categoryMovesToast,
  categoryStayText,
} from "@/lib/copy";
import { outdatedCount } from "@/lib/commands/outdated";
import {
  type CategoryCheck,
  type CategoryMoveRow,
  type CategoryMovesView,
  type CategoryStayRow,
  isCategoryCheckKey,
  planCategoryMovesKey,
} from "@/modules/categories/api";
import { type CategoryMovesControl, CategoryCheckView, makeListReason } from "@/modules/categories/category-check-page";
import {
  afterSaving,
  appliable,
  applyMovesCommand,
  applyWith,
  cancelMovesCommand,
  cancelWith,
  listedMoves,
  moveCounts,
  type MovesList,
  newMovesList,
  wireMoves,
  withDecisions,
  withSaving,
} from "@/modules/categories/category-moves";
import { categoryMoveColumns, CategoryMovesList } from "@/modules/categories/category-moves-list";

// FR-52: Move parts to categories rendered to static markup, and its list state without React
// (Vitest has no DOM; clicks, focus and the round trips are covered in e2e).

const PLAN = "11111111-1111-4111-8111-111111111111";

function ref(code: string, aisle: string, isBest = false) {
  return { code, aisle, level: "1", section: null, position: null, is_best: isBest };
}

function move(
  part: string,
  from: string,
  to: string,
  category: string,
  toCategories: string[],
  waitsFor: string[] = [],
): CategoryMoveRow {
  return {
    part,
    description: `Description ${part}`,
    category,
    from_location: ref(from, from[0]),
    to_location: ref(to, to[0]),
    to_aisle_categories: toCategories,
    waits_for: waitsFor,
  };
}

function stay(part: string, code: string, cause: CategoryStayRow["cause"], aisles: string[]): CategoryStayRow {
  return { part, description: `Description ${part}`, category: "Oils", current_location: ref(code, code[0]), cause, aisles };
}

// Server order (AD-14): shown as given, even when part numbers are not sorted.
const MOVES: CategoryMovesView = {
  version: 4,
  moves: [
    move("P9", "A-01", "B-03", "Oils", ["Oils"]),
    move("P1", "A-02", "C-02", "Oils", ["Belts", "Oils"]),
    move("P3", "B-01", "A-05", "Filters", ["Filters"]),
  ],
  stays: [
    stay("P4", "A-03", "no_space", ["B", "C"]),
    stay("P5", "A-04", "best_location", ["B"]),
    stay("P6", "A-06", "kept", ["B"]),
    stay("P7", "A-07", "no_aisle", []),
    stay("P8", "A-08", "shared_location", ["B"]),
  ],
};

// One list that moves every part that can move: P3 takes the location P9 leaves and P1 the one P3
// leaves; S1 and S2 stand in full aisles and change places.
const CHAIN: CategoryMovesView = {
  version: 4,
  moves: [
    move("P9", "A-01", "B-03", "Oils", ["Oils"]),
    move("P3", "B-01", "A-01", "Filters", ["Filters"], ["P9"]),
    move("P1", "A-02", "B-01", "Oils", ["Oils"], ["P3"]),
    move("S1", "C-01", "D-01", "Belts", ["Belts"], ["S2"]),
    move("S2", "D-01", "C-01", "Wipers", ["Wipers"], ["S1"]),
  ],
  stays: [],
};
const CHAIN_PARTS = ["P9", "P3", "P1", "S1", "S2"];

/** The check with these parts outside their aisle's categories, each at its list from-location. */
function check(parts: readonly string[], moved: Record<string, string> = {}): CategoryCheck {
  const rows = [...MOVES.moves, ...CHAIN.moves.filter((row) => !ALL.includes(row.part))]
    .filter((row) => parts.includes(row.part))
    .map((row) => ({
      part: row.part,
      description: row.description,
      category: row.category,
      current_location: moved[row.part] ? ref(moved[row.part], moved[row.part][0]) : row.from_location,
      aisle_categories: ["Filters"],
    }));
  return { version: 5, rows, outside_count: rows.length, aisles_without_categories: 0 };
}

const ALL = ["P9", "P1", "P3"];

function statuses(list: MovesList, view: CategoryCheck): string[] {
  return listedMoves(list, view).map((row) => `${row.part}:${row.status}${row.saving ? "*" : ""}`);
}

function text(markup: string): string {
  return markup
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
}

function bodyRows(table: string): string[] {
  return table
    .slice(table.indexOf("<tbody"))
    .split("<tr")
    .slice(1)
    .map((tr) => `<tr${tr}`);
}

/** The markup of the table with this accessible name. */
function tableOf(markup: string, label: string): string {
  const start = markup.indexOf(`<table aria-label="${label}"`);
  expect(start).toBeGreaterThanOrEqual(0);
  return markup.slice(start, markup.indexOf("</table>", start));
}

function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...elements(node.props.children as ReactNode)];
}

const NO_HANDLERS = { onApply: () => {}, onSkip: () => {}, onCancel: () => {}, onClose: () => {} };

function listMarkup(list: MovesList, view: CategoryCheck, savingReason?: string): string {
  return renderToStaticMarkup(
    <CategoryMovesList
      planId={PLAN}
      rows={listedMoves(list, view)}
      stays={list.view.stays}
      savingReason={savingReason}
      {...NO_HANDLERS}
    />,
  );
}

function control(overrides: Partial<CategoryMovesControl> = {}): CategoryMovesControl {
  return { list: null, making: false, announcement: "", onMake: () => {}, ...NO_HANDLERS, ...overrides };
}

describe("fr52 category moves copy", () => {
  it("fr52_fr45_an_aisle_is_named_with_its_categories_in_brackets", () => {
    expect(aisleWithCategories("A", ["Filters", "Fluids"])).toBe("Aisle A (Filters, Fluids)");
    expect(aisleWithCategories("B", ["Brakes"])).toBe("Aisle B (Brakes)");
    expect(aisleWithCategories("C", [])).toBe("Aisle C");
    expect(categoriesInBrackets(["Filters", "Fluids"])).toBe("(Filters, Fluids)");
    expect(categoriesInBrackets([])).toBe("");
  });

  it("fr52_count_line_and_announcement_plural_and_singular", () => {
    expect(categoryMovesCountLine({ moves: 1234, applied: 3, skipped: 1, stays: 4 })).toBe(
      "1,234 moves · 3 applied · 1 skipped · 4 parts stay",
    );
    expect(categoryMovesCountLine({ moves: 1, applied: 0, skipped: 0, stays: 1 })).toBe(
      "1 move · 0 applied · 0 skipped · 1 part stays",
    );
    expect(categoryMovesAnnouncement(12, 4)).toBe("Moves to category aisles: 12 moves, 4 parts stay");
    expect(categoryMovesAnnouncement(1, 1)).toBe("Moves to category aisles: 1 move, 1 part stays");
  });

  it("fr52_confirm_questions_say_what_happens", () => {
    expect(applyAllCategoryMovesQuestion(12)).toBe(
      "Move 12 parts to an aisle that has their category? Each move is saved as a manual move. Cancel all takes them back.",
    );
    expect(applyAllCategoryMovesQuestion(1)).toBe(
      "Move 1 part to an aisle that has its category? Each move is saved as a manual move. Cancel all takes them back.",
    );
    expect(cancelAllCategoryMovesQuestion(12, 0)).toBe("Move 12 parts back to where they were?");
    expect(cancelAllCategoryMovesQuestion(1, 3)).toBe(
      "Move 1 part back to where it was? 3 skipped moves go back on the list.",
    );
    expect(cancelAllCategoryMovesQuestion(2, 1)).toBe(
      "Move 2 parts back to where they were? 1 skipped move goes back on the list.",
    );
  });

  it("fr52_fr29_toasts_name_the_move_and_the_outdated_recommendations", () => {
    const one = [{ part: "P9", from: "A-01", to: "B-03" }];
    const two = [...one, { part: "P1", from: "A-02", to: "C-02" }];
    expect(categoryMovesToast(one, 0, 0)).toBe("Moved P9 A-01 → B-03 (Manual, round 0)");
    expect(categoryMovesToast(two, 2, 0)).toBe("Moved 2 parts to aisles that have their category (Manual, round 2)");
    expect(categoryMovesToast(one, 1, 1)).toBe(
      "Moved P9 A-01 → B-03 (Manual, round 1) · 1 recommendation is now outdated",
    );
    expect(categoryMovesToast(two, 1, 3)).toBe(
      "Moved 2 parts to aisles that have their category (Manual, round 1) · 3 recommendations are now outdated",
    );
    expect(categoryMovesCancelledToast(one, 0)).toBe("Moved P9 back to A-01");
    expect(categoryMovesCancelledToast(two, 2)).toBe(
      "Moved 2 parts back to where they were · 2 recommendations are now outdated",
    );
  });

  it("fr52_fr21_fr32_why_a_part_stays", () => {
    expect(categoryStayText({ cause: "kept", category: "Oils", aisles: ["B"] })).toBe("Kept in place");
    expect(categoryStayText({ cause: "best_location", category: "Oils", aisles: ["B"] })).toBe("In a best location");
    expect(categoryStayText({ cause: "no_aisle", category: "Oils", aisles: [] })).toBe("No aisle has the category Oils");
    expect(categoryStayText({ cause: "shared_location", category: "Oils", aisles: ["B"] })).toBe(
      "Shares its location with another part",
    );
    expect(categoryStayText({ cause: "no_space", category: "Oils", aisles: ["B"] })).toBe(
      "No room outside the best locations in aisle B",
    );
    expect(categoryStayText({ cause: "no_space", category: "Oils", aisles: ["B", "C", "D"] })).toBe(
      "No room outside the best locations in aisles B, C and D",
    );
  });

  it("fr52_a_row_that_waits_says_for_which_parts", () => {
    expect(categoryMoveAfter(["P9"])).toBe("after P9");
    expect(categoryMoveAfter(["P9", "P3"])).toBe("after P9 and P3");
    expect(categoryMoveAfter(["P9", "P3", "P1"])).toBe("after 3 other moves");
    expect(categoryMoveBlocked("P9")).toBe("P9 has to move first, and it is skipped.");
  });

  it("fr52_fr29_outdated_count_adds_up_the_events", () => {
    const outdated = (count: number) =>
      ({ type: "recommendations_outdated", count, cause: "moved", round: 1 }) as const;
    const done = { type: "category_moves_done", count: 2, last_move_number: 2, round: 1 } as const;
    expect(outdatedCount([done, outdated(2), outdated(1)])).toBe(3);
    expect(outdatedCount([done])).toBe(0);
  });
});

describe("fr52 category moves list state", () => {
  it("fr52_a_new_list_has_every_row_open_in_server_order", () => {
    const list = newMovesList(MOVES);
    expect(statuses(list, check(ALL))).toEqual(["P9:open", "P1:open", "P3:open"]);
    expect(moveCounts(listedMoves(list, check(ALL)), 5)).toEqual({ moves: 3, open: 3, applied: 0, skipped: 0, stays: 5 });
  });

  it("fr52_applied_and_skipped_rows_keep_their_decision", () => {
    const list = { ...newMovesList(MOVES), decisions: withDecisions({}, ["P9"], "applied") };
    const skipped = { ...list, decisions: withDecisions(list.decisions, ["P1"], "skipped") };
    // P9 was moved, so the fresh check no longer lists it.
    const view = check(["P1", "P3"]);
    expect(statuses(skipped, view)).toEqual(["P9:applied", "P1:skipped", "P3:open"]);
    expect(moveCounts(listedMoves(skipped, view), 5)).toEqual({ moves: 3, open: 1, applied: 1, skipped: 1, stays: 5 });
  });

  it("fr52_fr35_an_applied_row_undone_elsewhere_is_open_again", () => {
    const list = { ...newMovesList(MOVES), decisions: withDecisions({}, ["P9"], "applied") };
    // An Undo put P9 back at its from-location: the check lists it there again.
    expect(statuses(list, check(ALL))).toEqual(["P9:open", "P1:open", "P3:open"]);
  });

  it("fr52_a_part_that_left_its_from_location_has_changed_since_the_list_was_made", () => {
    const list = { ...newMovesList(MOVES), decisions: withDecisions({}, ["P1"], "skipped") };
    // P9 is outside its categories at another location now; P1 is no longer outside at all.
    expect(statuses(list, check(["P9", "P3"], { P9: "D-09" }))).toEqual(["P9:changed", "P1:changed", "P3:open"]);
  });

  it("fr52_cancel_clears_a_decision", () => {
    const decided = withDecisions(withDecisions({}, ["P9"], "applied"), ["P1"], "skipped");
    expect(withDecisions(decided, ["P9", "P1"], undefined)).toEqual({});
    expect(withDecisions(decided, ["P1"], undefined)).toEqual({ P9: "applied" });
    // The input is never changed.
    expect(decided).toEqual({ P9: "applied", P1: "skipped" });
  });

  it("fr52_a_row_keeps_its_status_while_its_command_is_saved", () => {
    const list = newMovesList(MOVES);
    const rows = listedMoves(list, check(ALL));
    const saving = withSaving(list, [rows[0]]);
    // The refetched check already has P9 gone; the row still reads open (and saving), not changed.
    expect(statuses(saving, check(["P1", "P3"]))).toEqual(["P9:open*", "P1:open", "P3:open"]);
    const confirmed = afterSaving(saving, { parts: ["P9"], decision: "applied" });
    expect(statuses(confirmed, check(["P1", "P3"]))).toEqual(["P9:applied", "P1:open", "P3:open"]);
    // A rejected command decides nothing: the row is open as before.
    expect(statuses(afterSaving(saving), check(ALL))).toEqual(["P9:open", "P1:open", "P3:open"]);
  });

  it("fr52_a_row_whose_state_did_not_change_is_the_same_object", () => {
    const list = newMovesList(MOVES);
    const before = listedMoves(list, check(ALL));
    const after = listedMoves({ ...list, decisions: withDecisions({}, ["P1"], "skipped") }, check(ALL));
    expect(after[0]).toBe(before[0]);
    expect(after[2]).toBe(before[2]);
    expect(after[1]).not.toBe(before[1]);
    expect(after[1].status).toBe("skipped");
  });

  it("fr52_a_row_names_the_parts_that_still_hold_its_to_location", () => {
    const fresh = listedMoves(newMovesList(CHAIN), check(CHAIN_PARTS));
    expect(fresh.map((row) => [row.part, row.after, row.blockedBy])).toEqual([
      ["P9", [], null],
      ["P3", ["P9"], null],
      ["P1", ["P3"], null],
      ["S1", ["S2"], null],
      ["S2", ["S1"], null],
    ]);
    // P9 has moved: P3's to-location is free, and P1 still waits for P3.
    const applied = { ...newMovesList(CHAIN), decisions: withDecisions({}, ["P9"], "applied") };
    const after = listedMoves(applied, check(["P3", "P1", "S1", "S2"]));
    expect(after.map((row) => [row.part, row.status, row.after])).toEqual([
      ["P9", "applied", []],
      ["P3", "open", []],
      ["P1", "open", ["P3"]],
      ["S1", "open", ["S2"]],
      ["S2", "open", ["S1"]],
    ]);
  });

  it("fr52_a_row_that_waits_for_a_skipped_row_cannot_be_applied", () => {
    const skipped = { ...newMovesList(CHAIN), decisions: withDecisions({}, ["P9", "S2"], "skipped") };
    const rows = listedMoves(skipped, check(CHAIN_PARTS));
    // P3 waits for the skipped P9, and P1 waits for P3: neither can move. S1 changes places with S2.
    expect(rows.map((row) => [row.part, row.status, row.blockedBy])).toEqual([
      ["P9", "skipped", null],
      ["P3", "open", "P9"],
      ["P1", "open", "P9"],
      ["S1", "open", "S2"],
      ["S2", "skipped", null],
    ]);
    expect(appliable(rows)).toEqual([]);
    expect(appliable(listedMoves(newMovesList(CHAIN), check(CHAIN_PARTS))).map((row) => row.part)).toEqual(CHAIN_PARTS);
  });

  it("fr52_applying_a_row_applies_the_open_rows_it_waits_for", () => {
    const rows = listedMoves(newMovesList(CHAIN), check(CHAIN_PARTS));
    const parts = (found: readonly { part: string }[]) => found.map((row) => row.part);
    expect(parts(applyWith(rows, [rows[0]]))).toEqual(["P9"]);
    expect(parts(applyWith(rows, [rows[1]]))).toEqual(["P9", "P3"]);
    expect(parts(applyWith(rows, [rows[2]]))).toEqual(["P9", "P3", "P1"]);
    // Parts that change places go together, whichever row is applied.
    expect(parts(applyWith(rows, [rows[3]]))).toEqual(["S1", "S2"]);
    expect(parts(applyWith(rows, [rows[4]]))).toEqual(["S1", "S2"]);
    // A row that is already applied is not sent again.
    const applied = { ...newMovesList(CHAIN), decisions: withDecisions({}, ["P9"], "applied") };
    const later = listedMoves(applied, check(["P3", "P1", "S1", "S2"]));
    expect(parts(applyWith(later, [later[2]]))).toEqual(["P3", "P1"]);
  });

  it("fr52_taking_a_row_back_takes_back_the_applied_rows_that_followed_it", () => {
    const parts = (found: readonly { part: string }[]) => found.map((row) => row.part);
    const all = { ...newMovesList(CHAIN), decisions: withDecisions({}, CHAIN_PARTS, "applied") };
    const rows = listedMoves(all, check([]));
    expect(parts(cancelWith(rows, [rows[0]]))).toEqual(["P9", "P3", "P1"]);
    expect(parts(cancelWith(rows, [rows[1]]))).toEqual(["P3", "P1"]);
    expect(parts(cancelWith(rows, [rows[2]]))).toEqual(["P1"]);
    expect(parts(cancelWith(rows, [rows[3]]))).toEqual(["S1", "S2"]);
    expect(parts(cancelWith(rows, [rows[4]]))).toEqual(["S1", "S2"]);
    // Only applied rows follow: P1 is still open here.
    const some = { ...newMovesList(CHAIN), decisions: withDecisions({}, ["P9", "P3"], "applied") };
    const partly = listedMoves(some, check(["P1", "S1", "S2"]));
    expect(parts(cancelWith(partly, [partly[0]]))).toEqual(["P9", "P3"]);
    // Putting a skipped row back is about that row only.
    const skipped = { ...newMovesList(CHAIN), decisions: withDecisions({}, ["P9"], "skipped") };
    const waiting = listedMoves(skipped, check(CHAIN_PARTS));
    expect(parts(cancelWith(waiting, [waiting[0]]))).toEqual(["P9"]);
  });

  it("fr52_several_rows_at_once_take_along_what_each_needs", () => {
    const parts = (found: readonly { part: string }[]) => found.map((row) => row.part);
    const rows = listedMoves(newMovesList(CHAIN), check(CHAIN_PARTS));
    expect(parts(applyWith(rows, [rows[1], rows[4]]))).toEqual(["P9", "P3", "S1", "S2"]);
    expect(parts(applyWith(rows, rows))).toEqual(CHAIN_PARTS);
    // Rows are read as the list has them now: one that is no longer open is left out.
    const applied = { ...newMovesList(CHAIN), decisions: withDecisions({}, ["P9"], "applied") };
    const later = listedMoves(applied, check(["P3", "P1", "S1", "S2"]));
    expect(parts(applyWith(later, [rows[0], rows[1]]))).toEqual(["P3"]);
    const all = { ...newMovesList(CHAIN), decisions: withDecisions(withDecisions({}, ["P9", "P3"], "applied"), ["S1"], "skipped") };
    const mixed = listedMoves(all, check(["P1", "S1", "S2"]));
    expect(parts(cancelWith(mixed, [mixed[0], mixed[3]]))).toEqual(["P9", "P3", "S1"]);
  });

  it("fr52_commands_carry_the_rows_as_from_and_to", () => {
    const rows = MOVES.moves.slice(0, 2);
    const wire = [
      { part: "P9", from: "A-01", to: "B-03" },
      { part: "P1", from: "A-02", to: "C-02" },
    ];
    expect(wireMoves(rows)).toEqual(wire);
    expect(applyMovesCommand(rows)).toEqual({ type: "move_to_categories", moves: wire });
    expect(cancelMovesCommand(rows)).toEqual({ type: "cancel_category_moves", moves: wire });
  });

  it("fr52_the_list_query_is_under_the_plan_root_but_is_not_the_check", () => {
    expect(planCategoryMovesKey(PLAN).slice(0, 2)).toEqual([...planRootKey(PLAN)]);
    expect(isCategoryCheckKey(planCategoryMovesKey(PLAN))).toBe(false);
  });
});

describe("fr52 category moves list", () => {
  it("fr52_rows_in_server_order_with_columns_and_the_to_aisle_with_its_categories", () => {
    const markup = listMarkup(newMovesList(MOVES), check(ALL));
    expect(markup).toContain(">Moves to category aisles</h2>");
    expect(text(markup)).toContain("3 moves · 0 applied · 0 skipped · 5 parts stay");
    const table = tableOf(markup, "Moves to category aisles");
    const head = table.slice(table.indexOf("<thead"), table.indexOf("</thead>"));
    for (const header of ["Part", "Description", "Category", "From", "To", "To aisle", "Change"]) {
      expect(head).toContain(`>${header}<`);
    }
    const rows = bodyRows(table);
    expect(rows.map((row) => /data-open-part="([^"]+)"/.exec(row)?.[1])).toEqual(["P9", "P1", "P3"]);
    expect(rows[0]).toContain('data-location-chip="A-01"');
    expect(rows[0]).toContain('data-location-chip="B-03"');
    expect(text(rows[0])).toContain("Aisle B (Oils)");
    expect(text(rows[1])).toContain("Aisle C (Belts, Oils)");
    expect(rows[0]).toContain(`href="/plans/${PLAN}/locations?aisle=B&amp;loc=B-03"`);
  });

  it("fr52_an_open_row_has_apply_and_skip_named_with_its_part", () => {
    const [row] = bodyRows(tableOf(listMarkup(newMovesList(MOVES), check(ALL)), "Moves to category aisles"));
    expect(row).toContain('data-move-status="open"');
    expect(row).toContain('aria-label="Apply P9"');
    expect(row).toContain('aria-label="Skip P9"');
    expect(row).not.toContain('aria-label="Cancel P9"');
  });

  it("fr52_an_applied_or_skipped_row_says_so_and_has_cancel", () => {
    const list = {
      ...newMovesList(MOVES),
      decisions: withDecisions(withDecisions({}, ["P9"], "applied"), ["P1"], "skipped"),
    };
    const markup = listMarkup(list, check(["P1", "P3"]));
    const rows = bodyRows(tableOf(markup, "Moves to category aisles"));
    expect(rows[0]).toContain('data-move-status="applied"');
    expect(text(rows[0])).toContain("Applied");
    expect(rows[0]).toContain('aria-label="Cancel P9"');
    expect(rows[0]).not.toContain('aria-label="Apply P9"');
    expect(rows[1]).toContain('data-move-status="skipped"');
    expect(text(rows[1])).toContain("Skipped");
    expect(rows[1]).toContain('aria-label="Cancel P1"');
    expect(rows[2]).toContain('aria-label="Apply P3"');
    expect(text(markup)).toContain("3 moves · 1 applied · 1 skipped · 5 parts stay");
    expect(text(markup)).toContain("Apply all (1)");
    expect(text(markup)).toContain("Skip all (1)");
    expect(text(markup)).toContain("Cancel all (2)");
  });

  it("fr52_a_row_that_waits_says_so_under_its_to_location", () => {
    const rows = bodyRows(tableOf(listMarkup(newMovesList(CHAIN), check(CHAIN_PARTS)), "Moves to category aisles"));
    expect(rows[0]).not.toContain("data-move-after");
    expect(rows[1]).toContain('data-move-after="P3"');
    expect(text(rows[1])).toContain("after P9");
    expect(text(rows[3])).toContain("after S2");
    expect(text(rows[4])).toContain("after S1");
    // Once P9 is applied, P3's to-location is free and the line is gone.
    const applied = { ...newMovesList(CHAIN), decisions: withDecisions({}, ["P9"], "applied") };
    const later = bodyRows(tableOf(listMarkup(applied, check(["P3", "P1", "S1", "S2"])), "Moves to category aisles"));
    expect(later[1]).not.toContain("data-move-after");
    expect(text(later[2])).toContain("after P3");
  });

  it("fr52_nfr10_apply_is_off_on_a_row_that_waits_for_a_skipped_row_and_says_why", () => {
    const skipped = { ...newMovesList(CHAIN), decisions: withDecisions({}, ["P9"], "skipped") };
    const markup = listMarkup(skipped, check(CHAIN_PARTS));
    const rows = bodyRows(tableOf(markup, "Moves to category aisles"));
    expect(rows[1]).toMatch(/aria-disabled="true"[^>]*aria-label="Apply P3"|aria-label="Apply P3"[^>]*aria-disabled="true"/);
    expect(text(rows[1])).toContain("P9 has to move first, and it is skipped.");
    expect(rows[1]).not.toMatch(/aria-disabled="true"[^>]*aria-label="Skip P3"|aria-label="Skip P3"[^>]*aria-disabled="true"/);
    // Apply all takes the rows that can be applied: the two parts that change places.
    expect(text(markup)).toContain("Apply all (2)");
    expect(text(markup)).toContain("Skip all (4)");
  });

  it("fr52_a_changed_row_has_no_buttons", () => {
    const rows = bodyRows(tableOf(listMarkup(newMovesList(MOVES), check(["P1", "P3"])), "Moves to category aisles"));
    expect(rows[0]).toContain('data-move-status="changed"');
    expect(text(rows[0])).toContain("Changed since the list was made");
    expect(rows[0]).not.toMatch(/aria-label="(Apply|Skip|Cancel) P9"/);
  });

  it("fr52_each_button_tells_its_handler_which_row", () => {
    const handlers = { onApply: vi.fn(), onSkip: vi.fn(), onCancel: vi.fn() };
    const column = categoryMoveColumns(PLAN, handlers).find((candidate) => candidate.key === "decision")!;
    const list = { ...newMovesList(MOVES), decisions: withDecisions({}, ["P1"], "skipped") };
    const [open, skipped] = listedMoves(list, check(ALL));
    const cell = (row: (typeof open)) => elements(column.cell(row, { isActive: true }))[0];
    const props = (row: typeof open) => cell(row).props as { onApply: (r: unknown) => void; onSkip: (r: unknown) => void; onCancel: (r: unknown) => void };
    props(open).onApply(open);
    props(open).onSkip(open);
    props(skipped).onCancel(skipped);
    expect(handlers.onApply).toHaveBeenCalledWith(open);
    expect(handlers.onSkip).toHaveBeenCalledWith(open);
    expect(handlers.onCancel).toHaveBeenCalledWith(skipped);
  });

  it("fr52_nfr10_bulk_buttons_say_why_they_are_disabled", () => {
    const fresh = listMarkup(newMovesList(MOVES), check(ALL));
    expect(text(fresh)).toContain("Apply all (3)");
    expect(text(fresh)).toContain("Cancel all (0)");
    expect(text(fresh)).toContain("Nothing is applied or skipped.");
    expect(text(fresh)).not.toContain("No moves left to apply.");
    const done = { ...newMovesList(MOVES), decisions: withDecisions({}, ALL, "applied") };
    const all = listMarkup(done, check([]));
    expect(text(all)).toContain("Apply all (0)");
    expect(text(all)).toContain("No moves left to apply.");
    expect(text(all)).toContain("No moves left to skip.");
    expect(text(all)).toContain("Cancel all (3)");
    // While a change is saved, the buttons that send a command wait and say why.
    const saving = listMarkup(newMovesList(MOVES), check(ALL), "Saving the last change…");
    expect(saving).toMatch(/aria-disabled="true"[^>]*aria-label="Apply P9"|aria-label="Apply P9"[^>]*aria-disabled="true"/);
    expect(saving).not.toMatch(/aria-disabled="true"[^>]*aria-label="Skip P9"|aria-label="Skip P9"[^>]*aria-disabled="true"/);
  });

  it("fr52_fr21_fr32_parts_that_stay_are_listed_with_why", () => {
    const markup = listMarkup(newMovesList(MOVES), check(ALL));
    expect(text(markup)).toContain("Parts that stay (5)");
    const rows = bodyRows(tableOf(markup, "Parts that stay"));
    expect(rows.map((row) => /data-open-part="([^"]+)"/.exec(row)?.[1])).toEqual(["P4", "P5", "P6", "P7", "P8"]);
    expect(text(rows[0])).toContain("No room outside the best locations in aisles B and C");
    expect(text(rows[1])).toContain("In a best location");
    expect(text(rows[2])).toContain("Kept in place");
    expect(text(rows[3])).toContain("No aisle has the category Oils");
    expect(text(rows[4])).toContain("Shares its location with another part");
    expect(rows[0]).toContain('data-location-chip="A-03"');
  });

  it("fr52_a_list_without_moves_says_so_and_still_lists_the_parts_that_stay", () => {
    const markup = listMarkup(newMovesList({ ...MOVES, moves: [] }), check([]));
    expect(markup).not.toContain('<table aria-label="Moves to category aisles"');
    expect(text(markup)).toContain("No part can be moved to an aisle that has its category.");
    expect(markup).toContain('<table aria-label="Parts that stay"');
  });
});

describe("fr52 move parts to categories on the category check", () => {
  function page(view: CategoryCheck, moves?: CategoryMovesControl): string {
    return renderToStaticMarkup(<CategoryCheckView planId={PLAN} view={view} onOpenPart={() => {}} moves={moves} />);
  }

  it("fr52_the_check_has_the_button_and_keeps_its_table_until_a_list_is_made", () => {
    const markup = page(check(ALL), control());
    expect(text(markup)).toContain("Move parts to categories");
    expect(markup).toContain('<table aria-label="Category check"');
    expect(markup).not.toContain("Moves to category aisles");
  });

  it("fr52_a_made_list_takes_the_place_of_the_check_table", () => {
    const markup = page(check(ALL), control({ list: newMovesList(MOVES), announcement: "Moves to category aisles: 3 moves, 5 parts stay" }));
    expect(markup).toContain('<table aria-label="Moves to category aisles"');
    expect(markup).not.toContain('<table aria-label="Category check"');
    // The check's own count line stays above the list, and the list is announced politely.
    expect(text(markup)).toContain("3 parts outside their aisle's categories");
    expect(markup).toMatch(/role="status"[^>]*>Moves to category aisles: 3 moves, 5 parts stay</);
    expect(text(markup)).toContain("Close the list");
  });

  it("fr52_nfr10_the_button_says_why_it_waits", () => {
    expect(makeListReason(check(ALL), control())).toBeUndefined();
    expect(makeListReason(check([]), control())).toBe("No part is outside its aisle's categories.");
    expect(makeListReason(check(ALL), control({ making: true }))).toBe("Making the list…");
    expect(makeListReason(check(ALL), control({ savingReason: "Saving the last change…" }))).toBe(
      "Saving the last change…",
    );
    expect(text(page(check(ALL), control({ making: true })))).toContain("Making the list…");
  });
});
