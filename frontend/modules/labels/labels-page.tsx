"use client";

// Labels print view (Story 14.1, FR-48, NFR-9): Print (the only primary button), the Label type
// menu, an aisle picker and a paper preview of the chosen aisle's labels. A label is one
// (location, part) the plan stocks, and the Label type menu chooses how it is drawn (decided
// 2026-12-02; `?type=`, a view choice that never changes the plan):
// - a location label: the location code in large text and, on the same line, a QR code that
//   encodes exactly the part number (decided 2026-11-28); the part number is not printed as text;
// - a part label: the part's description in bold on top, the part number slightly smaller under
//   it, and the same QR code at the bottom.
// Both types show the same labels in the same order. Aisles and their labels render exactly
// in response order: the server owns membership, Walk Path order and part order, and the client
// never sorts, filters or parses codes (AD-3). The labels are a plan view: a confirmed command
// refetches them. Print fetches them again and calls `window.print()` only after the new response
// has been rendered (AD-17, lib/print, as the move list does), so the labels never miss another
// planner's latest save. Print is disabled while they are being fetched, after a failed refetch
// (its error shows above the stale paper, and nothing prints) and on an aisle without labels. In print media only the paper prints: the toolbar and the error are `print:hidden`, the
// paper drops its gutter and shadow, and each row of 3 labels avoids a page break; `@page` is in
// globals.css.
// The toolbar's search field (FR-15, as on Parts) finds a part or a location: a result shows the
// first aisle, in server order, that has a label of it, outlines those labels and scrolls to the
// first. Labels are matched by exact part number or location code, never parsed (AD-3). A part
// that is not stocked, or a location that holds no part, has no label, and the page says so.

import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";

import { Button } from "@/components/common/button";
import { PlanLoadError, PlanOpening, showsLoadError } from "@/components/common/plan-status";
import { SearchField } from "@/components/common/search-field";
import { type AisleLabels, type Label, type LabelsView as LabelsData, usePlanLabels } from "@/lib/api/plans";
import {
  LABELS_AFTER_MOVES,
  LABELS_AISLE,
  LABELS_EMPTY_AISLE,
  LABELS_LOAD_FAILED,
  LABELS_PRINT_BUSY,
  labelsCountLine,
  labelsFoundLine,
  labelsHeading,
  type LabelTarget,
  NO_LABELS_TO_PRINT,
  noLabelLine,
  PRINT_LABEL,
} from "@/lib/copy";
import { usePrintAfterRender } from "@/lib/print";
import { cn } from "@/lib/utils";
import { type LabelType, parseLabelType, parseLocationParams, planLabelsHref } from "@/lib/view-state/urls";
import { LabelTypeMenu } from "@/modules/labels/label-type-menu";
import { QrCode } from "@/modules/labels/qr-code";

/** The aisle picker's id: the page has one picker. */
const PICKER_ID = "labels-aisle";

/** Labels per printed row. */
export const LABELS_PER_ROW = 3;

/** The code's size in points when it fits: a code of up to `LABEL_CODE_FIT` characters. */
export const LABEL_CODE_PT = 20;

/** The longest code, in characters, that fits left of the QR code at `LABEL_CODE_PT`. */
export const LABEL_CODE_FIT = 10;

/** The smallest size a long code is set in; a code too long even for this ends with an ellipsis. */
export const LABEL_CODE_MIN_PT = 8;

/**
 * The size, in points, a label's code is set in: `LABEL_CODE_PT`, and for a code longer than
 * `LABEL_CODE_FIT` characters proportionally smaller, so that it still fits whole on the line
 * left of the QR code. Only the length is read; the code is never parsed (AD-3).
 */
export function labelCodePt(code: string): number {
  if (code.length <= LABEL_CODE_FIT) return LABEL_CODE_PT;
  const fitted = Math.floor((LABEL_CODE_PT * LABEL_CODE_FIT * 100) / code.length) / 100;
  return Math.max(LABEL_CODE_MIN_PT, fitted);
}

/** The aisle to show: `requested` when the server lists it, else the first server aisle. */
export function chooseAisle(aisles: readonly AisleLabels[], requested: string | undefined): AisleLabels | undefined {
  return aisles.find((aisle) => aisle.aisle === requested) ?? aisles[0];
}

/** True when `label` is a label of the searched part or location (exact match, AD-3). */
export function isLabelOf(label: Label, target: LabelTarget): boolean {
  return target.kind === "part" ? label.part === target.value : label.location.code === target.value;
}

/** The first aisle, in server order, with a label of `target`; undefined when it has no label. */
export function aisleWithLabelOf(aisles: readonly AisleLabels[], target: LabelTarget): AisleLabels | undefined {
  return aisles.find((aisle) => aisle.labels.some((label) => isLabelOf(label, target)));
}

/** A search result chosen on the Labels page; a new object each time, so choosing again scrolls again. */
export type FoundLabel = { target: LabelTarget };

/** A label's React key: a (location, part) pair is one label. */
function labelKey(label: Label): string {
  return JSON.stringify([label.location.code, label.part]);
}

