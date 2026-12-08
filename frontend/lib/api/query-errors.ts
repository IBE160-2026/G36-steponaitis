// The one shared error hook for GETs and commands (AD-12): a plan that no longer exists sends the
// planner to the saved-plans list with a toast (FR-8); an ended session opens Log in and returns to
// the same page afterwards (FR-40, Story 9.3). Every other error stays with the view that asked
// for the data. A deleted plan counts only when it is the plan on screen (epic-6 retro item 50): a
// late 404 for a plan the planner has left is ignored. Every `plan_not_found` for a known plan still
// forgets that plan's keys in this browser (epic-6 retro item 51), on screen or not.

import type { Query } from "@tanstack/react-query";

import { CATEGORIES_KEY } from "@/lib/api/aisle-categories";
import { ApiError } from "@/lib/api/errors";
import { planRootKey } from "@/lib/api/plans";
import type { ResumeVerdict } from "@/lib/api/session-expiry";
import { forgetPlanStorage } from "@/lib/view-state/storage";
import { SAVED_PLANS_HREF } from "@/lib/view-state/urls";

export const PLAN_DELETED = "This plan was deleted.";

export type QueryErrorEffects = {
  notify: (message: string) => void;
  navigate: (href: string) => void;
  /**
   * The session has ended: remember the open page and user, mark the session logged out and open
   * Log in. Resolves after the next successful Log in, with whether the same user logged back in
   * (Story 16.0). `void` (no verdict, e.g. a test double) counts as the same user.
   */
  sessionExpired: () => Promise<ResumeVerdict | void>;
  /**
   * Someone else saved the plan since this planner's command was built (FR-41): ask whether to
   * reload the plan (drop the command) or keep going (send it again on top). Absent: reload.
   */
  planChanged?: () => Promise<"reload" | "keep">;
  /**
   * The id of the plan on screen (`/plans/<id>` and below), or null when no plan is open. Absent
   * (e.g. a test double): every `plan_not_found` counts as the plan on screen.
   */
  planOnScreen?: () => string | null;
};

/** A 401: the session has ended (expiry, deleted user, Log out in another tab). */
export function isSessionExpired(error: unknown): boolean {
  return error instanceof ApiError && error.code === "unauthenticated";
}

/**
 * Applies the shared rules to a failed request for `planId` (undefined: the plan cannot be told).
 * A `plan_not_found` forgets the plan's stored keys (`forgetPlanStorage`) whenever `planId` is
 * known; past that, one for a plan other than the one on screen, or with no plan on screen, is
 * ignored. Returns true when it toasted.
 */
export function handleQueryError(error: unknown, effects: QueryErrorEffects, planId?: string): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.code === "plan_not_found") {
    if (planId !== undefined) forgetPlanStorage(planId);
    if (planId !== undefined && effects.planOnScreen && effects.planOnScreen() !== planId) return false;
    effects.notify(PLAN_DELETED);
    effects.navigate(SAVED_PLANS_HREF);
    return true;
  }
  if (isSessionExpired(error)) void effects.sessionExpired();
  return false;
}

/**
 * The plan a query reads: `['plan', id, …]` (`planRootKey`) and `['categories', 'aisles', id]`
 * (`planAisleCategoriesKey`) give `id`; any other key gives undefined.
 */
export function planIdOfQueryKey(queryKey: readonly unknown[]): string | undefined {
  const [root, second, third] = queryKey;
  if (root === planRootKey("")[0] && typeof second === "string") return second;
  if (root === CATEGORIES_KEY[0] && second === "aisles" && typeof third === "string") return third;
  return undefined;
}

/** The QueryCache `onError` hook: the shared rules, scoped to the plan the failed query reads. */
export function queryErrorHandler(effects: QueryErrorEffects) {
  return (error: unknown, query: Pick<Query, "queryKey">): void => {
    handleQueryError(error, effects, planIdOfQueryKey(query.queryKey));
  };
}
