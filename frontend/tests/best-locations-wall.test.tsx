import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AisleTabs,
  AisleWall,
  cellRect,
  codesInBox,
  edgeScroll,
  passedThreshold,
  RANGE_SCROLL_EDGE,
  RANGE_SCROLL_STEP,
  RANGE_THRESHOLD,
  rangeBox,
  runTops,
  WallGrid,
  WallTooltip,
  wallCells,
} from "@/components/common/wall";
import { aisleCategoryNames } from "@/lib/api/aisle-categories";
import type { AisleLayout, LayoutCell, LayoutView } from "@/lib/api/imports";
import type { AisleCounts, BestMark, LocationsView, PlanSummary, WallLocation, WallView } from "@/lib/api/plans";
import { SAVING_REASON } from "@/lib/commands";
import { levelMarkName, levelMarksLabel, MARK_RANGE_HINT, markPreviewText, OPENING_AISLE_REASON } from "@/lib/copy";
import { bestLocationsModeKey } from "@/lib/view-state/storage";
import { BestLocationsView } from "@/modules/best-locations/best-locations-page";
import {
  cellPreview,
  levelButtonName,
  levelMarkStop,
  levelRowBoxes,
  markingAisle,
  MarkingWall,
  nextLevelMark,
  wallMarking,
} from "@/modules/best-locations/marking-wall";
import {
  markCommand,
  markFor,
  markPreview,
  rangeCommand,
  rangePreviewText,
  rangeTargets,
} from "@/modules/best-locations/marks";

// Story 10.7 (FR-21, FR-29, FR-42, UX-DR14/47): marking best locations on the wall. Static markup
// and pure helpers (Vitest has no DOM); hover, click, `Enter`, the drag over several cells, the
// toast and the redraw from the refetched view run in a browser in e2e/best-locations-wall.spec.ts.

const PLAN = "3f2b8c1e-9a4d-4e2f-8b7a-1c2d3e4f5a6b";

