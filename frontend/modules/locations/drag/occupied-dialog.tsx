"use client";

// The occupied drop dialog (Story 12.3, FR-51, FR-32, UX-DR50, UX-DR10, NFR-10): a drop on an
// occupied location always asks before anything changes. A popover anchored to the dropped-on cell
// around the shared occupied question (components/common/occupied-choice: "<to> is occupied", the
// parts to move on each side, the kept-in-place warning, Swap / Put together / Cancel), which the
// Manual move dialog asks too. The dragged part is checked on the from side; on the back side every
// target part but the dragged one is.
//
// On open, focus goes to the first checkbox, else the popover; `Esc`, Cancel or a press outside
// closes it with nothing sent and focus returns to the cell.

import { useId } from "react";

import { initialBackParts, OccupiedDialogBody, useCheckedParts } from "@/components/common/occupied-choice";
import type { TargetPart, WallPart } from "@/lib/api/plans";

import { DropPopover } from "./drop-popover";

export type OccupiedDialogProps = {
  /** The dropped-on cell: the popover's anchor, and where focus returns on close. */
  anchor: HTMLElement;
  from: string;
  to: string;
  parts: readonly WallPart[];
  /** The dragged part: checked when the dialog opens. */
  dragged: string;
  targetParts: readonly TargetPart[];
  savingReason?: string;
  onSwap: (parts: string[], backParts: string[]) => void;
  onPutTogether: (parts: string[]) => void;
  /** `Esc`, Cancel or a press outside: nothing is sent. */
  onClose: () => void;
};

export function OccupiedDialog({
  anchor,
  from,
  to,
  parts,
  dragged,
  targetParts,
  savingReason,
  onSwap,
  onPutTogether,
  onClose,
}: OccupiedDialogProps) {
  const titleId = useId();
  const [checked, toggle] = useCheckedParts([dragged]);
  const [checkedBack, toggleBack] = useCheckedParts(initialBackParts(targetParts, dragged));

  return (
    <DropPopover anchor={anchor} titleId={titleId} onClose={onClose}>
      <OccupiedDialogBody
        titleId={titleId}
        from={from}
        to={to}
        parts={parts}
        targetParts={targetParts}
        checked={checked}
        checkedBack={checkedBack}
        onToggle={toggle}
        onToggleBack={toggleBack}
        savingReason={savingReason}
        onSwap={onSwap}
        onPutTogether={onPutTogether}
        onCancel={onClose}
      />
    </DropPopover>
  );
}
