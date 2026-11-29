"use client";

// The occupied question (Story 12.3, FR-51, FR-33, FR-32, UX-DR50, UX-DR10): a move onto an
// occupied location always asks before anything changes. Shared by the wall's occupied drop dialog
// (a popover on the dropped-on cell) and the Manual move dialog (in the dialog itself), so a drag
// and a manual move follow the same rules. "<to> is occupied", with:
//
// - "Parts to move from <from>" only when the from side offers several parts, and "Parts to move
//   back to <from>" only when the target holds several (the list is the server preview's
//   `target_parts`). A side with one part moves that part, without a checkbox.
// - A kept-in-place warning when a part the swap would move is kept (Swap stays enabled; the server
//   keeps the mark).
// - **Swap** and **Put together** (both secondary, neither the default) and **Cancel**. Their
//   disabled reasons: saving first, then no part to move, then (Swap only) no part to move back,
//   then (Swap only) a part chosen on both sides, which the server refuses ("cannot move both
//   ways", drag.py). A target whose only part is the moved part offers Swap disabled with that
//   reason.
//
// Also here: the checkbox rows that choose parts (`PartCheckboxes`), which the wall's "Move to"
// drop dialog uses too, and the toast of a confirmed swap.

import { useId, useState } from "react";

import { Button } from "@/components/common/button";
import { ClassGlyph } from "@/components/common/class-glyph";
import { Icon } from "@/components/common/icons";
import type { CommandEvent, TargetPart } from "@/lib/api/plans";
import {
  cannotMoveBothWays,
  CHOOSE_PART_TO_MOVE,
  CHOOSE_PART_TO_MOVE_BACK,
  dropPartStats,
  keptSwapWarning,
  occupiedDialogTitle,
  PUT_TOGETHER,
  partsToMoveBackTo,
  partsToMoveFrom,
  SWAP,
  swappedToast,
} from "@/lib/copy";

/** A row's facts: a wall part or a target part from the move preview (class may be null). */
export type DropPart = Pick<TargetPart, "part" | "description" | "movement_class" | "stock">;

/** A part on either side of the occupied question: its row facts and whether it is kept in place. */
export type OccupiedPart = DropPart & Pick<TargetPart, "kept_in_place">;

/** The checked parts in list order. */
export function checkedInOrder(parts: readonly Pick<DropPart, "part">[], checked: ReadonlySet<string>): string[] {
  return parts.filter((entry) => checked.has(entry.part)).map((entry) => entry.part);
}

/** A set of checked part numbers and its toggle. */
export function useCheckedParts(initial: Iterable<string>) {
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set(initial));
  function toggle(part: string) {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(part)) next.delete(part);
      else next.add(part);
      return next;
    });
  }
  return [checked, toggle] as const;
}

/**
 * A fieldset with its legend and one checkbox row per part (glyph, number, description,
 * "<Class> · <stock>"; a part without a class shows no glyph and its stock alone).
 */