/** The labels in rows of `LABELS_PER_ROW`, in response order. */
function rows<T>(items: readonly T[]): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += LABELS_PER_ROW) {
    result.push(items.slice(start, start + LABELS_PER_ROW));
  }
  return result;
}

/** A found label on screen: outlined and tinted; neither prints. */
const FOUND = "bg-selected-tint outline-3 outline-offset-2 outline-accent print:bg-transparent print:outline-none";

/**
 * A location label: one line with the 20pt code, then the 22mm QR code (decided 2026-12-02). 26mm
 * is the QR code with 2mm above and below. The part number is not printed as text: only the QR
 * code gives it. The QR code's own quiet zone (about 3mm) is the space between the two and to the
 * right border, so only the left side is padded. A longer code is set smaller (`labelCodePt`);
 * one too wide even then ends with an ellipsis instead of running under the QR code, in a line box
 * tall enough for `truncate` not to cut descenders.
 */
function LocationLabel({ label, found }: { label: Label; found: boolean }) {
  const pt = labelCodePt(label.location.code);
  return (
    <div
      data-label={label.location.code}
      data-label-part={label.part}
      data-label-found={found || undefined}
      className={cn("flex h-[26mm] items-center justify-center overflow-hidden border border-print-ink pl-[2mm]", found && FOUND)}
    >
      <span
        data-label-code
        className="min-w-0 truncate font-code text-[20pt] leading-tight font-bold tabular-nums"
        style={pt === LABEL_CODE_PT ? undefined : { fontSize: `${pt}pt` }}
      >
        {label.location.code}
      </span>
      <QrCode value={label.part} className="size-[22mm] shrink-0" />
    </div>
  );
}

/**
 * A part label (decided 2026-12-02): the part's description in 13pt bold on top (at most two
 * lines; a longer one ends with an ellipsis), the part number in 11pt under it, and the 22mm QR
 * code of the part number at the bottom. 42mm holds the three with 1.5mm above and below. A part
 * without a description gets no description line. The location is not printed.
 */
function PartLabel({ label, found }: { label: Label; found: boolean }) {
  return (
    <div
      data-label={label.location.code}
      data-label-part={label.part}
      data-label-found={found || undefined}
      className={cn(
        "flex h-[42mm] flex-col items-center overflow-hidden border border-print-ink px-[2mm] py-[1.5mm] text-center",
        found && FOUND,
      )}
    >
      {label.description ? (
        <span data-label-description className="line-clamp-2 w-full shrink-0 font-code text-[13pt] leading-[1.15] font-bold">
          {label.description}
        </span>
      ) : null}
      <span
        data-label-part-number
        className="max-w-full shrink-0 truncate font-code text-[11pt] leading-tight tabular-nums"
      >
        {label.part}
      </span>
      <QrCode value={label.part} className="mt-auto size-[22mm] shrink-0" />
    </div>
  );
}

