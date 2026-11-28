"use client";

// Pick groups table (FR-20, UX-DR29): every stored pick group in server order (most shared jobs
// first) with both parts, the shared jobs, each part's current location (and its other locations
// with stock under it) and whether the two share an aisle. Locations and same aisle come from the
// server (AD-3); the page never computes them and offers no sorts or filters. Each part number is a button that opens that part's panel (`?part=`, UX-DR24).

import { DataTable, type DataTableColumn } from "@/components/common/data-table";
import { Icon } from "@/components/common/icons";
import { usePanelPlanData, usePartPanel, WithPartPanel } from "@/components/common/part-panel";
import { PlanLoadError, PlanOpening, showsLoadError } from "@/components/common/plan-status";
import {
  type PickGroupPart,
  type PickGroupRow,
  type PickGroupsView as PickGroupsData,
  usePlanPickGroups,
} from "@/lib/api/plans";
import { formatNumber } from "@/lib/format";
import type { LocationParams } from "@/lib/view-state/urls";

/** The empty sentence, with the plan's minimum shared jobs from the server (never hard-coded). */
export function emptyMessage(minSharedJobs: number): string {
  return `No pick groups: no two parts share ${formatNumber(minSharedJobs)} or more jobs in the period.`;
}

/** "10 pick groups" (singular "1 pick group"). */
export function groupCountLine(count: number): string {
  return `${formatNumber(count)} ${count === 1 ? "pick group" : "pick groups"}`;
}

/** The page heading; the step in the plan navigation keeps its short name "Pick groups". */
export const PAGE_TITLE = "Overview of parts often picked together";

type OpenPart = (part: string, opener: HTMLElement | null) => void;

function PartCell({ part, onOpenPart }: { part: PickGroupPart; onOpenPart?: OpenPart }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <button
        type="button"
        data-open-part={part.part}
        onClick={(event) => onOpenPart?.(part.part, event.currentTarget)}
        className="self-start rounded-sm type-code-table text-ink underline underline-offset-2"
      >
        {part.part}
      </button>
      <span className="type-body text-ink">{part.description}</span>
    </div>
  );
}

/** "Other locations: A-01-02-01, B-03-01-02": a part's other locations with stock, in server order. */
export function otherLocationsLine(codes: readonly string[]): string {
  return `${codes.length === 1 ? "Other location" : "Other locations"}: ${codes.join(", ")}`;
}

/** The part's current location code, with its other stocked locations on a second line when it has any. */
function LocationCell({ part }: { part: PickGroupPart }) {
  if (part.current_location === null) {
    return <span className="text-ink-secondary">No current location</span>;
  }
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="type-code-table" data-current-location={part.current_location.code}>
        {part.current_location.code}
      </span>
      {part.other_locations.length > 0 ? (
        <span className="type-code-table text-ink-secondary" data-other-locations>
          {otherLocationsLine(part.other_locations.map((ref) => ref.code))}
        </span>
      ) : null}
    </div>
  );
}

export function pickGroupColumns(onOpenPart?: OpenPart): readonly DataTableColumn<PickGroupRow>[] {
  return [
    { key: "part_a", header: "Part A", cell: (row) => <PartCell part={row.part_a} onOpenPart={onOpenPart} /> },
    { key: "part_b", header: "Part B", cell: (row) => <PartCell part={row.part_b} onOpenPart={onOpenPart} /> },
    { key: "shared_jobs", header: "Shared jobs", align: "end", cell: (row) => formatNumber(row.shared_jobs) },
    {
      key: "location_a",
      header: "Location of part A",
      cell: (row) => <LocationCell part={row.part_a} />,
    },
    {
      key: "location_b",
      header: "Location of part B",
      cell: (row) => <LocationCell part={row.part_b} />,
    },
    {
      key: "same_aisle",
      header: "Same aisle",
      cell: (row) =>
        row.same_aisle ? (
          <span className="inline-flex items-center gap-1 text-ink" data-same-aisle="true">
            <Icon name="link" size={14} />
            Same aisle
          </span>
        ) : (
          <span className="text-ink-secondary" data-same-aisle="false">
            Different aisles
          </span>
        ),
    },
  ];
}

export const COLUMNS = pickGroupColumns();

export function PickGroupsView({ view, onOpenPart }: { view: PickGroupsData; onOpenPart?: OpenPart }) {
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5">
      <h1 className="type-page-title">{PAGE_TITLE}</h1>
      {view.pick_groups.length === 0 ? (
        <p className="type-body text-ink-secondary">{emptyMessage(view.min_shared_jobs)}</p>
      ) : (
        <>
          <p className="type-body text-ink-secondary">{groupCountLine(view.pick_groups.length)}</p>
          <DataTable
            label="Pick groups"
            columns={onOpenPart ? pickGroupColumns(onOpenPart) : COLUMNS}
            rows={view.pick_groups}
            rowKey={(row) => `${row.part_a.part}\u0000${row.part_b.part}`}
            className="bg-surface"
          />
        </>
      )}
    </div>
  );
}

export function PickGroupsPage({ planId }: { planId: string; params?: LocationParams }) {
  const pickGroups = usePlanPickGroups(planId);
  const panel = usePartPanel(planId, "pick-groups");
  const data = usePanelPlanData(planId, pickGroups, panel.part);
  if (data) {
    return (
      <WithPartPanel
        planId={planId}
        part={panel.part}
        detail={data.detail}
        detailError={data.detailError}
        onClose={panel.close}
      >
        <PickGroupsView view={data.view} onOpenPart={panel.open} />
      </WithPartPanel>
    );
  }
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5">
      {showsLoadError(pickGroups.error) ? (
        <PlanLoadError message={pickGroups.error.message} />
      ) : (
        <PlanOpening planId={planId} />
      )}
    </div>
  );
}
