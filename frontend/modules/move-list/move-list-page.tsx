"use client";

// Move list print view (Story 8.3, FR-38, UX-DR52, AD-17): a paper preview of the server's move
// list with Print (the only primary button) and "Back to Recommendations". Rounds and lines render
// exactly in response order; the client never sorts, filters, counts or marks swaps (AD-3). The
// view is fetched on mount and the paper shows only once that response has arrived. Print fetches
// the view again and calls `window.print()` only after the new response has been rendered
// (lib/print), so every printout carries a fresh generated time. In print media (Story 8.4, NFR-9) only the paper
// prints: the actions and any error are `print:hidden`, the paper drops its gutter and shadow, and
// bands keep at least two lines with them (RoundBody); `@page` (A4 portrait, page numbers) is in
// globals.css. Firefox draws no `@page` margin boxes: there its own print footer numbers the pages.

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button, buttonClassName } from "@/components/common/button";
import { PlanLoadError, PlanOpening, showsLoadError } from "@/components/common/plan-status";
import { type MoveListLine, type MoveListRound, type MoveListView as MoveListData, usePlanMoveList } from "@/lib/api/plans";
import {
  BACK_TO_RECOMMENDATIONS,
  MOVE_LIST_COLUMNS,
  MOVE_LIST_LOAD_FAILED,
  MOVE_LIST_TITLE,
  moveListDataLine,
  moveListGeneratedLine,
  moveListTitle,
  NO_MOVES_TO_PRINT,
  PRINT_BUSY,
  PRINT_LABEL,
  roundBandNote,
  roundBandTag,
  ruleCellText,
  SWAP_FOOTNOTE,
  swapLocationsText,
  TICK_HEAD,
  TICK_HEAD_SR,
  WALK_PATH_FOOTNOTE,
} from "@/lib/copy";
import { formatNumber } from "@/lib/format";
import { usePrintAfterRender } from "@/lib/print";
import { planStepHref } from "@/lib/view-state/urls";

/** Tick box plus the named columns. */
const COLUMN_COUNT = MOVE_LIST_COLUMNS.length + 1;

// ---------------------------------------------------------------------------------------------
// The paper.

function RuleCell({ line }: { line: MoveListLine }) {
  const swap = swapLocationsText(line);
  return (
    <>
      <span className="whitespace-nowrap">{ruleCellText(line)}</span>
      {swap === null ? null : (
        <span data-swap-locations className="block type-print-code whitespace-nowrap">
          {swap}
        </span>
      )}
    </>
  );
}

/** Lines that stay on the band's page: the band never ends a page alone or with a single line. */
const BAND_KEEPS = 2;

function LineRow({ line, keepsNext }: { line: MoveListLine; keepsNext: boolean }) {
  return (
    <tr
      data-move-line={line.move_number}
      className={`break-inside-avoid border-b border-print-ink${keepsNext ? " break-after-avoid" : ""}`}
    >
      <td className="px-2 py-2 align-top">
        <span aria-hidden="true" className="inline-block size-[14px] border-[1.5px] border-print-ink" />
      </td>
      <td className="px-2 py-2 align-top tabular-nums">{formatNumber(line.round)}</td>
      <td className="px-2 py-2 align-top type-print-code">{line.part}</td>
      <td className="px-2 py-2 align-top">{line.description}</td>
      <td className="px-2 py-2 align-top type-print-code whitespace-nowrap">{line.from_location}</td>
      <td className="px-2 py-2 align-top type-print-code whitespace-nowrap">{line.to_location}</td>
      <td className="px-2 py-2 align-top">
        <RuleCell line={line} />
      </td>
      <td className="min-w-24 px-2 py-2" />
    </tr>
  );
}

/**
 * One round: the band and its first two lines in an unbreakable body, the rest in a second body.
 * Firefox ignores `break-after: avoid` between table rows but keeps a `break-inside: avoid` body
 * whole, so the band never ends a page alone or with one line there; Chromium honours both rules
 * (WebKit unverified: Playwright cannot print it to PDF). Keep the two bodies: the band's
 * `scope="rowgroup"` then covers only its own body (the Round column still names every line's
 * round), and merging them again brings the Firefox break back.
 */
function RoundBody({ round }: { round: MoveListRound }) {
  const kept = round.lines.slice(0, BAND_KEEPS);
  const rest = round.lines.slice(BAND_KEEPS);
  return (
    <>
      <tbody data-round={round.round} className="break-inside-avoid">
        <tr data-round-band className="break-inside-avoid break-after-avoid border-y-2 border-print-ink">
          <th scope="rowgroup" colSpan={COLUMN_COUNT} className="px-2 py-2 text-left font-normal">
            <span className="mr-3 inline-block border-[1.5px] border-print-ink px-1.5 py-0.5 type-print-round">
              {roundBandTag(round.round)}
            </span>
            <span className="type-print-body">{roundBandNote(round)}</span>
          </th>
        </tr>
        {kept.map((line, index) => (
          // Each kept line stays with the next kept one (the rule Chromium honours).
          <LineRow key={line.move_number} line={line} keepsNext={index < kept.length - 1} />
        ))}
      </tbody>
      {rest.length > 0 && (
        <tbody data-round-rest={round.round}>
          {rest.map((line) => (
            <LineRow key={line.move_number} line={line} keepsNext={false} />
          ))}
        </tbody>
      )}
    </>
  );
}

