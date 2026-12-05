"use client";

// Before/after (FR-37, UX-DR51): one row per aisle in server order plus a total row. Each count
// cell reads "Before → After", the after value in body-strong when it differs; each aisle lists
// the parts moving in and out. Every count, list and whether there are moves comes from the
// server (AD-3); the page computes none of them. "best" is a word in the column head, never a
// colour. The table is one tab stop with ↑/↓ between rows (DataTable). Two columns show what rule 1
// does (FR-24): the empty best locations, and the average column of the fast-moving parts in best
// locations (one decimal from the server, a dash when there is none).

import { DataTable, type DataTableColumn } from "@/components/common/data-table";
import { PlanLoadError, PlanOpening, showsLoadError } from "@/components/common/plan-status";
import {
  type AisleBeforeAfter,
  type BeforeAfterAverage,
  type BeforeAfterCount,
  type BeforeAfterView as BeforeAfterData,
  usePlanBeforeAfter,
} from "@/lib/api/plans";
import { EMPTY_BEST_HEADER, FAST_BEST_COLUMN_HEADER, NO_AVERAGE } from "@/lib/copy";
import { formatNumber } from "@/lib/format";

export const NO_MOVES = "No moves yet: before and after are the same.";

type CountField = "fast_in_best" | "pick_groups_together" | "occupied" | "empty" | "empty_best";
type AverageField = "fast_best_column";

/** A table row: an aisle (with its in/out lists) or the total (no lists). */
type Row = { key: string; label: string; aisle: AisleBeforeAfter | null } & Record<CountField, BeforeAfterCount> &
  Record<AverageField, BeforeAfterAverage>;

function CountCell({ field, count }: { field: CountField; count: BeforeAfterCount }) {
  const changed = count.after !== count.before;
  return (
    <span data-count={field} className="whitespace-nowrap tabular-nums">
      {formatNumber(count.before)} →{" "}
      {changed ? <span className="type-body-strong">{formatNumber(count.after)}</span> : formatNumber(count.after)}
    </span>
  );
}

/** One side of an average: the server's one-decimal string, or a dash when there is nothing to average. */
function averageText(value: string | null): string {
  return value === null ? NO_AVERAGE : formatNumber(value);
}

function AverageCell({ field, average }: { field: AverageField; average: BeforeAfterAverage }) {
  const changed = average.after !== average.before;
  const after = averageText(average.after);
  return (
    <span data-count={field} className="whitespace-nowrap tabular-nums">
      {averageText(average.before)} → {changed ? <span className="type-body-strong">{after}</span> : after}
    </span>
  );
}

function PartList({ parts }: { parts: readonly string[] }) {
  if (parts.length === 0) return <span className="text-ink-secondary">None</span>;
  return <span className="type-code-table text-ink">{parts.join(", ")}</span>;
}

function countColumn(field: CountField, header: string): DataTableColumn<Row> {
  return { key: field, header, align: "end", cell: (row) => <CountCell field={field} count={row[field]} /> };
}

export const COLUMNS: readonly DataTableColumn<Row>[] = [
  {
    key: "aisle",
    header: "Aisle",
    cell: (row) => (row.aisle === null ? <span className="type-body-strong">{row.label}</span> : row.label),
  },
  { key: "moved_in", header: "Moved in", cell: (row) => (row.aisle ? <PartList parts={row.aisle.moved_in} /> : null) },
  {
    key: "moved_out",
    header: "Moved out",
    cell: (row) => (row.aisle ? <PartList parts={row.aisle.moved_out} /> : null),
  },
  countColumn("fast_in_best", "Fast-moving in best locations"),
  countColumn("pick_groups_together", "Pick groups in the same aisle"),
  countColumn("occupied", "Occupied"),
  countColumn("empty", "Empty"),
  countColumn("empty_best", EMPTY_BEST_HEADER),
  {
    key: "fast_best_column",
    header: FAST_BEST_COLUMN_HEADER,
    align: "end",
    cell: (row) => <AverageCell field="fast_best_column" average={row.fast_best_column} />,
  },
];

/** The server's aisles in server order, then the total row. */
export function beforeAfterRows(view: BeforeAfterData): Row[] {
  const counts = (from: Record<CountField, BeforeAfterCount> & Record<AverageField, BeforeAfterAverage>) => ({
    fast_in_best: from.fast_in_best,
    pick_groups_together: from.pick_groups_together,
    occupied: from.occupied,
    empty: from.empty,
    empty_best: from.empty_best,
    fast_best_column: from.fast_best_column,
  });
  return [
    ...view.aisles.map((aisle) => ({ key: `aisle:${aisle.aisle}`, label: aisle.aisle, aisle, ...counts(aisle) })),
    { key: "total", label: "Total", aisle: null, ...counts(view.total) },
  ];
}

export function BeforeAfterView({ view }: { view: BeforeAfterData }) {
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5">
      <h1 className="type-page-title">Before/after</h1>
      {view.has_moves ? null : <p className="type-body text-ink-secondary">{NO_MOVES}</p>}
      <DataTable
        label="Before/after"
        columns={COLUMNS}
        rows={beforeAfterRows(view)}
        rowKey={(row) => row.key}
        className="bg-surface"
      />
    </div>
  );
}

export function BeforeAfterPage({ planId }: { planId: string }) {
  const beforeAfter = usePlanBeforeAfter(planId);
  if (beforeAfter.data) return <BeforeAfterView view={beforeAfter.data} />;
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5">
      {showsLoadError(beforeAfter.error) ? (
        <PlanLoadError message={beforeAfter.error.message} />
      ) : (
        <PlanOpening planId={planId} />
      )}
    </div>
  );
}
