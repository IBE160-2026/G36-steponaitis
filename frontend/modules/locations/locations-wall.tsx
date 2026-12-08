"use client";

// The Locations wall in One aisle (Stories 10.2–10.6; FR-42): the aisle tabs with the
// whole-warehouse figure, the open aisle's header line, its wall, the Key and the moves drawer.
// The open aisle is named with its categories ("Aisle A (Filters, Fluids)", FR-45).
// Beside Open as list, the Move markers menu chooses which kinds of move marker the wall draws.
// The page header (`AisleHeader`) is drawn by `AisleMode` above the wall, so it stays mounted while
// the wall loads or fails (epic-10 retro item 86).
// Split out of locations-page.tsx in Story 12.2 (epic-10 retro item 89); `AisleMode` feeds it.

import Link from "next/link";
import { type ReactNode, useId } from "react";

import { AisleName } from "@/components/common/aisle-name";
import { Button, buttonClassName } from "@/components/common/button";
import {
  aisleTabId,
  AisleTabs,
  AisleWall,
  type AisleWallProps,
  Key,
  type MarkerGroup,
} from "@/components/common/wall";
import { type AisleCategoryNames, NO_AISLE_CATEGORY_NAMES } from "@/lib/api/aisle-categories";
import type { LayoutView } from "@/lib/api/imports";
import type { WallView } from "@/lib/api/plans";
import { EDIT_BEST_MARKS, OPEN_AS_LIST, wallAisleLine, wholeWarehouseFigure } from "@/lib/copy";
import { planStepHref } from "@/lib/view-state/urls";

import type { WallScope } from "./aisle-choice";
import { MarkerMenu } from "./marker-menu";
import { ScopeControl } from "./warehouse-view";

/** The wall's page header: the title, then the One aisle | Whole warehouse control and the search field. */
export function LocationsHeader({ controls, search }: { controls?: ReactNode; search?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <h1 className="type-page-title">Locations</h1>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-4">
        {controls}
        {/* The search field is `w-full max-w-[360px]`: a fixed box keeps it beside the control. */}
        {search && <div className="w-[360px] max-w-full">{search}</div>}
      </div>
    </div>
  );
}

/**
 * One aisle's page header: the title, the One aisle | Whole warehouse control and the search field.
 * `AisleMode` keeps it mounted from loading to loaded, so focus and typed text survive the wall's
 * arrival (epic-10 retro item 86).
 */
export function AisleHeader({
  onScopeChange,
  focusScope = false,
  onScopeFocused,
  search,
}: {
  onScopeChange: (scope: WallScope) => void;
  /** Focus the control's checked radio once mounted (after a scope switch), then `onScopeFocused`. */
  focusScope?: boolean;
  onScopeFocused?: () => void;
  search?: ReactNode;
}) {
  return (
    <LocationsHeader
      controls={
        <ScopeControl scope="aisle" onChange={onScopeChange} focusOnMount={focusScope} onFocused={onScopeFocused} />
      }
      search={search}
    />
  );
}

export function LocationsWall({
  planId,
  view,
  layout,
  selected,
  onSelect,
  onOpenList,
  grid = {},
  drawer,
  onScopeChange,
  aisleCategories = NO_AISLE_CATEGORY_NAMES,
  hiddenMarkers = [],
  onHiddenMarkersChange,
}: {
  planId: string;
  view: WallView;
  /** The import's layout; the wall is drawn once it is here. */
  layout: LayoutView | undefined;
  /** The chosen aisle (its tab is selected; `view` may still be the previous aisle while it loads). */
  selected: string;
  onSelect: (aisle: string) => void;
  onOpenList: () => void;
  /** The wall grid's selection, `?loc=` pin, recommendations and actions. */
  grid?: Omit<AisleWallProps, "layout" | "wall">;
  /** The "Moves touching aisle" drawer under the Key. */
  drawer?: ReactNode;
  /** The whole-warehouse figure button (Story 10.6). */
  onScopeChange?: (scope: WallScope) => void;
  /** Each aisle's categories (FR-45): the tabs list them and the open aisle's heading names them. */
  aisleCategories?: AisleCategoryNames;
  /** The kinds of move marker switched off in the Move markers menu (FR-42), and its change. */
  hiddenMarkers?: readonly MarkerGroup[];
  onHiddenMarkersChange?: (hidden: readonly MarkerGroup[]) => void;
}) {
  const idPrefix = useId();
  const panelId = `${idPrefix}-panel`;
  const counts = view.aisles.find((entry) => entry.aisle === view.aisle);
  const aisleLayout = layout?.aisles.find((entry) => entry.aisle === view.aisle);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-start gap-2">
        <AisleTabs
          aisles={view.aisles}
          selected={selected}
          onSelect={onSelect}
          idPrefix={idPrefix}
          panelId={panelId}
          aisleCategories={aisleCategories}
        />
        <button
          type="button"
          onClick={() => onScopeChange?.("warehouse")}
          className="rounded-sm text-left type-body text-ink underline decoration-border underline-offset-4 hover:decoration-ink"
          data-whole-warehouse=""
        >
          {wholeWarehouseFigure(view.warehouse)}
        </button>
      </div>
      <section
        role="tabpanel"
        id={panelId}
        aria-labelledby={aisleTabId(idPrefix, selected)}
        aria-busy={view.aisle !== selected ? true : undefined}
        className="flex flex-col gap-3"
        data-wall-aisle={view.aisle}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="type-section-title">
              <AisleName aisle={view.aisle} categories={aisleCategories(view.aisle)} />
            </h2>
            {counts && aisleLayout && (
              <p className="type-body text-ink-secondary" data-aisle-line="">
                {wallAisleLine(counts, aisleLayout.walk_path_first, aisleLayout.walk_path_last)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="tertiary" size="md" onClick={onOpenList}>
              {OPEN_AS_LIST}
            </Button>
            <MarkerMenu hidden={hiddenMarkers} onHiddenChange={onHiddenMarkersChange} />
            {/* The chosen aisle, also while the previous aisle's wall is still shown; Best locations
                reads no `part` (epic-10 retro item 85). */}
            <Link
              href={planStepHref(planId, "best-locations", { aisle: selected })}
              className={buttonClassName("link", "md")}
            >
              {EDIT_BEST_MARKS}
            </Link>
          </div>
        </div>
        {aisleLayout && <AisleWall key={view.aisle} layout={aisleLayout} wall={view} hiddenMarkers={hiddenMarkers} {...grid} />}
        <Key />
        {drawer}
      </section>
    </div>
  );
}
