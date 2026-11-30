"use client";

// Category check (FR-46, UX-DR18, UX-DR24, Story 13.3): every part whose category is not one of the
// categories of the aisle it is in now, in server order (AD-14), with the server's counts. The
// server computes the whole check from one replay (AD-3); the page shows it as given, with no sorts.
// It is a plan view: its query refetches after every move, undo and reset. A part button, or Enter
// on a row, opens that part's panel (`?part=`). The line under the title leads to the Categories
// tabs (categories-nav.tsx). Move parts to categories (FR-52) makes a list of suggested moves and
// shows it in place of the table until the planner closes it (category-moves-list.tsx).

import { useCallback, useMemo } from "react";

import { Button } from "@/components/common/button";
import { DataTable, type DataTableColumn } from "@/components/common/data-table";
import { LocationChip } from "@/components/common/location-chip";
import { usePanelPlanData, usePartPanel, WithPartPanel } from "@/components/common/part-panel";
import { PlanLoadError, PlanOpening, showsLoadError } from "@/components/common/plan-status";
import {
  CATEGORY_CHECK_AISLE,
  CATEGORY_CHECK_AISLE_CATEGORIES,
  CATEGORY_CHECK_CURRENT_LOCATION,
  CATEGORY_CHECK_DESCRIPTION,
  CATEGORY_CHECK_EMPTY,
  CATEGORY_CHECK_NOTE,
  CATEGORY_CHECK_PART,
  CATEGORY_CHECK_TITLE,
  CATEGORY_LABEL,
  categoryCheckCountLine,
  MAKING_CATEGORY_MOVES,
  MOVE_TO_CATEGORIES,
  NOTHING_OUTSIDE_CATEGORIES,
} from "@/lib/copy";
import { type LocationParams, planCategoryCheckHref } from "@/lib/view-state/urls";

import { type CategoryCheck, type CategoryCheckRow, usePlanCategoryCheck } from "./api";
import { CategoriesNav } from "./categories-nav";
import { type ListedMove, listedMoves, type MovesList } from "./category-moves";
import { CategoryMovesList, type MoveRowsHandler } from "./category-moves-list";
import { type OpenPart, PartButton } from "./part-button";
import { useCategoryMoves } from "./use-category-moves";

export function categoryCheckColumns(planId: string, onOpenPart?: OpenPart): readonly DataTableColumn<CategoryCheckRow>[] {
  return [
    { key: "part", header: CATEGORY_CHECK_PART, cell: (row) => <PartButton part={row.part} onOpenPart={onOpenPart} /> },
    { key: "description", header: CATEGORY_CHECK_DESCRIPTION, cell: (row) => row.description },
    { key: "category", header: CATEGORY_LABEL, cell: (row) => row.category },
    {
      key: "current_location",
      header: CATEGORY_CHECK_CURRENT_LOCATION,
      cell: (row) => <LocationChip planId={planId} location={row.current_location} />,
    },
    { key: "aisle", header: CATEGORY_CHECK_AISLE, cell: (row) => row.current_location.aisle },
    {
      key: "aisle_categories",
      header: CATEGORY_CHECK_AISLE_CATEGORIES,
      cell: (row) => row.aisle_categories.join(", "),
    },
  ];
}

/** Move parts to categories (FR-52) as the view needs it: the list, its state and its actions. */
export type CategoryMovesControl = {
  list: MovesList | null;
  making: boolean;
  announcement: string;
  savingReason?: string;
  onMake: () => void;
  onApply: MoveRowsHandler;
  onSkip: MoveRowsHandler;
  onCancel: MoveRowsHandler;
  onClose: () => void;
};

const NO_MOVES: CategoryMovesControl = {
  list: null,
  making: false,
  announcement: "",
  onMake: () => {},
  onApply: () => {},
  onSkip: () => {},
  onCancel: () => {},
  onClose: () => {},
};