/** Scrolls the first found label into view once it is on the paper, and again for each new choice. */
function ScrollToFound({ found, aisle }: { found: FoundLabel; aisle: string }) {
  useEffect(() => {
    document
      .querySelector("[data-paper] [data-label-found]")
      ?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [found, aisle]);
  return null;
}

export type LabelsViewProps = {
  labels: LabelsData;
  /** The aisle on the paper; one of `labels.aisles`. */
  aisle: AisleLabels;
  onAisleChange?: (aisle: string) => void;
  /** How the labels are drawn: location labels (the default) or part labels. */
  type?: LabelType;
  onTypeChange?: (type: LabelType) => void;
  /** Print: the page refetches and prints after the new labels are rendered (lib/print). */
  onPrint?: () => void;
  /** True while the labels are being fetched: the paper may be older than the plan, so Print waits. */
  fetching?: boolean;
  /** The error of the latest fetch (a failed refetch of labels still shown): shown above the paper. */
  error?: Error | null;
  /** The toolbar's search field. */
  search?: ReactNode;
  /** The part or location last chosen in the search: its labels in this aisle are outlined. */
  found?: FoundLabel | null;
};

/** The print view: toolbar (Print, Label type, aisle picker, heading, count), any fetch error, then the paper. */
export function LabelsView({
  labels,
  aisle,
  onAisleChange,
  type = "location",
  onTypeChange,
  onPrint,
  fetching = false,
  error = null,
  search,
  found = null,
}: LabelsViewProps) {
  const failed = showsLoadError(error);
  const target = found?.target;
  const foundCount = target ? aisle.labels.filter((label) => isLabelOf(label, target)).length : 0;
  const foundLine = !target
    ? null
    : foundCount > 0
      ? labelsFoundLine(target, foundCount, aisle.aisle)
      : aisleWithLabelOf(labels.aisles, target)
        ? null // On its way to the aisle that has the label.
        : noLabelLine(target);

  const disabledReason = fetching
    ? LABELS_PRINT_BUSY
    : failed
      ? LABELS_LOAD_FAILED
      : aisle.labels.length === 0
        ? NO_LABELS_TO_PRINT
        : undefined;
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5 print:p-0">
      <div data-labels-toolbar className="flex flex-col gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" disabledReason={disabledReason} aria-busy={fetching || undefined} onClick={onPrint}>
            {PRINT_LABEL}
          </Button>
          <LabelTypeMenu type={type} onTypeChange={onTypeChange} />
          <div className="flex items-center gap-2">
            <label htmlFor={PICKER_ID} className="type-body text-ink">
              {LABELS_AISLE}
            </label>
            <select
              id={PICKER_ID}
              data-labels-aisle
              value={aisle.aisle}
              onChange={(event) => onAisleChange?.(event.target.value)}
              className="h-control-sm rounded-sm border border-border bg-surface px-2 type-body text-ink"
            >
              {labels.aisles.map((option) => (
                <option key={option.aisle} value={option.aisle}>
                  {option.aisle}
                </option>
              ))}
            </select>
          </div>
          {search ? <div className="flex w-full justify-end sm:ml-auto sm:w-auto sm:min-w-[280px] sm:flex-1">{search}</div> : null}
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="type-page-title">{labelsHeading(aisle.aisle, type)}</h1>
          <p data-labels-count className="type-body text-ink-secondary">
            {labelsCountLine(aisle.labels.length)}
          </p>
          {aisle.labels.length === 0 && (
            <p data-labels-empty className="type-body text-ink">
              {LABELS_EMPTY_AISLE}
            </p>
          )}
          <p data-labels-note className="type-body text-ink-secondary">
            {LABELS_AFTER_MOVES}
          </p>
          <p data-labels-found role="status" className="type-body text-ink empty:hidden">
            {foundLine}
          </p>
          {found && foundCount > 0 ? <ScrollToFound found={found} aisle={aisle.aisle} /> : null}
        </div>
      </div>
      {failed ? (
        <div data-labels-error className="print:hidden">
          <PlanLoadError message={error.message || LABELS_LOAD_FAILED} />
        </div>
      ) : null}
      <div
        data-paper
        data-label-type={type}
        className="mx-auto flex w-full max-w-[210mm] flex-col gap-[2mm] bg-print-paper p-[12mm] text-print-ink shadow-overlay print:max-w-none print:p-0 print:shadow-none"
      >
        {rows(aisle.labels).map((row) => (
          <div key={labelKey(row[0])} data-label-row className="grid break-inside-avoid grid-cols-3 gap-[2mm]">
            {row.map((label) => {
              const isFound = target !== undefined && isLabelOf(label, target);
              return type === "part" ? (
                <PartLabel key={labelKey(label)} label={label} found={isFound} />
              ) : (
                <LocationLabel key={labelKey(label)} label={label} found={isFound} />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A failed labels fetch: the message, and no paper. */
export function LabelsLoadFailed({ error }: { error: Error }) {
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5">
      <PlanLoadError message={error.message || LABELS_LOAD_FAILED} />
    </div>
  );
}

export function LabelsPage({ planId }: { planId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { aisle: requested } = parseLocationParams(searchParams);
  const type = parseLabelType(searchParams);
  const labels = usePlanLabels(planId);
  const [found, setFound] = useState<FoundLabel | null>(null);
  const { busy, print } = usePrintAfterRender(labels.refetch, labels.data ? labels.dataUpdatedAt : 0, LABELS_LOAD_FAILED);
  const aisle = labels.data ? chooseAisle(labels.data.aisles, requested) : undefined;
  const replaceWith = aisle !== undefined && aisle.aisle !== requested ? aisle.aisle : undefined;
  useEffect(() => {
    // A missing or unknown `?aisle=` names the aisle on the paper instead.
    if (replaceWith !== undefined) router.replace(planLabelsHref(planId, replaceWith, type), { scroll: false });
  }, [router, planId, replaceWith, type]);
  if (!labels.data) {
    // A deleted plan (`plan_not_found`) stays on the opening text: the shared query hook handles it.
    if (showsLoadError(labels.error)) return <LabelsLoadFailed error={labels.error} />;
    return (
      <div className="flex flex-col gap-4 px-page-gutter py-5">
        <PlanOpening planId={planId} />
      </div>
    );
  }
  // An import always has locations; an answer without aisles is a failed load, not an empty paper.
  if (aisle === undefined) return <LabelsLoadFailed error={new Error(LABELS_LOAD_FAILED)} />;
  const aisles = labels.data.aisles;
  function show(target: LabelTarget) {
    setFound({ target });
    const next = aisleWithLabelOf(aisles, target);
    if (next && next.aisle !== aisle?.aisle) router.replace(planLabelsHref(planId, next.aisle, type), { scroll: false });
  }
  return (
    <LabelsView
      labels={labels.data}
      aisle={aisle}
      search={
        <SearchField
          planId={planId}
          onOpenPart={(part) => show({ kind: "part", value: part })}
          onChooseLocation={(location) => show({ kind: "location", value: location.code })}
        />
      }
      found={found}
      onAisleChange={(next) => {
        setFound(null);
        router.replace(planLabelsHref(planId, next, type), { scroll: false });
      }}
      type={type}
      onTypeChange={(next) => router.replace(planLabelsHref(planId, aisle.aisle, next), { scroll: false })}
      onPrint={() => void print()}
      fetching={labels.isFetching || busy}
      error={labels.error}
    />
  );
}
