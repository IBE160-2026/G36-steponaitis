"use client";

// The one line that leads the Categories pages (FR-43, FR-45, FR-46): Category check, Keyword
// rules, Aisle categories. On the Categories page the last two are its tabs and Category check is
// a link in front of them (`CategoryCheckTabLink`); on the Category check all three are links and
// Category check is the current page (`CategoriesNav`).

import Link from "next/link";

import { AISLE_CATEGORIES_TAB, CATEGORIES_TITLE, CATEGORY_CHECK_TITLE, KEYWORD_RULES_TAB } from "@/lib/copy";
import { cn } from "@/lib/utils";
import { planCategoriesHref, planCategoryCheckHref } from "@/lib/view-state/urls";

/** The line's box: the tabs sit on its bottom border. */
export const CATEGORIES_ROW_CLASS = "flex flex-wrap gap-1 border-b border-border";

const ITEM = "-mb-px inline-flex h-control-lg items-center border-b-2 px-3 type-tab";
const IDLE = "border-transparent text-ink-secondary";
const CURRENT = "border-ink text-ink";

/** A tab trigger's classes: the active tab is underlined in ink. */
export const CATEGORIES_TAB_CLASS = cn(ITEM, IDLE, "data-[state=active]:border-ink data-[state=active]:text-ink");

/** The Category check link that stands first in the Categories page's tab line. */
export function CategoryCheckTabLink({ planId }: { planId: string }) {
  return (
    <Link href={planCategoryCheckHref(planId)} className={cn(ITEM, IDLE)}>
      {CATEGORY_CHECK_TITLE}
    </Link>
  );
}

/** The same line on the Category check: three links, Category check marked as the current page. */
export function CategoriesNav({ planId }: { planId: string }) {
  return (
    <nav aria-label={CATEGORIES_TITLE} className={CATEGORIES_ROW_CLASS}>
      <Link href={planCategoryCheckHref(planId)} aria-current="page" className={cn(ITEM, CURRENT)}>
        {CATEGORY_CHECK_TITLE}
      </Link>
      <Link href={planCategoriesHref(planId)} className={cn(ITEM, IDLE)}>
        {KEYWORD_RULES_TAB}
      </Link>
      <Link href={planCategoriesHref(planId, "aisles")} className={cn(ITEM, IDLE)}>
        {AISLE_CATEGORIES_TAB}
      </Link>
    </nav>
  );
}