function text(markup: string): string {
  return markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

function ref(code: string, aisle: string, level: string, isBest = false) {
  return { code, aisle, level, section: null, position: null, is_best: isBest };
}

function cell(row: number, column: number, code: string, aisle: string, level: string): LayoutCell {
  return { run: 0, row, column, gap: false, location: ref(code, aisle, level) };
}

function aisleLayout(aisle: string): AisleLayout {
  return {
    aisle,
    source: "code",
    walk_path_first: "0",
    walk_path_last: "100",
    runs: [{ levels: ["2", "1"], columns: 2, sections: [{ section: "01", first_column: 0, columns: 2 }] }],
    cells: [
      cell(0, 0, `${aisle}-01-02-01`, aisle, "2"),
      cell(0, 1, `${aisle}-01-02-02`, aisle, "2"),
      cell(1, 0, `${aisle}-01-01-01`, aisle, "1"),
      cell(1, 1, `${aisle}-01-01-02`, aisle, "1"),
    ],
  };
}

const LAYOUT: LayoutView = { aisles: [aisleLayout("A"), aisleLayout("B")] } as LayoutView;

/** Aisle A in two runs: sections 01–02 on top, section 03 below, both with levels 2 and 1. */
function twoRunLayout(): AisleLayout {
  const runCell = (run: number, row: number, column: number, code: string, level: string): LayoutCell => ({
    ...cell(row, column, code, "A", level),
    run,
  });
  return {
    aisle: "A",
    source: "code",
    walk_path_first: "0",
    walk_path_last: "100",
    runs: [
      {
        levels: ["2", "1"],
        columns: 2,
        sections: [
          { section: "01", first_column: 0, columns: 1 },
          { section: "02", first_column: 1, columns: 1 },
        ],
      },
      { levels: ["2", "1"], columns: 1, sections: [{ section: "03", first_column: 0, columns: 1 }] },
    ],
    cells: [
      runCell(0, 0, 0, "A-01-02-01", "2"),
      runCell(0, 0, 1, "A-02-02-01", "2"),
      runCell(0, 1, 0, "A-01-01-01", "1"),
      runCell(0, 1, 1, "A-02-01-01", "1"),
      runCell(1, 0, 0, "A-03-02-01", "2"),
      runCell(1, 1, 0, "A-03-01-01", "1"),
    ],
  };
}

function located(code: string, aisle: string, level: string, marks: BestMark[] = []): WallLocation {
  return {
    location: ref(code, aisle, level, marks.length > 0),
    walk_path: "10",
    occupied: false,
    parts: [],
    top_part: null,
    covering_marks: marks,
  };
}

function counts(aisle: string, marked = false): AisleCounts {
  return {
    aisle,
    locations: 4,
    occupied: 0,
    empty: 4,
    occupied_percent: "0.0",
    best: marked ? 4 : 0,
    empty_best: marked ? 4 : 0,
    moves: 0,
    aisle_marked: marked,
  };
}

const AISLE_A: BestMark = { kind: "aisle", aisle: "A" };
const LEVEL_1_ALL: BestMark = { kind: "level", level: "1", aisle: null };
const LEVEL_1_A: BestMark = { kind: "level", level: "1", aisle: "A" };
const LOC: BestMark = { kind: "location", location: "A-01-01-02" };

const CELL = located("A-01-01-02", "A", "1");

function wall(marks: BestMark[] = [], aisle = "A"): WallView {
  const aisleMarked = marks.some((mark) => mark.kind === "aisle" && mark.aisle === "A");
  return {
    version: 4,
    aisle,
    round: 0,
    locations: aisleLayout(aisle).cells.map((entry) =>
      located(entry.location!.code, aisle, entry.location!.level, aisleMarked && aisle === "A" ? [AISLE_A] : []),
    ),
    rail_levels: aisleMarked && aisle === "A" ? ["2", "1"] : [],
    moves: [],
    marks,
    aisles: [counts("A", aisleMarked), counts("B")],
    warehouse: {
      locations: 8,
      occupied: 0,
      empty: 8,
      occupied_percent: "0.0",
      best: 174,
      empty_best: 7,
    },
  };
}

function storage(values: Record<string, string>): Storage {
  return {
    getItem: (key: string) => values[key] ?? null,
    setItem: (key: string, value: string) => {
      values[key] = value;
    },
  } as unknown as Storage;
}

const CATEGORY_NAMES = aisleCategoryNames({
  aisles: [
    { aisle: "A", categories: [{ category: "Filters", has_rule: true }, { category: "Fluids", has_rule: true }] },
    { aisle: "B", categories: [] },
  ],
  rule_categories: ["Filters", "Fluids"],
});

function renderWall(
  props: { marks?: BestMark[]; mode?: string; disabledReason?: string; layout?: LayoutView } = {},
) {
  vi.stubGlobal("localStorage", storage(props.mode ? { [bestLocationsModeKey(PLAN)]: props.mode } : {}));
  return renderToStaticMarkup(
    <MarkingWall
      planId={PLAN}
      view={wall(props.marks)}
      layout={props.layout ?? LAYOUT}
      selected="A"
      onSelect={() => {}}
      onOpenList={() => {}}
      disabledReason={props.disabledReason}
      onSend={async () => ({ outcome: "confirmed", events: [], notified: false })}
    />,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fr21 mark per mode", () => {
  it("fr21_mark_for_each_mode_and_scope", () => {
    const location = CELL.location;
    expect(markFor("aisle", "aisle", location)).toEqual(AISLE_A);
    expect(markFor("level", "aisle", location)).toEqual(LEVEL_1_A);
    expect(markFor("level", "all", location)).toEqual(LEVEL_1_ALL);
    expect(markFor("single", "all", location)).toEqual(LOC);
  });

  it("uxdr47_preview_texts", () => {
    expect(markPreview(AISLE_A, []).text).toBe("Mark aisle A");
    expect(markPreview(LEVEL_1_A, []).text).toBe("Mark level 1 in aisle A");
    expect(markPreview(LEVEL_1_ALL, []).text).toBe("Mark level 1 in all aisles");
    expect(markPreview(LOC, []).text).toBe("Mark A-01-01-02");
    expect(markPreviewText(AISLE_A, true)).toBe("Unmark aisle A");
    expect(markPreview(LEVEL_1_ALL, [LEVEL_1_ALL]).text).toBe("Unmark level 1 in all aisles");
  });

  it("fr21_exact_mark_removes_else_sets", () => {
    expect(markCommand(cellPreview("aisle", "aisle", CELL, []))).toEqual({ type: "set_best_mark", mark: AISLE_A });
    expect(markCommand(cellPreview("aisle", "aisle", CELL, [AISLE_A]))).toEqual({
      type: "remove_best_mark",
      mark: AISLE_A,
    });
    // A level mark in all aisles is not the same mark as the level in aisle A.
    expect(markCommand(cellPreview("level", "aisle", CELL, [LEVEL_1_ALL]))).toEqual({
      type: "set_best_mark",
      mark: LEVEL_1_A,
    });
  });

  it("fr21_covered_but_not_exact_sets_the_location_mark", () => {
    const covered = located("A-01-01-02", "A", "1", [AISLE_A]);
    const preview = cellPreview("single", "aisle", covered, [AISLE_A]);
    expect(preview.text).toBe("Mark A-01-01-02");
    expect(markCommand(preview)).toEqual({ type: "set_best_mark", mark: LOC });
  });
});

describe("fr21 marking on the wall", () => {
  it("fr21_click_or_enter_sends_the_mode_body", () => {
    const send = vi.fn();
    wallMarking({ mode: "aisle", scope: "aisle", marks: [], send }).onMark(CELL);
    wallMarking({ mode: "level", scope: "all", marks: [], send }).onMark(CELL);
    wallMarking({ mode: "single", scope: "aisle", marks: [LOC], send }).onMark(CELL);
    expect(send.mock.calls).toEqual([
      [{ type: "set_best_mark", mark: AISLE_A }],
      [{ type: "set_best_mark", mark: LEVEL_1_ALL }],
      [{ type: "remove_best_mark", mark: LOC }],
    ]);
  });

  it("fr10_no_send_while_saving", () => {
    const send = vi.fn();
    const marking = wallMarking({ mode: "aisle", scope: "aisle", marks: [], disabledReason: SAVING_REASON, send });
    marking.onMark(CELL);
    expect(send).not.toHaveBeenCalled();
    expect(marking.disabledReason).toBe(SAVING_REASON);
  });

  it("uxdr14_marking_grid_has_no_dialog_and_describes_the_preview_first", () => {
    const layout = aisleLayout("A");
    const view = wall();
    const marking = wallMarking({ mode: "aisle", scope: "aisle", marks: [], send: () => {} });
    const markup = renderToStaticMarkup(
      <WallGrid layout={layout} cells={wallCells(layout, view)} locations={view.locations} scale={1} marking={marking} />,
    );
    expect(markup).not.toContain("aria-haspopup");
    expect(markup).not.toContain("aria-expanded");
    expect(markup).toMatch(/<div id="[^"]+" hidden=""><p data-mark-preview-line="">Mark aisle A\.<\/p>/);
    // Without marking the cell still pins a dialog (the Locations wall is unchanged).
    const plain = renderToStaticMarkup(
      <WallGrid layout={layout} cells={wallCells(layout, view)} locations={view.locations} scale={1} />,
    );
    expect(plain).toContain('aria-haspopup="dialog"');
    expect(plain).not.toContain("data-mark-preview-line");
  });

  it("uxdr47_tooltip_shows_the_preview_as_its_first_line", () => {
    const markup = renderToStaticMarkup(
      <WallTooltip location={CELL} pinned={false} labelId="t" preview="Mark level 1 in aisle A" />,
    );
    expect(markup).toMatch(/^<div[^>]*><p[^>]*data-tip-mark-preview="">Mark level 1 in aisle A<\/p>/);
    expect(renderToStaticMarkup(<WallTooltip location={CELL} pinned={false} labelId="t" />)).not.toContain(
      "data-tip-mark-preview",
    );
  });

  it("fr42_marking_wall_draws_no_moves", () => {
    const view = {
      ...wall(),
      moves: [
        {
          kind: "manual" as const,
          recommendation_id: null,
          number: null,
          move_number: 1,
          rule: "manual" as const,
          part: "P1",
          description: "Part",
          movement_class: "fast" as const,
          picks: 3,
          from_location: ref("A-01-01-01", "A", "1"),
          to_location: ref("A-01-02-02", "A", "2"),
          status: "manual" as const,
        },
      ],
    };
    const shown = renderToStaticMarkup(<AisleWall layout={aisleLayout("A")} wall={view} />);
    const hidden = renderToStaticMarkup(<AisleWall layout={aisleLayout("A")} wall={view} showMoves={false} />);
    expect(shown).toContain("data-wall-moves");
    expect(hidden).not.toContain("data-wall-moves");
  });
});

describe("fr21 a drag over several locations", () => {
  const layout = aisleLayout("A");
  const tops = runTops(layout);
  const cells = wallCells(layout, wall());
  const rect = (code: string) => cellRect(layout, tops, cells.find((entry) => entry.code === code)!)!;
  const middle = (code: string, scale = 1) => {
    const box = rect(code);
    return { x: (box.x + box.width / 2) * scale, y: (box.y + box.height / 2) * scale };
  };
  const [TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT, BOTTOM_RIGHT] = ["A-01-02-01", "A-01-02-02", "A-01-01-01", "A-01-01-02"];
  const all = wall().locations;
  const at = (code: string, marks: BestMark[] = []) => located(code, "A", code.split("-")[2] === "02" ? "2" : "1", marks);

  it("fr21_a_press_becomes_a_drag_after_the_threshold", () => {
    expect(RANGE_THRESHOLD).toBe(4);
    expect(passedThreshold({ x: 10, y: 10 }, { x: 12, y: 12 })).toBe(false);
    expect(passedThreshold({ x: 10, y: 10 }, { x: 14, y: 10 })).toBe(true);
    expect(passedThreshold({ x: 10, y: 10 }, { x: 7, y: 7 })).toBe(true);
  });

  it("fr21_the_box_spans_the_press_and_the_pointer_in_any_direction", () => {
    const box = { left: 10, top: 20, width: 30, height: 5 };
    expect(rangeBox({ x: 10, y: 20 }, { x: 40, y: 25 })).toEqual(box);
    expect(rangeBox({ x: 40, y: 25 }, { x: 10, y: 20 })).toEqual(box);
    expect(rangeBox({ x: 10, y: 25 }, { x: 40, y: 20 })).toEqual(box);
    expect(rangeBox({ x: 40, y: 20 }, { x: 10, y: 25 })).toEqual(box);
  });

  it("fr21_the_box_covers_every_located_cell_it_touches_in_layout_order", () => {
    const covered = (from: string, to: string, scale = 1) =>
      codesInBox(layout, tops, cells, scale, rangeBox(middle(from, scale), middle(to, scale)));
    expect(covered(TOP_LEFT, TOP_LEFT)).toEqual([TOP_LEFT]);
    expect(covered(TOP_LEFT, TOP_RIGHT)).toEqual([TOP_LEFT, TOP_RIGHT]);
    expect(covered(BOTTOM_LEFT, TOP_LEFT)).toEqual([TOP_LEFT, BOTTOM_LEFT]);
    // A diagonal covers the block, whichever corner it starts in, at any drawn scale.
    expect(covered(TOP_LEFT, BOTTOM_RIGHT)).toEqual([TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT, BOTTOM_RIGHT]);
    expect(covered(BOTTOM_RIGHT, TOP_LEFT)).toEqual([TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT, BOTTOM_RIGHT]);
    expect(covered(TOP_RIGHT, BOTTOM_LEFT, 35 / 27)).toEqual([TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT, BOTTOM_RIGHT]);
    // A box between the bins touches none; a gap (no location) is never covered.
    const first = rect(TOP_LEFT);
    expect(codesInBox(layout, tops, cells, 1, { left: first.x + first.width + 0.5, top: first.y, width: 1, height: 4 })).toEqual([]);
    const withGap = cells.map((entry) => (entry.code === TOP_RIGHT ? { ...entry, code: null } : entry));
    expect(codesInBox(layout, tops, withGap, 1, rangeBox(middle(TOP_LEFT), middle(BOTTOM_RIGHT)))).toEqual([
      TOP_LEFT,
      BOTTOM_LEFT,
      BOTTOM_RIGHT,
    ]);
  });

  it("fr21_the_wall_scrolls_only_at_an_edge_of_its_box_and_faster_past_it", () => {
    expect(edgeScroll(300, 100, 500)).toBe(0);
    expect(edgeScroll(100 + RANGE_SCROLL_EDGE, 100, 500)).toBe(0);
    expect(edgeScroll(500 - RANGE_SCROLL_EDGE, 100, 500)).toBe(0);
    expect(edgeScroll(100 + RANGE_SCROLL_EDGE - 2, 100, 500)).toBe(-1);
    expect(edgeScroll(500 - RANGE_SCROLL_EDGE + 6, 100, 500)).toBe(3);
    expect(edgeScroll(0, 100, 500)).toBe(-RANGE_SCROLL_STEP);
    expect(edgeScroll(900, 100, 500)).toBe(RANGE_SCROLL_STEP);
  });

  it("fr21_a_drag_from_an_unmarked_location_marks_the_ones_without_their_own_mark", () => {
    const range = rangeTargets(at(TOP_LEFT), all, [LOC, AISLE_A]);
    expect(range.remove).toBe(false);
    // BOTTOM_RIGHT has its own mark (LOC); the aisle mark over the others does not count.
    expect(range.locations.map((entry) => entry.location.code)).toEqual([TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT]);
    expect(rangePreviewText(range)).toBe("Mark 3 locations");
    expect(rangeCommand(range)).toEqual({
      type: "set_best_marks",
      marks: [TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT].map((location) => ({ kind: "location", location })),
    });
  });

  it("fr21_a_drag_from_a_marked_location_unmarks_the_ones_with_their_own_mark", () => {
    const marks: BestMark[] = [LOC, { kind: "location", location: TOP_LEFT }, LEVEL_1_ALL];
    const range = rangeTargets(at(BOTTOM_RIGHT, [LOC]), all, marks);
    expect(range.remove).toBe(true);
    expect(range.locations.map((entry) => entry.location.code)).toEqual([TOP_LEFT, BOTTOM_RIGHT]);
    expect(rangePreviewText(range)).toBe("Unmark 2 locations");
    expect(rangeCommand(range)).toEqual({
      type: "remove_best_marks",
      marks: [TOP_LEFT, BOTTOM_RIGHT].map((location) => ({ kind: "location", location })),
    });
  });

  it("fr21_a_drag_over_one_location_is_a_click", () => {
    const mark = rangeTargets(at(BOTTOM_RIGHT), [at(BOTTOM_RIGHT)], []);
    expect(rangePreviewText(mark)).toBe("Mark A-01-01-02");
    expect(rangeCommand(mark)).toEqual({ type: "set_best_mark", mark: LOC });
    const unmark = rangeTargets(at(BOTTOM_RIGHT, [LOC]), [at(BOTTOM_RIGHT, [LOC])], [LOC]);
    expect(rangePreviewText(unmark)).toBe("Unmark A-01-01-02");
    expect(rangeCommand(unmark)).toEqual({ type: "remove_best_mark", mark: LOC });
    expect(rangeCommand({ remove: false, locations: [] })).toBeNull();
  });

  it("fr21_only_single_location_mode_drags_and_a_release_sends_one_command", () => {
    const send = vi.fn();
    const onRangePreview = vi.fn();
    expect(wallMarking({ mode: "aisle", scope: "aisle", marks: [], send }).range).toBeUndefined();
    expect(wallMarking({ mode: "level", scope: "all", marks: [], send }).range).toBeUndefined();
    const range = wallMarking({ mode: "single", scope: "aisle", marks: [LOC], send, onRangePreview }).range!;
    const targets = range.targets(at(TOP_LEFT), all);
    expect(targets.locations.map((entry) => entry.location.code)).toEqual([TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT]);
    range.onPreview?.(targets);
    expect(onRangePreview).toHaveBeenCalledWith(targets);
    range.onMark(targets);
    expect(send.mock.calls).toEqual([
      [
        {
          type: "set_best_marks",
          marks: [TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT].map((location) => ({ kind: "location", location })),
        },
      ],
    ]);
  });

  it("fr10_a_released_drag_sends_nothing_while_saving", () => {
    const send = vi.fn();
    const range = wallMarking({ mode: "single", scope: "aisle", marks: [], disabledReason: SAVING_REASON, send }).range!;
    range.onMark(range.targets(at(TOP_LEFT), all));
    expect(send).not.toHaveBeenCalled();
  });

  it("fr21_the_drag_hint_shows_only_in_single_location_mode", () => {
    expect(text(renderWall({ mode: "single" }))).toContain(MARK_RANGE_HINT);
    expect(text(renderWall({ mode: "level" }))).not.toContain(MARK_RANGE_HINT);
    expect(text(renderWall())).not.toContain(MARK_RANGE_HINT);
  });
});

describe("fr21 marking wall step", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", storage({}));
  });

  it("fr21_wall_has_tabs_modes_marks_counts_and_open_as_list", () => {
    const markup = renderWall({ marks: [AISLE_A, LEVEL_1_ALL] });
    expect(markup).toContain('role="tablist"');
    expect(markup).toMatch(/role="radio" aria-checked="true"[^>]*>Whole aisle</);
    expect(text(markup)).toContain("Level");
    expect(text(markup)).toContain("Single location");
    expect(markup).not.toContain('aria-label="Level scope"');
    expect(markup).toContain("Open as list");
    expect(markup).toMatch(/data-testid="best-counts"[^>]*>174 best · 7 empty</);
    // The single marks are not listed; the panel has the counts and Reset.
    expect(markup).not.toContain("Remove mark");
    expect(markup).not.toContain('aria-label="Best-location marks"');
    expect(text(markup)).not.toContain("Level 1 in all aisles");
    expect(markup).toMatch(/<button(?![^>]*aria-disabled)[^>]*>Reset<\/button>/);
    expect(markup).toMatch(/data-aisle-tab="A"[\s\S]*?data-best-tag=""/);
    expect(markup).toMatch(/<p[^>]*data-mark-preview=""><\/p>/);
    expect(markup).toContain('data-grid-cell="A-01-01-01"');
    expect(markup).not.toContain("data-level-mark");
  });

  it("uxdr47_level_buttons_only_in_level_mode_with_their_names", () => {
    const markup = renderWall({ mode: "level" });
    expect(markup).toContain('aria-label="Level scope"');
    expect(markup).toMatch(/<button[^>]*aria-label="Mark level 2 in aisle A, section 01"[^>]*data-level-mark="2"/);
    expect(markup).toMatch(/<button[^>]*aria-label="Mark level 1 in aisle A, section 01"[^>]*data-level-mark="1"/);
    expect(markup).toContain('data-surface="graphite" data-level-marks=""');
    // The buttons are drawn before (under) the grid.
    expect(markup.indexOf("data-level-mark=")).toBeLessThan(markup.indexOf('role="grid"'));
    expect(renderWall({ mode: "level", marks: [LEVEL_1_A] })).toContain(
      'aria-label="Unmark level 1 in aisle A, section 01"',
    );
    expect(renderWall({ mode: "single" })).not.toContain("data-level-mark");
  });

  it("uxdr47_retro87_level_buttons_are_one_vertical_toolbar_with_one_tab_stop", () => {
    const markup = renderWall({ mode: "level", layout: { aisles: [twoRunLayout()] } as LayoutView });
    expect(markup).toMatch(
      /<div role="toolbar" aria-orientation="vertical" aria-label="Level marks in aisle A"[^>]*data-level-marks="">/,
    );
    const buttons = [...markup.matchAll(/<button[^>]*data-level-mark="[^"]*"[^>]*>/g)].map((match) => match[0]);
    expect(buttons).toHaveLength(4);
    // One tab stop, on the first button, until a button has been focused.
    expect(buttons.map((button) => /tabindex="0"/.test(button))).toEqual([true, false, false, false]);
    expect(buttons.slice(1).every((button) => button.includes('tabindex="-1"'))).toBe(true);
    expect(levelMarksLabel("B")).toBe("Level marks in aisle B");
  });

  it("uxdr47_retro87_two_runs_give_every_level_button_a_distinct_name_with_its_sections", () => {
    const markup = renderWall({ mode: "level", layout: { aisles: [twoRunLayout()] } as LayoutView });
    const names = [...markup.matchAll(/<button[^>]*aria-label="([^"]*)"[^>]*data-level-mark=/g)].map((match) => match[1]);
    expect(names).toEqual([
      "Mark level 2 in aisle A, sections 01–02",
      "Mark level 1 in aisle A, sections 01–02",
      "Mark level 2 in aisle A, section 03",
      "Mark level 1 in aisle A, section 03",
    ]);
    expect(new Set(names).size).toBe(names.length);
    expect(levelMarkName("Unmark level 1 in all aisles", "11", "19")).toBe(
      "Unmark level 1 in all aisles, sections 11–19",
    );
    expect(levelMarkName("Mark level 4 in aisle A", "07", "07")).toBe("Mark level 4 in aisle A, section 07");
    // A walk-path wall's one run has no sections: the name is the preview alone.
    expect(levelButtonName("Mark level 1 in aisle A", {})).toBe("Mark level 1 in aisle A");
    expect(levelRowBoxes(twoRunLayout(), 1).map((box) => [box.firstSection, box.lastSection])).toEqual([
      ["01", "02"],
      ["01", "02"],
      ["03", "03"],
      ["03", "03"],
    ]);
  });

  it("uxdr47_retro87_walk_path_level_buttons_keep_the_plain_preview", () => {
    const walkPath: AisleLayout = {
      ...aisleLayout("A"),
      source: "walk_path",
      runs: [{ levels: ["2", "1"], columns: 2, sections: [] }],
    };
    const markup = renderWall({ mode: "level", layout: { aisles: [walkPath] } as LayoutView });
    expect(markup).toMatch(/<button[^>]*aria-label="Mark level 1 in aisle A"[^>]*data-level-mark="1"/);
    expect(markup).toMatch(/<button[^>]*aria-label="Mark level 2 in aisle A"[^>]*data-level-mark="2"/);
    expect(markup).not.toContain("in aisle A, section");
  });

  it("nfr10_retro87_arrows_move_across_runs_in_drawing_order_and_stop_at_the_ends", () => {
    // Four buttons: run 1's levels 2 and 1, then run 2's levels 2 and 1.
    expect(nextLevelMark("ArrowDown", 1, 4)).toBe(2);
    expect(nextLevelMark("ArrowUp", 2, 4)).toBe(1);
    expect(nextLevelMark("ArrowDown", 3, 4)).toBe(3);
    expect(nextLevelMark("ArrowUp", 0, 4)).toBe(0);
    // Left/Right, Tab and the activation keys are not the toolbar's.
    for (const key of ["ArrowLeft", "ArrowRight", "Tab", "Enter", " "]) expect(nextLevelMark(key, 1, 4)).toBeNull();
    expect(nextLevelMark("ArrowDown", 0, 0)).toBeNull();
  });

  it("nfr10_retro87_home_and_end_go_to_the_first_and_last_button", () => {
    for (const index of [0, 1, 2, 3]) {
      expect(nextLevelMark("Home", index, 4)).toBe(0);
      expect(nextLevelMark("End", index, 4)).toBe(3);
    }
  });

  it("nfr10_retro87_the_tab_stop_is_the_button_focused_last_while_it_is_drawn", () => {
    const keys = levelRowBoxes(twoRunLayout(), 1).map((box) => box.key);
    expect(levelMarkStop(keys, null)).toBe(0);
    // Arrowed to the 3rd button, Tab away and Shift+Tab back: the 3rd button is the stop.
    expect(levelMarkStop(keys, keys[2])).toBe(2);
    // A button that is no longer drawn (another layout) gives the stop back to the first.
    expect(levelMarkStop(keys, "9-9")).toBe(0);
  });

  it("uxdr47_level_row_hit_area_covers_label_and_row", () => {
    const boxes = levelRowBoxes(aisleLayout("A"), 1.25);
    expect(boxes.map((box) => box.level)).toEqual(["2", "1"]);
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(38);
      expect(box.left).toBeCloseTo(10 * 1.25);
    }
    expect(boxes[1].top - boxes[0].top).toBeCloseTo(38 * 1.25);
  });

  it("fr10_saving_disables_remove_and_level_buttons", () => {
    const markup = renderWall({ mode: "level", marks: [AISLE_A], disabledReason: SAVING_REASON });
    expect(markup).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Reset<\/button>/);
    expect(markup).toMatch(/<button[^>]*aria-disabled="true"[^>]*data-level-mark="1"/);
  });

  it("uxdr47_retro87_saving_keeps_the_level_buttons_in_the_toolbar_with_their_tab_stop", () => {
    const markup = renderWall({
      mode: "level",
      disabledReason: SAVING_REASON,
      layout: { aisles: [twoRunLayout()] } as LayoutView,
    });
    const toolbar = markup.slice(markup.indexOf('role="toolbar"'), markup.indexOf('role="grid"'));
    const buttons = [...toolbar.matchAll(/<button[^>]*>/g)].map((match) => match[0]);
    expect(buttons).toHaveLength(4);
    // Still reachable and roving (one stop); a press sends nothing (aria-disabled, not disabled).
    expect(buttons.every((button) => button.includes('aria-disabled="true"'))).toBe(true);
    expect(buttons.some((button) => / disabled=""/.test(button))).toBe(false);
    expect(buttons.filter((button) => button.includes('tabindex="0"'))).toHaveLength(1);
  });

  it("fr21_no_marking_while_the_chosen_aisle_loads", () => {
    vi.stubGlobal("localStorage", storage({ [bestLocationsModeKey(PLAN)]: "level" }));
    const markup = renderToStaticMarkup(
      <MarkingWall
        planId={PLAN}
        view={wall()}
        layout={LAYOUT}
        selected="B"
        onSelect={() => {}}
        onOpenList={() => {}}
        onSend={async () => ({ outcome: "confirmed", events: [], notified: false })}
      />,
    );
    expect(markup).toMatch(/<button[^>]*aria-disabled="true"[^>]*data-level-mark="1"/);
    expect(markup).toMatch(/<button[^>]*aria-disabled="true"[^>]*data-level-mark="2"/);
    // Reset is held back too: its aisle item would name the aisle that is still drawn.
    expect(markup).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Reset<\/button>/);
    expect(markup).toContain(OPENING_AISLE_REASON);
    expect(renderWall({ mode: "level" })).not.toMatch(/aria-disabled="true"[^>]*data-level-mark/);
  });

  it("fr45_fr21_the_marking_wall_names_the_open_aisle_with_its_categories", () => {
    vi.stubGlobal("localStorage", storage({}));
    const markup = renderToStaticMarkup(
      <MarkingWall
        planId={PLAN}
        view={wall()}
        layout={LAYOUT}
        selected="A"
        onSelect={() => {}}
        onOpenList={() => {}}
        onSend={async () => ({ outcome: "confirmed", events: [], notified: false })}
        aisleCategories={CATEGORY_NAMES}
      />,
    );
    expect(markup).toMatch(/<h2[^>]*>Aisle A<span[^>]*data-aisle-categories="A"[^>]*> \(Filters, Fluids\)<\/span><\/h2>/);
    // Without categories the heading is the aisle alone; Reset names the aisle as before.
    const plain = renderWall();
    expect(plain).toMatch(/<h2[^>]*>Aisle A<\/h2>/);
    expect(plain).not.toContain("data-aisle-categories");
  });

  it("fr21_unknown_aisle_opens_the_first_layout_aisle", () => {
    expect(markingAisle("ZZ", ["A", "B"])).toBe("A");
    expect(markingAisle(undefined, ["A", "B"])).toBe("A");
    expect(markingAisle("B", ["A", "B"])).toBe("B");
    expect(markingAisle("A", [])).toBeUndefined();
  });

  it("fr42_aisle_tabs_shared_from_components_common_wall", () => {
    const markup = renderToStaticMarkup(
      <AisleTabs aisles={[counts("A", true), counts("B")]} selected="B" onSelect={() => {}} idPrefix="p" panelId="x" />,
    );
    expect(markup).toMatch(/data-aisle-tab="B"/);
    expect(markup).toMatch(/aria-selected="true"[^>]*data-aisle-tab="B"|data-aisle-tab="B"[^>]*aria-selected="true"/);
    expect(markup).not.toContain("data-aisle-tab-categories");
  });

  it("fr45_fr42_an_aisle_tab_lists_the_aisles_categories", () => {
    const markup = renderToStaticMarkup(
      <AisleTabs
        aisles={[counts("A", true), counts("B")]}
        selected="A"
        onSelect={() => {}}
        idPrefix="p"
        panelId="x"
        aisleCategories={CATEGORY_NAMES}
      />,
    );
    // Under the moves, in the tab's own text; an aisle without categories has no line.
    expect(markup).toMatch(/<span[^>]*data-aisle-tab-categories="A"[^>]*>Filters, Fluids<\/span><\/span><\/button>/);
    expect([...markup.matchAll(/data-aisle-tab-categories="([^"]+)"/g)].map((match) => match[1])).toEqual(["A"]);
    // A tab grows with its categories instead of cutting them off.
    expect(markup).toContain("min-h-[58px]");
    expect(markup).not.toMatch(/[" ]h-\[58px\]/);
  });
});

describe("fr21 list mode", () => {
  const SUMMARY = { version: 4, best_locations: 1, empty_best_locations: 0 } as unknown as PlanSummary;
  const VIEW: LocationsView = {
    version: 4,
    locations: [],
    aisles: [
      { aisle: "A", locations: 2, occupied: 2, empty: 0, occupied_percent: "100.0" },
      { aisle: "B", locations: 1, occupied: 1, empty: 0, occupied_percent: "100.0" },
    ],
    warehouse: { locations: 3, occupied: 3, empty: 0, occupied_percent: "100.0" },
    marks: [],
    levels: ["1"],
  };

  function renderList(initialAisle: string | undefined) {
    return renderToStaticMarkup(
      <BestLocationsView
        planId={PLAN}
        summary={SUMMARY}
        view={VIEW}
        initialAisle={initialAisle}
        onOpenWall={() => {}}
        onSend={async () => ({ outcome: "confirmed", events: [], notified: false })}
      />,
    );
  }

  it("fr21_list_mode_table_with_aisle_filter_and_open_as_wall", () => {
    const markup = renderList("A");
    expect(markup).toContain("Open as wall");
    expect(markup).toMatch(/<option value="A" selected="">/);
    expect(markup).not.toContain('role="grid"');
    expect(renderList("ZZ")).not.toMatch(/<option value="A" selected="">/);
  });

  it("fr45_fr21_list_mode_aisle_filter_names_the_categories", () => {
    const markup = renderToStaticMarkup(
      <BestLocationsView
        planId={PLAN}
        summary={SUMMARY}
        view={VIEW}
        initialAisle="A"
        onSend={async () => ({ outcome: "confirmed", events: [], notified: false })}
        aisleCategories={CATEGORY_NAMES}
      />,
    );
    expect(markup).toContain('<option value="A" selected="">A (Filters, Fluids)</option>');
    expect(markup).toContain('<option value="B">B</option>');
    expect(renderList("A")).toContain('<option value="A" selected="">A</option>');
  });
});
