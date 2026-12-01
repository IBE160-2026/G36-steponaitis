"use client";

// Category moves list (FR-52): what Move parts to categories shows on the Category check. One row
// per suggested move (server order) with Apply and Skip; an applied or skipped row has Cancel,
// which takes that change back. Apply all, Skip all and Cancel all do the same for every row at
// once. Under the moves, the parts that stay and why. The server suggests the moves, judges each
// command and words every refusal (AD-3); the list itself is kept as it was made
// (category-moves.ts). Apply, Skip and Cancel each keep their own place in a row, so a second click
// in the same spot never undoes the first. A row whose to-location another row has to leave first
// says so under the location ("after 9723950"): Apply makes those moves too, and Cancel takes back
// the moves that followed.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/common/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/common/data-table";
import { Icon } from "@/components/common/icons";
import { LocationChip } from "@/components/common/location-chip";
import {
  aisleWithCategories,
  applyAllCategoryMovesQuestion,
  cancelAllCategoryMovesQuestion,
  CATEGORY_CHECK_CURRENT_LOCATION,
  CATEGORY_CHECK_DESCRIPTION,
  CATEGORY_CHECK_PART,
  CATEGORY_LABEL,
  CATEGORY_MOVE_APPLIED,
  CATEGORY_MOVE_APPLY,
  CATEGORY_MOVE_CANCEL,
  CATEGORY_MOVE_CHANGED,
  CATEGORY_MOVE_DECISION,
  CATEGORY_MOVE_FROM,
  CATEGORY_MOVE_SAVING,
  CATEGORY_MOVE_SKIP,
  CATEGORY_MOVE_SKIPPED,
  CATEGORY_MOVE_TO,
  CATEGORY_MOVE_TO_AISLE,
  CATEGORY_MOVES_APPLY_ALL,
  CATEGORY_MOVES_CANCEL_ALL,
  CATEGORY_MOVES_CLOSE,
  CATEGORY_MOVES_EMPTY,
  CATEGORY_MOVES_KEEP,
  CATEGORY_MOVES_MOVE_BACK,
  CATEGORY_MOVES_NOTE,
  CATEGORY_MOVES_SKIP_ALL,
  CATEGORY_MOVES_TITLE,
  CATEGORY_STAY_CAUSE,
  CATEGORY_STAYS_TITLE,
  categoryMoveAfter,
  categoryMoveBlocked,
  categoryMoveButtonLabel,
  categoryMovesCountLine,
  categoryStayText,
  countedLabel,
  NO_CATEGORY_MOVES_TO_APPLY,
  NO_CATEGORY_MOVES_TO_CANCEL,
  NO_CATEGORY_MOVES_TO_SKIP,
} from "@/lib/copy";
import { formatNumber } from "@/lib/format";

import type { CategoryStayRow } from "./api";
import { appliable, type ListedMove, moveCounts } from "./category-moves";
import { type OpenPart, PartButton } from "./part-button";

export type MoveRowsHandler = (rows: readonly ListedMove[]) => void;

export type CategoryMovesListProps = {
  planId: string;
  rows: readonly ListedMove[];
  stays: readonly CategoryStayRow[];
  /** "Saving the last change…" while a command is unconfirmed (lib/commands). */
  savingReason?: string;
  onOpenPart?: OpenPart;
  /** Applies the rows, and with them the open rows they wait for. */
  onApply: MoveRowsHandler;
  onSkip: MoveRowsHandler;
  /**
   * Takes back what was decided for the rows: an applied move goes back (and with it the applied
   * moves that followed it), a skipped row is open again.
   */
  onCancel: MoveRowsHandler;
  onClose: () => void;
};

type RowHandlers = { onApply: (row: ListedMove) => void; onSkip: (row: ListedMove) => void; onCancel: (row: ListedMove) => void };

