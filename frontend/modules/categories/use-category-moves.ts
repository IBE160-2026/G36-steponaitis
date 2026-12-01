"use client";

// Category moves (FR-52): the state and commands behind Move parts to categories. Pressing the
// button fetches the server's list once and keeps it as made; Apply sends `move_to_categories`,
// Cancel of an applied row sends `cancel_category_moves`, and Skip (and Cancel of a skipped row)
// only changes the list. Nothing shows as applied before the server confirms it (AD-12); a
// rejected command leaves the rows as they were and the command flow toasts the server's reason.
// Rows that wait for each other go in one command: Apply takes along the open rows a row waits
// for, Cancel the applied rows that followed it (`applyWith`, `cancelWith`).

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { showToast, type ToastOptions } from "@/components/common/toast";
import { ApiError } from "@/lib/api/errors";
import type { CommandEvent } from "@/lib/api/plans";
import { isSessionExpired } from "@/lib/api/query-errors";
import { usePlanCommands } from "@/lib/commands";
import { outdatedCount } from "@/lib/commands/outdated";
import { sendUndo } from "@/lib/commands/undo";
import {
  CATEGORY_MOVES_LOAD_FAILED,
  categoryMovesAnnouncement,
  categoryMovesCancelledToast,
  categoryMovesToast,
  UNDO_ACTION,
} from "@/lib/copy";

import { type CategoryCheck, fetchCategoryMoves, planCategoryCheckKey } from "./api";
import {
  afterSaving,
  applyMovesCommand,
  applyWith,
  cancelMovesCommand,
  cancelWith,
  listedMoves,
  type ListedMove,
  type MovesList,
  newMovesList,
  wireMoves,
  withDecisions,
  withSaving,
} from "./category-moves";

type Notify = (message: string, options?: ToastOptions) => void;

function findEvent<T extends CommandEvent["type"]>(events: readonly CommandEvent[], type: T) {
  return events.find((event): event is Extract<CommandEvent, { type: T }> => event.type === type);
}

function parts(rows: readonly ListedMove[]): string[] {
  return rows.map((row) => row.part);
}

export type CategoryMoves = {
  /** The list as made, with the planner's decisions; null until the button is pressed. */
  list: MovesList | null;
  making: boolean;
  /** Said politely after a list is made. */
  announcement: string;
  /** "Saving the last change…" while a command is unconfirmed. */
  savingReason: string | undefined;
  make: () => Promise<void>;
  apply: (rows: readonly ListedMove[]) => Promise<void>;
  skip: (rows: readonly ListedMove[]) => void;
  cancel: (rows: readonly ListedMove[]) => Promise<void>;
  close: () => void;
};

export function useCategoryMoves(planId: string, notify: Notify = showToast): CategoryMoves {
  const queryClient = useQueryClient();
  const { sendWithEvents, disabledReason } = usePlanCommands(planId);
  const [list, setList] = useState<MovesList | null>(null);
  const [making, setMaking] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  // The list as it is now, for the actions: they are stable, so the list's rows are not redrawn.
  const latest = useRef(list);
  useEffect(() => {
    latest.current = list;
  }, [list]);
  /** The rows the actions were given, with their state now; `rows` when the list cannot be read. */
  const withTheirRows = useCallback(
    (rows: readonly ListedMove[], together: typeof applyWith): readonly ListedMove[] => {
      const check = queryClient.getQueryData<CategoryCheck>(planCategoryCheckKey(planId));
      return latest.current && check ? together(listedMoves(latest.current, check), rows) : rows;
    },
    [queryClient, planId],
  );

  const make = useCallback(async () => {
    setMaking(true);
    try {
      // The check is read again with the list: the rows' states are judged against it.
      const [view] = await Promise.all([
        fetchCategoryMoves(queryClient, planId),
        queryClient.refetchQueries({ queryKey: planCategoryCheckKey(planId) }),
      ]);
      setList(newMovesList(view));
      setAnnouncement(categoryMovesAnnouncement(view.moves.length, view.stays.length));
    } catch (error) {
      // A deleted plan and an ended session are the app's query error hook's to handle.
      const handled = error instanceof ApiError && (error.code === "plan_not_found" || isSessionExpired(error));
      if (!handled) notify(CATEGORY_MOVES_LOAD_FAILED);
    } finally {
      setMaking(false);
    }
  }, [queryClient, planId, notify]);

  const apply = useCallback(
    async (rows: readonly ListedMove[]) => {
      const open = withTheirRows(rows, applyWith).filter((row) => row.status === "open");
      if (open.length === 0) return;
      setList((current) => current && withSaving(current, open));
      const result = await sendWithEvents(applyMovesCommand(open));
      const confirmed = result.outcome === "confirmed";
      setList(
        (current) => current && afterSaving(current, confirmed ? { parts: parts(open), decision: "applied" } : undefined),
      );
      const done = findEvent(result.events, "category_moves_done");
      if (!confirmed || !done) return;
      const message = categoryMovesToast(wireMoves(open), done.round, outdatedCount(result.events));
      // One move offers Undo (it is the last step); several are taken back with Cancel all.
      const undo = () => void sendUndo(sendWithEvents, done.last_move_number, notify);
      notify(message, open.length === 1 ? { action: { label: UNDO_ACTION, onClick: undo } } : undefined);
    },
    [sendWithEvents, notify, withTheirRows],
  );

  const skip = useCallback((rows: readonly ListedMove[]) => {
    const open = rows.filter((row) => row.status === "open");
    setList((current) => current && { ...current, decisions: withDecisions(current.decisions, parts(open), "skipped") });
  }, []);

  const cancel = useCallback(
    async (given: readonly ListedMove[]) => {
      const rows = withTheirRows(given, cancelWith);
      const applied = rows.filter((row) => row.status === "applied");
      const decided = parts(rows.filter((row) => row.status === "applied" || row.status === "skipped"));
      if (applied.length === 0) {
        setList((current) => current && { ...current, decisions: withDecisions(current.decisions, decided, undefined) });
        return;
      }
      setList((current) => current && withSaving(current, applied));
      const result = await sendWithEvents(cancelMovesCommand(applied));
      const confirmed = result.outcome === "confirmed";
      setList((current) => current && afterSaving(current, confirmed ? { parts: decided, decision: undefined } : undefined));
      if (confirmed) notify(categoryMovesCancelledToast(wireMoves(applied), outdatedCount(result.events)));
    },
    [sendWithEvents, notify, withTheirRows],
  );

  const close = useCallback(() => {
    setList(null);
    setAnnouncement("");
  }, []);

  return { list, making, announcement, savingReason: disabledReason, make, apply, skip, cancel, close };
}