function Paper({ view }: { view: MoveListData }) {
  const { header } = view;
  const hasSwap = view.rounds.some((round) => round.lines.some((line) => line.swap !== null));
  return (
    <div data-paper className="mx-auto w-full max-w-[210mm] bg-print-paper px-8 py-8 text-print-ink shadow-overlay print:max-w-none print:p-0 print:shadow-none">
      <table aria-label={moveListTitle(header.name)} className="w-full border-collapse type-print-body text-print-ink">
        <thead>
          <tr>
            <td colSpan={COLUMN_COUNT} className="pb-4">
              <h1 data-move-list-title className="font-code text-[14pt] leading-tight font-bold">
                {moveListTitle(header.name)}
              </h1>
              <p data-move-list-data>{moveListDataLine(header)}</p>
              <p data-move-list-generated className="font-bold">
                {moveListGeneratedLine(header.generated_at)}
              </p>
            </td>
          </tr>
          <tr className="border-b-2 border-print-ink">
            <th scope="col" className="w-8 px-2 py-1 text-left">
              <span aria-hidden="true">{TICK_HEAD}</span>
              <span className="sr-only">{TICK_HEAD_SR}</span>
            </th>
            {MOVE_LIST_COLUMNS.map((column) => (
              <th key={column} scope="col" className="px-2 py-1 text-left font-bold">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        {view.rounds.map((round) => (
          <RoundBody key={round.round} round={round} />
        ))}
      </table>
      <div className="mt-4 flex flex-col gap-1 type-print-body">
        <p data-footnote="walk-path">{WALK_PATH_FOOTNOTE}</p>
        {hasSwap ? <p data-footnote="swap">{SWAP_FOOTNOTE}</p> : null}
      </div>
    </div>
  );
}

export type MoveListViewProps = {
  planId: string;
  view: MoveListData;
  onPrint?: () => void;
  /** A print refetch is running: Print is disabled with its reason. */
  printing?: boolean;
  /** The error of the latest fetch (e.g. a failed print refetch), shown above the paper. */
  error?: Error | null;
};

/** The print view: actions, any fetch error, then the paper or the empty state. */
export function MoveListView({ planId, view, onPrint, printing = false, error = null }: MoveListViewProps) {
  const empty = view.rounds.length === 0;
  const disabledReason = empty ? NO_MOVES_TO_PRINT : printing ? PRINT_BUSY : undefined;
  // The tab title is the paper's title: Firefox prints it in its own page header (with the URL
  // and date, which a page cannot turn off), and browsers offer it as the "Save to PDF" name.
  const title = moveListTitle(view.header.name);
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5 print:p-0">
      <div data-move-list-actions className="flex flex-wrap items-center gap-3 print:hidden">
        <Button variant="primary" disabledReason={disabledReason} aria-busy={printing || undefined} onClick={onPrint}>
          {PRINT_LABEL}
        </Button>
        <Link href={planStepHref(planId, "recommendations")} className={buttonClassName("secondary")}>
          {BACK_TO_RECOMMENDATIONS}
        </Link>
      </div>
      {showsLoadError(error) ? (
        <div data-move-list-error className="print:hidden">
          <PlanLoadError message={error.message} />
        </div>
      ) : null}
      {empty ? (
        <section className="flex flex-col gap-2">
          <h1 className="type-page-title">{MOVE_LIST_TITLE}</h1>
          <p data-move-list-empty className="type-body text-ink-secondary print:text-print-ink">
            {NO_MOVES_TO_PRINT}
          </p>
        </section>
      ) : (
        <Paper view={view} />
      )}
    </div>
  );
}

export function MoveListPage({ planId }: { planId: string }) {
  const moveList = usePlanMoveList(planId);
  // The cached view's age when the page mounted: the paper waits for a newer one (AD-17).
  const [mountedAt] = useState(moveList.dataUpdatedAt);
  // Likewise a cached error from an earlier visit is not shown while the mount fetch runs.
  const [errorMountedAt] = useState(moveList.errorUpdatedAt);
  const loadError = moveList.errorUpdatedAt > errorMountedAt ? moveList.error : null;
  const fresh = moveList.isFetchedAfterMount && moveList.data !== undefined && moveList.dataUpdatedAt > mountedAt;
  const { busy, print } = usePrintAfterRender(moveList.refetch, fresh ? moveList.dataUpdatedAt : 0, MOVE_LIST_LOAD_FAILED);
  if (fresh && moveList.data) {
    return (
      <MoveListView
        planId={planId}
        view={moveList.data}
        onPrint={() => void print()}
        printing={busy}
        error={moveList.error}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5">
      {showsLoadError(loadError) ? (
        <PlanLoadError message={loadError.message} />
      ) : (
        <PlanOpening planId={planId} />
      )}
    </div>
  );
}