/** Three fixed places: Apply, Skip, Cancel. A decided row shows its state over the first two. */
function Decision({
  row,
  savingReason,
  onApply,
  onSkip,
  onCancel,
}: { row: ListedMove; savingReason?: string } & RowHandlers) {
  const reason = row.saving ? CATEGORY_MOVE_SAVING : savingReason;
  const blocked = row.blockedBy === null ? undefined : categoryMoveBlocked(row.blockedBy);
  return (
    <div
      data-move-actions={row.part}
      data-move-status={row.status}
      className="grid grid-cols-[3.75rem_3.25rem_4.25rem] items-center gap-2"
    >
      {row.status === "open" && (
        <>
          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            aria-label={categoryMoveButtonLabel(CATEGORY_MOVE_APPLY, row.part)}
            disabledReason={reason ?? blocked}
            onClick={() => onApply(row)}
          >
            {CATEGORY_MOVE_APPLY}
          </Button>
          <Button
            variant="tertiary"
            size="sm"
            className="w-full"
            aria-label={categoryMoveButtonLabel(CATEGORY_MOVE_SKIP, row.part)}
            disabledReason={row.saving ? CATEGORY_MOVE_SAVING : undefined}
            onClick={() => onSkip(row)}
          >
            {CATEGORY_MOVE_SKIP}
          </Button>
        </>
      )}
      {(row.status === "applied" || row.status === "skipped") && (
        <>
          <span className="col-span-2 inline-flex items-center gap-1 type-reason text-ink-secondary">
            {row.status === "applied" && <Icon name="check" size={14} />}
            {row.status === "applied" ? CATEGORY_MOVE_APPLIED : CATEGORY_MOVE_SKIPPED}
          </span>
          <Button
            variant="tertiary"
            size="sm"
            className="w-full"
            aria-label={categoryMoveButtonLabel(CATEGORY_MOVE_CANCEL, row.part)}
            // Taking back an applied move is a command; putting a skipped row back is not.
            disabledReason={row.status === "applied" ? reason : row.saving ? CATEGORY_MOVE_SAVING : undefined}
            onClick={() => onCancel(row)}
          >
            {CATEGORY_MOVE_CANCEL}
          </Button>
        </>
      )}
      {row.status === "changed" && (
        <span className="col-span-3 type-reason text-ink-secondary">{CATEGORY_MOVE_CHANGED}</span>
      )}
    </div>
  );
}

