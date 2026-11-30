"use client";

// The Best locations step's marks panel (FR-21, FR-22, Story 3.4; shared by the table and the
// marking wall in Story 10.7): the "N best · M empty" counts (a polite live region) and **Reset**
// (the chosen aisle, or every aisle). The single marks are not listed: the wall and the table show
// which locations are best. Counts come only from the server; this panel never computes them.

import { useId } from "react";

import { bestCountsLine } from "./marks";
import { ResetMarks, type ResetMarksProps } from "./reset-marks";

export const NO_MARKS = "No best locations yet. The tool never guesses: mark a whole aisle, a level or single locations.";

export function MarksPanel({
  best,
  emptyBest,
  aisle,
  aisleReason,
  disabledReason,
  onReset,
}: ResetMarksProps & {
  /** The server's count of empty best locations (`best` is its count of best locations). */
  emptyBest: number;
}) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-2 lg:col-start-2 lg:row-start-1 lg:self-start">
      <h2 id={heading} className="type-section-title">
        Marks
      </h2>
      <p className="type-body text-ink" aria-live="polite" data-testid="best-counts">
        {bestCountsLine(best, emptyBest)}
      </p>
      {best === 0 && <p className="type-body text-ink-secondary">{NO_MARKS}</p>}
      <ResetMarks
        best={best}
        aisle={aisle}
        aisleReason={aisleReason}
        disabledReason={disabledReason}
        onReset={onReset}
      />
    </section>
  );
}
