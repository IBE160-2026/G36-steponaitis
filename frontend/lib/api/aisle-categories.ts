"use client";

// The aisle categories of a plan's aisles (FR-45), shared: the Categories pages edit them, and the
// Locations and Best locations steps name each aisle with them ("Aisle A (Filters, Fluids)"). The
// query sits under `CATEGORIES_KEY`, so every confirmed write of a rule or an aisle's categories
// refetches it. Aisle categories are global, not part of the plan's version: a step that only
// names aisles draws without them until they are here, and after a failed read.

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { getJson } from "@/lib/api/plans";
import type { components } from "@/lib/api/schema";

export type AisleCategory = components["schemas"]["AisleCategory"];
export type AisleCategories = components["schemas"]["AisleCategories"];
export type PlanAisleCategories = components["schemas"]["PlanAisleCategories"];

/** The prefix of every categories query: rules and aisle categories are refetched together. */
export const CATEGORIES_KEY = ["categories"] as const;

export function planAisleCategoriesKey(planId: string) {
  return [...CATEGORIES_KEY, "aisles", planId] as const;
}

export function usePlanAisleCategories(planId: string) {
  return useQuery({
    queryKey: planAisleCategoriesKey(planId),
    queryFn: ({ signal }) =>
      getJson<PlanAisleCategories>(`/api/plans/${encodeURIComponent(planId)}/aisle-categories`, signal),
  });
}

/** An aisle's category names in the server's order; none for an aisle without categories. */
export type AisleCategoryNames = (aisle: string) => readonly string[];

const NONE: readonly string[] = [];

/** No aisle has categories: the default while they are not read, or where a view does not show them. */
export const NO_AISLE_CATEGORY_NAMES: AisleCategoryNames = () => NONE;

/** The lookup over the server's list (aisles are matched by their Aisle text, as the server does). */
export function aisleCategoryNames(data: PlanAisleCategories | undefined): AisleCategoryNames {
  if (data === undefined) return NO_AISLE_CATEGORY_NAMES;
  const byAisle = new Map(data.aisles.map((entry) => [entry.aisle, entry.categories.map((item) => item.category)]));
  return (aisle) => byAisle.get(aisle) ?? NONE;
}

/** The plan's aisles with their category names; the same function until the server's list changes. */
export function useAisleCategoryNames(planId: string): AisleCategoryNames {
  const { data } = usePlanAisleCategories(planId);
  return useMemo(() => aisleCategoryNames(data), [data]);
}
