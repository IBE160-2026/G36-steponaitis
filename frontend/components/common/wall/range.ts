// Range marking on the wall (FR-21): a press on a cell that is dragged spans a box from the press
// point to the pointer, in any direction, and covers every located cell the box touches. Pure
// geometry in the grid's drawn pixels; which of the covered locations change, and how, is the
// page's (`WallMarkRange.targets`).

import type { AisleLayout } from "@/lib/api/imports";

import { cellRect, type WallCellModel } from "./model";

/** The pointer must move this far from the press before it is a drag (as a bin drag, FR-51). */
export const RANGE_THRESHOLD = 4;
/** The pointer scrolls the wall when it is this close to (or past) an edge of the scroll box. */
export const RANGE_SCROLL_EDGE = 16;
/** The most the wall scrolls per frame while the pointer is at or past an edge. */
export const RANGE_SCROLL_STEP = 18;

export type RangePoint = { x: number; y: number };
export type RangeBox = { left: number; top: number; width: number; height: number };

/** Whether the pointer moved far enough from the press to start a drag. */
export function passedThreshold(from: RangePoint, to: RangePoint): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) >= RANGE_THRESHOLD;
}

/** The box between two points, whichever way the drag went. */
export function rangeBox(from: RangePoint, to: RangePoint): RangeBox {
  return {
    left: Math.min(from.x, to.x),
    top: Math.min(from.y, to.y),
    width: Math.abs(to.x - from.x),
    height: Math.abs(to.y - from.y),
  };
}

/** The codes of the located cells whose drawn bin touches `box`, in layout order (gaps never). */
export function codesInBox(
  layout: Pick<AisleLayout, "runs">,
  tops: readonly number[],
  cells: readonly WallCellModel[],
  scale: number,
  box: RangeBox,
): string[] {
  const right = box.left + box.width;
  const bottom = box.top + box.height;
  const codes: string[] = [];
  for (const cell of cells) {
    if (cell.code === null) continue;
    const rect = cellRect(layout, tops, cell);
    if (rect === null) continue;
    const x = rect.x * scale;
    const y = rect.y * scale;
    if (x <= right && x + rect.width * scale >= box.left && y <= bottom && y + rect.height * scale >= box.top) {
      codes.push(cell.code);
    }
  }
  return codes;
}

/**
 * How far to scroll along one axis this frame: towards the edge the pointer is near or past
 * (`start`..`end` are the scroll box's edges), faster the further it is; 0 away from both edges.
 */
export function edgeScroll(pointer: number, start: number, end: number): number {
  const before = start + RANGE_SCROLL_EDGE - pointer;
  if (before > 0) return -Math.min(RANGE_SCROLL_STEP, Math.ceil(before / 2));
  const after = pointer - (end - RANGE_SCROLL_EDGE);
  if (after > 0) return Math.min(RANGE_SCROLL_STEP, Math.ceil(after / 2));
  return 0;
}