export function categoryMoveColumns(
  planId: string,
  handlers: RowHandlers,
  savingReason?: string,
  onOpenPart?: OpenPart,
): readonly DataTableColumn<ListedMove>[] {
  return [
    { key: "part", header: CATEGORY_CHECK_PART, cell: (row) => <PartButton part={row.part} onOpenPart={onOpenPart} /> },
    { key: "description", header: CATEGORY_CHECK_DESCRIPTION, cell: (row) => row.description },
    { key: "category", header: CATEGORY_LABEL, cell: (row) => row.category },
    {
      key: "from",
      header: CATEGORY_MOVE_FROM,
      cell: (row) => <LocationChip planId={planId} location={row.from_location} />,
    },
    {
      key: "to",
      header: CATEGORY_MOVE_TO,
      cell: (row) => (
        <span className="inline-flex flex-col items-start gap-0.5">
          <LocationChip planId={planId} location={row.to_location} />
          {row.after.length > 0 && row.status !== "applied" && (
            <span className="type-reason text-ink-secondary" data-move-after={row.part}>
              {categoryMoveAfter(row.after)}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "to_aisle",
      header: CATEGORY_MOVE_TO_AISLE,
      cell: (row) => aisleWithCategories(row.to_location.aisle, row.to_aisle_categories),
    },
    {
      key: "decision",
      header: CATEGORY_MOVE_DECISION,
      cell: (row) => <Decision row={row} savingReason={savingReason} {...handlers} />,
    },
  ];
}

export function categoryStayColumns(planId: string, onOpenPart?: OpenPart): readonly DataTableColumn<CategoryStayRow>[] {
  return [
    { key: "part", header: CATEGORY_CHECK_PART, cell: (row) => <PartButton part={row.part} onOpenPart={onOpenPart} /> },
    { key: "description", header: CATEGORY_CHECK_DESCRIPTION, cell: (row) => row.description },
    { key: "category", header: CATEGORY_LABEL, cell: (row) => row.category },
    {
      key: "current_location",
      header: CATEGORY_CHECK_CURRENT_LOCATION,
      cell: (row) => <LocationChip planId={planId} location={row.current_location} />,
    },
    { key: "cause", header: CATEGORY_STAY_CAUSE, cell: (row) => categoryStayText(row) },
  ];
}

type Confirm = "apply" | "cancel" | null;

export function CategoryMovesList({
  planId,
  rows,
  stays,
  savingReason,
  onOpenPart,
  onApply,
  onSkip,
  onCancel,
  onClose,
}: CategoryMovesListProps) {
  const [confirm, setConfirm] = useState<Confirm>(null);
  const titleId = useId();
  const region = useRef<HTMLElement>(null);
  // The row whose buttons had the keyboard focus when one was used: its buttons are replaced once
  // the change shows, and the focus follows to the row's first button instead of falling to the page.
  const [focusPart, setFocusPart] = useState<string | null>(null);

  const counts = moveCounts(rows, stays.length);
  const open = rows.filter((row) => row.status === "open");
  const ready = appliable(rows);
  const applied = rows.filter((row) => row.status === "applied");
  const decided = rows.filter((row) => row.status === "applied" || row.status === "skipped");
  const busy = rows.some((row) => row.saving);
  const focusStatus = focusPart === null ? undefined : rows.find((row) => row.part === focusPart)?.status;

  useEffect(() => {
    if (focusPart === null || busy) return;
    // Only when the focus fell to the page with the replaced button: never take it from elsewhere.
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const cells = region.current?.querySelectorAll<HTMLElement>("[data-move-actions]") ?? [];
    const cell = Array.from(cells).find((element) => element.dataset.moveActions === focusPart);
    cell?.querySelector<HTMLElement>("button")?.focus();
  }, [focusPart, focusStatus, busy]);

  // The tables' rows are memoized on their columns, so the columns stay the same between renders
  // (the page passes stable handlers): only a change of `savingReason` (a command starts or ends)
  // makes new move columns, and the stays table never re-renders for a move.
  const moveColumns = useMemo(() => {
    /** Runs a row action; remembers the row when the focus was on one of its buttons. */
    const act = (handler: MoveRowsHandler, row: ListedMove) => {
      const active = document.activeElement;
      const cell = active instanceof HTMLElement ? active.closest<HTMLElement>("[data-move-actions]") : null;
      setFocusPart(cell?.dataset.moveActions === row.part ? row.part : null);
      handler([row]);
    };
    const handlers: RowHandlers = {
      onApply: (row) => act(onApply, row),
      onSkip: (row) => act(onSkip, row),
      onCancel: (row) => act(onCancel, row),
    };
    return categoryMoveColumns(planId, handlers, savingReason, onOpenPart);
  }, [planId, onApply, onSkip, onCancel, savingReason, onOpenPart]);
  const stayColumns = useMemo(() => categoryStayColumns(planId, onOpenPart), [planId, onOpenPart]);
  const openRow = useCallback((row: { part: string }) => onOpenPart?.(row.part), [onOpenPart]);

  function cancelAll() {
    if (applied.length > 0) setConfirm("cancel");
    else onCancel(decided);
  }

  return (
    <section ref={region} aria-labelledby={titleId} className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={titleId} className="type-section-title">
            {CATEGORY_MOVES_TITLE}
          </h2>
          <p className="type-body text-ink" data-category-moves-count="">
            {categoryMovesCountLine(counts)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="md"
            aria-haspopup="dialog"
            disabledReason={ready.length === 0 ? NO_CATEGORY_MOVES_TO_APPLY : savingReason}
            onClick={() => setConfirm("apply")}
          >
            {countedLabel(CATEGORY_MOVES_APPLY_ALL, ready.length)}
          </Button>
          <Button
            variant="tertiary"
            size="md"
            disabledReason={open.length === 0 ? NO_CATEGORY_MOVES_TO_SKIP : busy ? CATEGORY_MOVE_SAVING : undefined}
            onClick={() => onSkip(open)}
          >
            {countedLabel(CATEGORY_MOVES_SKIP_ALL, open.length)}
          </Button>
          <Button
            variant="tertiary"
            size="md"
            aria-haspopup={applied.length > 0 ? "dialog" : undefined}
            disabledReason={
              decided.length === 0 ? NO_CATEGORY_MOVES_TO_CANCEL : applied.length > 0 ? savingReason : busy ? CATEGORY_MOVE_SAVING : undefined
            }
            onClick={cancelAll}
          >
            {countedLabel(CATEGORY_MOVES_CANCEL_ALL, decided.length)}
          </Button>
          <Button variant="tertiary" size="md" onClick={onClose}>
            {CATEGORY_MOVES_CLOSE}
          </Button>
        </div>
      </div>
      <p className="max-w-[960px] type-body text-ink-secondary">{CATEGORY_MOVES_NOTE}</p>
      {rows.length === 0 ? (
        <p className="type-body text-ink-secondary">{CATEGORY_MOVES_EMPTY}</p>
      ) : (
        <DataTable
          label={CATEGORY_MOVES_TITLE}
          columns={moveColumns}
          rows={rows}
          rowKey={(row) => row.part}
          onOpen={onOpenPart ? openRow : undefined}
          className="bg-surface"
        />
      )}
      {stays.length > 0 && (
        <>
          <h3 className="type-rank" data-category-stays-count="">
            {CATEGORY_STAYS_TITLE} ({formatNumber(stays.length)})
          </h3>
          <DataTable
            label={CATEGORY_STAYS_TITLE}
            columns={stayColumns}
            rows={stays}
            rowKey={(row) => row.part}
            onOpen={onOpenPart ? openRow : undefined}
            className="bg-surface"
          />
        </>
      )}
      <ConfirmDialog
        open={confirm === "apply"}
        onOpenChange={(next) => setConfirm(next ? "apply" : null)}
        title={CATEGORY_MOVES_APPLY_ALL}
        description={applyAllCategoryMovesQuestion(ready.length)}
        confirmLabel={CATEGORY_MOVES_APPLY_ALL}
        destructive={false}
        onConfirm={() => onApply(ready)}
      />
      <ConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={(next) => setConfirm(next ? "cancel" : null)}
        title={CATEGORY_MOVES_CANCEL_ALL}
        description={cancelAllCategoryMovesQuestion(applied.length, decided.length - applied.length)}
        cancelLabel={CATEGORY_MOVES_KEEP}
        confirmLabel={CATEGORY_MOVES_MOVE_BACK}
        destructive={false}
        onConfirm={() => onCancel(decided)}
      />
    </section>
  );
}