export function PartCheckboxes({
  legend,
  parts,
  checked,
  onToggle,
  group,
}: {
  legend: string;
  parts: readonly DropPart[];
  checked: ReadonlySet<string>;
  onToggle: (part: string) => void;
  /** Names the group in the markup (`data-drop-group`), e.g. "from" or "back". */
  group?: string;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1" data-drop-group={group}>
      <legend className="mb-1 type-body text-ink-secondary">{legend}</legend>
      {parts.map((entry) => (
        <label
          key={entry.part}
          className="flex cursor-pointer items-start gap-2 rounded-sm px-1 py-1 hover:bg-ground"
          data-drop-part={entry.part}
        >
          <input
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-ink"
            checked={checked.has(entry.part)}
            onChange={() => onToggle(entry.part)}
          />
          <span className="mt-1 inline-flex w-[9px] shrink-0">
            {entry.movement_class !== null && <ClassGlyph movementClass={entry.movement_class} size={9} />}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="type-code-table text-ink">{entry.part}</span>
              <span className="min-w-0 truncate type-body text-ink">{entry.description}</span>
            </span>
            <span className="type-caption text-ink-secondary">{dropPartStats(entry.movement_class, entry.stock)}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** A side's chosen parts in list order: its only part, else the checked ones. */
export function chosenParts(parts: readonly Pick<TargetPart, "part">[], checked: ReadonlySet<string>): string[] {
  return parts.length < 2 ? parts.map((entry) => entry.part) : checkedInOrder(parts, checked);
}

/** Why Put together cannot be pressed (saving first, then no part to move), or undefined. */
export function putTogetherReason(chosenCount: number, savingReason: string | undefined): string | undefined {
  if (savingReason !== undefined) return savingReason;
  return chosenCount === 0 ? CHOOSE_PART_TO_MOVE : undefined;
}

/** The first chosen part that is also chosen to move back, or undefined (the server refuses it). */
export function partBothWays(chosen: readonly string[], chosenBack: readonly string[]): string | undefined {
  return chosen.find((part) => chosenBack.includes(part));
}

/**
 * Why Swap cannot be pressed (saving, no part to move, no part to move back, `bothWays`: a part
 * chosen on both sides), or undefined.
 */
export function swapReason(
  chosenCount: number,
  chosenBackCount: number,
  savingReason: string | undefined,
  bothWays?: string,
): string | undefined {
  const reason = putTogetherReason(chosenCount, savingReason);
  if (reason !== undefined) return reason;
  if (chosenBackCount === 0) return CHOOSE_PART_TO_MOVE_BACK;
  return bothWays === undefined ? undefined : cannotMoveBothWays(bothWays);
}

/** The back-parts checked when the question opens: every target part but the moved one. */
export function initialBackParts(targetParts: readonly Pick<TargetPart, "part">[], moved: string): string[] {
  return targetParts.map((entry) => entry.part).filter((part) => part !== moved);
}

/** The kept-in-place parts a swap of the chosen parts and back-parts would move, in that order. */
export function keptInSwap(
  parts: readonly Pick<TargetPart, "part" | "kept_in_place">[],
  chosen: readonly string[],
  targetParts: readonly Pick<TargetPart, "part" | "kept_in_place">[],
  chosenBack: readonly string[],
): string[] {
  const kept = (list: typeof parts, picked: readonly string[]) =>
    list.filter((entry) => entry.kept_in_place && picked.includes(entry.part)).map((entry) => entry.part);
  return [...kept(parts, chosen), ...kept(targetParts, chosenBack)];
}

/**
 * A confirmed swap's toast from its `swap_made` event: "Swapped <from> ↔ <to> · N manual moves,
 * round R.", N counting only the swap's legs that stand as their own move (an FR-34 combined or
 * removed leg is not counted, so N can be 1 or 0). Null without a `swap_made`.
 */
export function swapToast(events: readonly CommandEvent[]): string | null {
  const swap = events.find((event) => event.type === "swap_made");
  if (swap?.type !== "swap_made") return null;
  return swappedToast(swap.from_location, swap.to_location, swap.move_numbers.length, swap.round);
}

export type OccupiedDialogBodyProps = {
  titleId: string;
  from: string;
  to: string;
  /** The parts that can move from the from-location (most picks first); a manual move offers one. */
  parts: readonly OccupiedPart[];
  /** The target's parts from the move preview. */
  targetParts: readonly TargetPart[];
  checked: ReadonlySet<string>;
  checkedBack: ReadonlySet<string>;
  onToggle: (part: string) => void;
  onToggleBack: (part: string) => void;
  savingReason?: string;
  onSwap: (parts: string[], backParts: string[]) => void;
  onPutTogether: (parts: string[]) => void;
  onCancel: () => void;
};

/** The question's content (no popover or dialog around it), so its markup can be checked without a DOM. */
export function OccupiedDialogBody({
  titleId,
  from,
  to,
  parts,
  targetParts,
  checked,
  checkedBack,
  onToggle,
  onToggleBack,
  savingReason,
  onSwap,
  onPutTogether,
  onCancel,
}: OccupiedDialogBodyProps) {
  const chosen = chosenParts(parts, checked);
  const chosenBack = chosenParts(targetParts, checkedBack);
  const bothWays = partBothWays(chosen, chosenBack);
  // Warn only when a swap is possible: something to move, something else to move back.
  const kept =
    chosen.length > 0 && chosenBack.length > 0 && bothWays === undefined
      ? keptInSwap(parts, chosen, targetParts, chosenBack)
      : [];
  const warningId = useId();
  return (
    <div className="flex flex-col gap-3" data-occupied-dialog={to}>
      <h2 id={titleId} className="type-rank">
        {occupiedDialogTitle(to)}
      </h2>
      {parts.length > 1 && (
        <PartCheckboxes
          group="from"
          legend={partsToMoveFrom(from)}
          parts={parts}
          checked={checked}
          onToggle={onToggle}
        />
      )}
      {targetParts.length > 1 && (
        <PartCheckboxes
          group="back"
          legend={partsToMoveBackTo(from)}
          parts={targetParts}
          checked={checkedBack}
          onToggle={onToggleBack}
        />
      )}
      {kept.length > 0 && (
        <p id={warningId} className="flex items-start gap-2 text-ink type-body" data-kept-warning="">
          <Icon name="warning" size={16} className="mt-0.5 shrink-0" />
          <span>{keptSwapWarning(kept)}</span>
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="secondary"
          size="md"
          disabledReason={swapReason(chosen.length, chosenBack.length, savingReason, bothWays)}
          aria-describedby={kept.length > 0 ? warningId : undefined}
          onClick={() => onSwap(chosen, chosenBack)}
        >
          {SWAP}
        </Button>
        <Button
          variant="secondary"
          size="md"
          disabledReason={putTogetherReason(chosen.length, savingReason)}
          onClick={() => onPutTogether(chosen)}
        >
          {PUT_TOGETHER}
        </Button>
        <Button variant="tertiary" size="md" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