/** Why Move parts to categories cannot run now; undefined when it can. */
export function makeListReason(view: CategoryCheck, moves: Pick<CategoryMovesControl, "making" | "savingReason">) {
  if (moves.making) return MAKING_CATEGORY_MOVES;
  if (view.outside_count === 0) return NOTHING_OUTSIDE_CATEGORIES;
  return moves.savingReason;
}

export function CategoryCheckView({
  planId,
  view,
  onOpenPart,
  moves = NO_MOVES,
}: {
  planId: string;
  view: CategoryCheck;
  onOpenPart?: OpenPart;
  moves?: CategoryMovesControl;
}) {
  const onOpen = useCallback((row: CategoryCheckRow) => onOpenPart?.(row.part), [onOpenPart]);
  const { list } = moves;
  // The list's rows against the fresh check: an undone move is open again, a moved part has changed.
  const listed = useMemo(() => (list ? listedMoves(list, view) : null), [list, view]);
  return (
    <div className="flex min-w-0 flex-col gap-4 px-page-gutter py-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="type-page-title">{CATEGORY_CHECK_TITLE}</h1>
        <Button variant="secondary" size="md" disabledReason={makeListReason(view, moves)} onClick={moves.onMake}>
          {moves.making ? MAKING_CATEGORY_MOVES : MOVE_TO_CATEGORIES}
        </Button>
      </div>
      <CategoriesNav planId={planId} />
      <p className="type-body text-ink-secondary">{CATEGORY_CHECK_NOTE}</p>
      <p className="type-body text-ink-secondary" data-category-check-count="">
        {categoryCheckCountLine(view.outside_count, view.aisles_without_categories)}
      </p>
      <p role="status" aria-live="polite" className="sr-only">
        {moves.announcement}
      </p>
      {list && listed ? (
        <CategoryMovesList
          planId={planId}
          rows={listed}
          stays={list.view.stays}
          savingReason={moves.savingReason}
          onOpenPart={onOpenPart}
          onApply={moves.onApply}
          onSkip={moves.onSkip}
          onCancel={moves.onCancel}
          onClose={moves.onClose}
        />
      ) : view.rows.length === 0 ? (
        <p className="type-body text-ink-secondary">{CATEGORY_CHECK_EMPTY}</p>
      ) : (
        <DataTable
          label={CATEGORY_CHECK_TITLE}
          columns={categoryCheckColumns(planId, onOpenPart)}
          rows={view.rows}
          rowKey={(row) => row.part}
          onOpen={onOpen}
          className="bg-surface"
        />
      )}
    </div>
  );
}

export function CategoryCheckPage({ planId }: { planId: string }) {
  const check = usePlanCategoryCheck(planId);
  const href = useCallback((params: LocationParams) => planCategoryCheckHref(planId, params), [planId]);
  const panel = usePartPanel(planId, href);
  const data = usePanelPlanData(planId, check, panel.part);
  const moves = useCategoryMoves(planId);
  const { list, making, announcement, savingReason, make, apply, skip, cancel, close } = moves;
  // Stable handlers: the list's memoized rows re-render only when a row or the saving state changes.
  const handlers = useMemo(
    () => ({
      onMake: () => void make(),
      onApply: (rows: readonly ListedMove[]) => void apply(rows),
      onSkip: skip,
      onCancel: (rows: readonly ListedMove[]) => void cancel(rows),
      onClose: close,
    }),
    [make, apply, skip, cancel, close],
  );
  const control = useMemo<CategoryMovesControl>(
    () => ({ list, making, announcement, savingReason, ...handlers }),
    [list, making, announcement, savingReason, handlers],
  );
  if (data) {
    return (
      <WithPartPanel
        planId={planId}
        part={panel.part}
        detail={data.detail}
        detailError={data.detailError}
        onClose={panel.close}
      >
        <CategoryCheckView planId={planId} view={data.view} onOpenPart={panel.open} moves={control} />
      </WithPartPanel>
    );
  }
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5">
      {showsLoadError(check.error) ? <PlanLoadError message={check.error.message} /> : <PlanOpening planId={planId} />}
    </div>
  );
}
