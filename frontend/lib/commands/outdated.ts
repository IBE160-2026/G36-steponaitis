// How many recommendations a confirmed command outdated (AD-7): toasts of commands that are not
// about recommendations (marks, category moves) say so. The server counts; this only adds up.

import type { CommandEvent } from "@/lib/api/plans";

/** The sum of the `recommendations_outdated` counts in a command's events. */
export function outdatedCount(events: readonly CommandEvent[]): number {
  return events.reduce((sum, event) => (event.type === "recommendations_outdated" ? sum + event.count : sum), 0);
}
