// Pure helpers for the Best locations step (FR-21, FR-22, Story 3.4). They only name and compare
// server marks; best status and counts always come from the server. Story 10.7 adds the marking
// wall's mode-to-mark logic: which mark a click on a location sets or removes, and its preview,
// and the same for a drag over several locations in Single location mode.

import { ALL_AISLES } from "@/components/common/locations-table";
import type { BestMark, LocationRef, LocationRow, WallLocation } from "@/lib/api/plans";
import type { CommandBody } from "@/lib/commands";
import { markPreviewText, markRangePreviewText } from "@/lib/copy";
import { formatNumber } from "@/lib/format";

export type MarkingMode = "aisle" | "level" | "single";
export type LevelScope = "aisle" | "all";

/** A level mark: in one aisle (`scope` "aisle") or in all aisles. */
export function levelMark(level: string, scope: LevelScope, aisle: string): BestMark {
  return { kind: "level", level, aisle: scope === "all" ? null : aisle };
}

/** The mark a click on `location` stands for in `mode` (Level mode uses `scope`). */
export function markFor(
  mode: MarkingMode,
  scope: LevelScope,
  location: Pick<LocationRef, "code" | "aisle" | "level">,
): BestMark {
  switch (mode) {
    case "aisle":
      return { kind: "aisle", aisle: location.aisle };
    case "level":
      return levelMark(location.level, scope, location.aisle);
    case "single":
      return { kind: "location", location: location.code };
  }
}

/** What a click does with `mark`: remove it when an exact equal mark exists, else set it. */
export type MarkPreview = { mark: BestMark; remove: boolean; text: string };

export function markPreview(mark: BestMark, marks: readonly BestMark[]): MarkPreview {
  const remove = marks.some((existing) => sameMark(existing, mark));
  return { mark, remove, text: markPreviewText(mark, remove) };
}

/** The command a click with `preview` sends: `remove_best_mark` for an exact mark, else `set_best_mark`. */
export function markCommand(preview: Pick<MarkPreview, "mark" | "remove">): CommandBody {
  return { type: preview.remove ? "remove_best_mark" : "set_best_mark", mark: preview.mark };
}

/** What a drag over the wall changes: the locations, and whether it unmarks them. */
export type MarkRange = { remove: boolean; locations: readonly WallLocation[] };

/**
 * A drag in Single location mode from `start` over `covered`: it does to every covered location
 * what a click on `start` does. When `start` has its own location mark the drag unmarks, and its
 * targets are the covered locations with their own mark; else it marks those without one. As with
 * a click, an aisle or level mark over a location does not count as its own mark.
 */
export function rangeTargets(
  start: WallLocation,
  covered: readonly WallLocation[],
  marks: readonly BestMark[],
): MarkRange {
  const marked = new Set(marks.flatMap((mark) => (mark.kind === "location" ? [mark.location] : [])));
  const remove = marked.has(start.location.code);
  return { remove, locations: covered.filter((entry) => marked.has(entry.location.code) === remove) };
}

/** "Mark 12 locations" or "Unmark 3 locations"; one location reads as a click ("Mark A-07-01-02"). */
export function rangePreviewText(range: MarkRange): string {
  const [only] = range.locations;
  if (range.locations.length === 1 && only) {
    return markPreviewText({ kind: "location", location: only.location.code }, range.remove);
  }
  return markRangePreviewText(range.locations.length, range.remove);
}

/** The one command a released drag sends (null for no targets); one location sends a click's command. */
export function rangeCommand(range: MarkRange): CommandBody | null {
  const marks: BestMark[] = range.locations.map((entry) => ({ kind: "location", location: entry.location.code }));
  const [only] = marks;
  if (only === undefined) return null;
  if (marks.length === 1) return markCommand({ mark: only, remove: range.remove });
  return { type: range.remove ? "remove_best_marks" : "set_best_marks", marks };
}

/** Whether two marks are the same value (exact text; a level's missing aisle equals `null`). */
export function sameMark(a: BestMark, b: BestMark): boolean {
  if (a.kind === "aisle" && b.kind === "aisle") return a.aisle === b.aisle;
  if (a.kind === "level" && b.kind === "level") return a.level === b.level && (a.aisle ?? null) === (b.aisle ?? null);
  if (a.kind === "location" && b.kind === "location") return a.location === b.location;
  return false;
}

/** Whether the row's own location mark is among the marks covering it (server data). */
export function hasLocationMark(row: Pick<LocationRow, "location" | "covering_marks">): boolean {
  return row.covering_marks.some((mark) => mark.kind === "location" && mark.location === row.location.code);
}

/** "174 best · 7 empty" from the server's counts. */
export function bestCountsLine(best: number, empty: number): string {
  return `${formatNumber(best)} best · ${formatNumber(empty)} empty`;
}

/** The levels (in `levels` order) present in `aisle`; every level for all aisles. */
export function levelsInAisle(
  levels: readonly string[],
  rows: readonly Pick<LocationRow, "location">[],
  aisle: string,
): string[] {
  if (aisle === ALL_AISLES) return [...levels];
  const present = new Set(rows.filter((row) => row.location.aisle === aisle).map((row) => row.location.level));
  return levels.filter((level) => present.has(level));
}
