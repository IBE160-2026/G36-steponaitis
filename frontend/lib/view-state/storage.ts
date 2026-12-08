// Per-browser view state in localStorage (UX-DR, Story 3.4). Every access is wrapped in try/catch:
// storage can be missing (server render), blocked or full, and then reads give `null` and writes
// do nothing, so a page always renders with its defaults.

export function readStored(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    globalThis.localStorage.setItem(key, value);
  } catch {
    // Not remembered; the page keeps working with its in-memory state.
  }
}

/** The Best locations step's marking mode, kept per plan. */
export function bestLocationsModeKey(planId: string): string {
  return `swp:best-locations-mode:${planId}`;
}

/** The plan's last flow-step view (`{step, query}` JSON, Story 6.2, AD-20). */
export function planViewKey(planId: string): string {
  return `swp:plan:${planId}:view`;
}

/** The Locations wall's last aisle (`{aisle}` JSON, Story 10.2). */
export function planWallStorageKey(planId: string): string {
  return `swp:plan:${planId}:wall`;
}

/** The Locations wall's hidden move marker groups (`{hidden}` JSON, FR-42). */
export function planWallMarkersKey(planId: string): string {
  return `swp:plan:${planId}:wall-markers`;
}

function removeStored(key: string): void {
  try {
    globalThis.localStorage.removeItem(key);
  } catch {
    // Blocked storage: nothing to forget, and the caller carries on.
  }
}

/**
 * Forgets everything this browser keeps for `planId` (epic-6 retro item 51): its last view, its
 * wall aisle, its hidden wall markers and its Best locations mode. Called once the plan is known to
 * be gone. The Key colours (`swp:colours`) belong to no plan and stay.
 */
export function forgetPlanStorage(planId: string): void {
  for (const key of [
    planViewKey(planId),
    planWallStorageKey(planId),
    planWallMarkersKey(planId),
    bestLocationsModeKey(planId),
  ]) {
    removeStored(key);
  }
}
