// Which move markers the One aisle wall draws (FR-42, decided 2026-12-02). The planner switches
// kinds of marker off in the Move markers menu; the hidden kinds are kept per plan in this browser
// as `swp:plan:<id>:wall-markers`, `{hidden: [...]}` JSON. Hidden kinds are stored (not shown ones),
// so nothing stored, a blocked storage or anything unreadable shows every marker. A view choice
// only: it never changes the plan, the moves drawer or the counts.

import { useState } from "react";

import { MARKER_GROUPS, type MarkerGroup } from "@/components/common/wall";
import { planWallMarkersKey, readStored, writeStored } from "@/lib/view-state/storage";

/** `groups` without repeats or unknown values, in menu order. */
function inMenuOrder(groups: readonly unknown[]): MarkerGroup[] {
  return MARKER_GROUPS.filter((group) => groups.includes(group));
}

/** The plan's hidden marker groups, in menu order; none when nothing valid is stored. */
export function readHiddenMarkers(planId: string): MarkerGroup[] {
  const raw = readStored(planWallMarkersKey(planId));
  if (raw === null) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return [];
    const { hidden } = value as { hidden?: unknown };
    return Array.isArray(hidden) ? inMenuOrder(hidden) : [];
  } catch {
    return [];
  }
}

export function storeHiddenMarkers(planId: string, hidden: readonly MarkerGroup[]): void {
  writeStored(planWallMarkersKey(planId), JSON.stringify({ hidden: inMenuOrder(hidden) }));
}

/** `hidden` after `group` is switched on (`shown`) or off, in menu order. */
export function toggleMarkerGroup(hidden: readonly MarkerGroup[], group: MarkerGroup, shown: boolean): MarkerGroup[] {
  return MARKER_GROUPS.filter((entry) => (entry === group ? !shown : hidden.includes(entry)));
}

/**
 * The plan's hidden marker groups and their setter. The choice lives here, seeded from storage;
 * storage only remembers it (it may be blocked), like the wall's scope.
 */
export function useHiddenMarkers(planId: string): readonly [readonly MarkerGroup[], (hidden: readonly MarkerGroup[]) => void] {
  const [state, setState] = useState(() => ({ planId, hidden: readHiddenMarkers(planId) }));
  // Another plan in the same mounted page reads its own choice.
  if (state.planId !== planId) setState({ planId, hidden: readHiddenMarkers(planId) });
  const hidden = state.planId === planId ? state.hidden : [];
  function change(next: readonly MarkerGroup[]) {
    const ordered = inMenuOrder(next);
    storeHiddenMarkers(planId, ordered);
    setState({ planId, hidden: ordered });
  }
  return [hidden, change] as const;
}
