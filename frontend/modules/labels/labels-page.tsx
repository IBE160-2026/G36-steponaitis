"use client";

// Location labels print view (Story 14.1, FR-48, NFR-9): an aisle picker, a paper preview of the
// chosen aisle's labels, and Print (the only primary button). A label is one (location, part) the
// plan stocks: the location code in large text and, on the same line, a QR code that encodes
// exactly the part number (decided 2026-11-28); the part number is not printed as text (decided
// 2026-12-02). Aisles and their labels render exactly
// in response order: the server owns membership, Walk Path order and part order, and the client
// never sorts, filters or parses codes (AD-3). The labels are a plan view: a confirmed command
// refetches them. Print fetches them again and calls `window.print()` only after the new response
// has been rendered (AD-17, lib/print, as the move list does), so the labels never miss another
// planner's latest save. Print is disabled while they are being fetched, after a failed refetch
// (its error shows above the stale paper, and nothing prints) and on an aisle without labels. In print media only the paper prints: the toolbar and the error are `print:hidden`, the
// paper drops its gutter and shadow, and each row of 3 labels avoids a page break; `@page` is in
// globals.css.

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { Button } from "@/components/common/button";
import { PlanLoadError, PlanOpening, showsLoadError } from "@/components/common/plan-status";
import { type AisleLabels, type Label, type LabelsView as LabelsData, usePlanLabels } from "@/lib/api/plans";
import {
  LABELS_AFTER_MOVES,
  LABELS_AISLE,
  LABELS_EMPTY_AISLE,
  LABELS_LOAD_FAILED,
  LABELS_PRINT_BUSY,
  labelsCountLine,
  labelsHeading,
  NO_LABELS_TO_PRINT,
  PRINT_LABEL,
} from "@/lib/copy";
import { usePrintAfterRender } from "@/lib/print";
import { parseLocationParams, planLabelsHref } from "@/lib/view-state/urls";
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

export type LabelsViewProps = {
  labels: LabelsData;
  /** The aisle on the paper; one of `labels.aisles`. */
  aisle: AisleLabels;
  onAisleChange?: (aisle: string) => void;
  /** Print: the page refetches and prints after the new labels are rendered (lib/print). */
  onPrint?: () => void;
  /** True while the labels are being fetched: the paper may be older than the plan, so Print waits. */
  fetching?: boolean;
  /** The error of the latest fetch (a failed refetch of labels still shown): shown above the paper. */
  error?: Error | null;
};

/** The print view: toolbar (Print, aisle picker, heading, count), any fetch error, then the paper. */
export function LabelsView({
  labels,
  aisle,
  onAisleChange,
  onPrint,
  fetching = false,
  error = null,
}: LabelsViewProps) {
  const failed = showsLoadError(error);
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
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="type-page-title">{labelsHeading(aisle.aisle)}</h1>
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
        </div>
      </div>
      {failed ? (
        <div data-labels-error className="print:hidden">
          <PlanLoadError message={error.message || LABELS_LOAD_FAILED} />
        </div>
      ) : null}
      <div
        data-paper
        className="mx-auto flex w-full max-w-[210mm] flex-col gap-[2mm] bg-print-paper p-[12mm] text-print-ink shadow-overlay print:max-w-none print:p-0 print:shadow-none"
      >
        {rows(aisle.labels).map((row) => (
          <div key={labelKey(row[0])} data-label-row className="grid break-inside-avoid grid-cols-3 gap-[2mm]">
            {row.map((label) => (
              // One line: the 20pt code, then the 22mm QR code (decided 2026-12-02). 26mm is the QR
              // code with 2mm above and below. The part number is not printed as text: only the QR
              // code gives it. The QR code's own quiet zone (about 3mm) is the space between the
              // two and to the right border, so only the left side is padded. A longer code is
              // set smaller (`labelCodePt`); one too wide even then ends with an ellipsis instead
              // of running under the QR code, in a line box tall enough for `truncate` not to cut
              // descenders.
              <div
                key={labelKey(label)}
                data-label={label.location.code}
                data-label-part={label.part}
                className="flex h-[26mm] items-center justify-center overflow-hidden border border-print-ink pl-[2mm]"
              >
                <span
                  data-label-code
                  className="min-w-0 truncate font-code text-[20pt] leading-tight font-bold tabular-nums"
                  style={
                    labelCodePt(label.location.code) === LABEL_CODE_PT
                      ? undefined
                      : { fontSize: `${labelCodePt(label.location.code)}pt` }
                  }
                >
                  {label.location.code}
                </span>
                <QrCode value={label.part} className="size-[22mm] shrink-0" />
              </div>
            ))}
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
  const { aisle: requested } = parseLocationParams(useSearchParams());
  const labels = usePlanLabels(planId);
  const { busy, print } = usePrintAfterRender(labels.refetch, labels.data ? labels.dataUpdatedAt : 0, LABELS_LOAD_FAILED);
  const aisle = labels.data ? chooseAisle(labels.data.aisles, requested) : undefined;
  const replaceWith = aisle !== undefined && aisle.aisle !== requested ? aisle.aisle : undefined;
  useEffect(() => {
    // A missing or unknown `?aisle=` names the aisle on the paper instead.
    if (replaceWith !== undefined) router.replace(planLabelsHref(planId, replaceWith), { scroll: false });
  }, [router, planId, replaceWith]);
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
  return (
    <LabelsView
      labels={labels.data}
      aisle={aisle}
      onAisleChange={(next) => router.replace(planLabelsHref(planId, next), { scroll: false })}
      onPrint={() => void print()}
      fetching={labels.isFetching || busy}
      error={labels.error}
    />
  );
}
