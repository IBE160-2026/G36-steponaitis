"use client";

// Print after a fresh fetch (AD-17, FR-38, FR-48): the flow behind Print on the move list and on
// the location labels. Print fetches the view again and calls `window.print()` only once the new
// response has been rendered, so a printout never shows a plan older than the server's, e.g.
// without another planner's latest save.

import { useEffect, useState } from "react";

/** What a print refetch resolves to (a TanStack Query observer result). */
export type PrintRefetchResult = { isSuccess: boolean; dataUpdatedAt: number; error: Error | null };

/**
 * The print flow without React: `request` refetches the view and, when that succeeded, waits for
 * a render of data at least that fresh; `committed` is called after every commit with the rendered
 * data's `dataUpdatedAt` and prints once when the awaited data is on screen. A failed refetch
 * never prints (`failedMessage` words a failure that has no error of its own). Ordinary refetches
 * (a command, window focus) never print: nothing awaits them.
 */
export function createPrintFlow(print: () => void, failedMessage: string) {
  let awaitedAt: number | null = null;
  return {
    /** Refetches for a print; resolves the refetch error, or null when a print now awaits the render. */
    async request(refetch: () => Promise<PrintRefetchResult>): Promise<Error | null> {
      awaitedAt = null;
      const result = await refetch();
      if (!result.isSuccess) return result.error ?? new Error(failedMessage);
      awaitedAt = result.dataUpdatedAt;
      return null;
    },
    /** After a commit that rendered data updated at `renderedAt`: print (with `printNow`) if a print awaits it. */
    committed(renderedAt: number, printNow: () => void = print): void {
      if (awaitedAt === null || renderedAt < awaitedAt) return;
      awaitedAt = null;
      printNow();
    },
  };
}

/**
 * `print()` refetches with `refetch` and prints after the render that shows the new data;
 * `renderedAt` is the `dataUpdatedAt` of the data on screen (0 while none is shown). `busy` is
 * true from the click until the refetch has settled. `onPrint` (default `window.print()`) is what
 * printing does; the one of the render that shows the new data is called, so it can look at it.
 */
export function usePrintAfterRender(
  refetch: () => Promise<PrintRefetchResult>,
  renderedAt: number,
  failedMessage: string,
  onPrint?: () => void,
) {
  const [flow] = useState(() => createPrintFlow(() => window.print(), failedMessage));
  const [busy, setBusy] = useState(false);
  // Bumped when a print refetch settles, so the effect below runs after that render commits too.
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    flow.committed(renderedAt, onPrint);
  }, [flow, renderedAt, settled, onPrint]);
  async function print() {
    if (busy) return;
    setBusy(true);
    await flow.request(refetch);
    setBusy(false);
    setSettled((count) => count + 1);
  }
  return { busy, print };
}
