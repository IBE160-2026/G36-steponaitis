"use client";

// Reset of the best locations (FR-21, UX-DR16): the Marks panel's **Reset** button opens a menu
// with two items, "All locations in aisle A" (the chosen aisle) and "All locations". Each asks the
// shared destructive confirm (Cancel first with the focus), because marks have no Undo; a confirm
// sends one `clear_best_marks` command through the caller. Cancel, `Esc` and a confirm return the
// focus to Reset.

import { DropdownMenu } from "radix-ui";
import { type RefObject, useRef, useState } from "react";

import { Button } from "@/components/common/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { MENU_CONTENT_CLASS, MENU_ITEM_CLASS } from "@/components/common/menu-styles";
import {
  NO_BEST_TO_RESET,
  RESET_MARKS,
  RESET_MARKS_ALL,
  RESET_MARKS_TITLE,
  resetMarksAisleItem,
  resetMarksConfirm,
  resetMarksQuestion,
} from "@/lib/copy";
import { cn } from "@/lib/utils";

export type ResetMarksProps = {
  /** The server's count of best locations in the plan; Reset is disabled at 0. */
  best: number;
  /** The chosen aisle: the wall's open aisle or the list's aisle filter (undefined for all aisles). */
  aisle: string | undefined;
  /** Why the aisle item cannot be used (no aisle chosen, or the aisle has no best location). */
  aisleReason: string | undefined;
  /** Set while a command is pending or the aisle is opening; Reset is disabled then and says why. */
  disabledReason: string | undefined;
  /** Runs on confirm only: the aisle to reset, or `null` for every aisle. */
  onReset: (aisle: string | null) => void;
};

/** What the confirm dialog asks about: the aisle chosen in the menu, or `null` for every aisle. */
export type ResetMarksDialog = { open: boolean; aisle: string | null };

export type ResetMarksViewProps = ResetMarksProps & {
  dialog: ResetMarksDialog;
  onDialogChange: (dialog: ResetMarksDialog) => void;
  trigger: RefObject<HTMLButtonElement | null>;
};

const ITEM_CLASS = cn(MENU_ITEM_CLASS, "data-[disabled]:cursor-not-allowed data-[disabled]:text-ink-disabled");

/** The Reset menu and its confirm dialog, without state (rendered and tested as a plain tree). */
export function ResetMarksView({
  best,
  aisle,
  aisleReason,
  disabledReason,
  onReset,
  dialog,
  onDialogChange,
  trigger,
}: ResetMarksViewProps) {
  const reason = disabledReason ?? (best === 0 ? NO_BEST_TO_RESET : undefined);
  return (
    <>
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild disabled={reason !== undefined}>
          <Button ref={trigger} variant="tertiary" size="md" className="self-start" disabledReason={reason}>
            {RESET_MARKS}
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={16} className={MENU_CONTENT_CLASS}>
            <DropdownMenu.Item
              className={ITEM_CLASS}
              disabled={aisle === undefined || aisleReason !== undefined}
              title={aisleReason}
              onSelect={() => aisle !== undefined && onDialogChange({ open: true, aisle })}
            >
              {resetMarksAisleItem(aisle)}
            </DropdownMenu.Item>
            <DropdownMenu.Item className={ITEM_CLASS} onSelect={() => onDialogChange({ open: true, aisle: null })}>
              {RESET_MARKS_ALL}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <ConfirmDialog
        open={dialog.open}
        onOpenChange={(open) => onDialogChange({ ...dialog, open })}
        title={RESET_MARKS_TITLE}
        description={resetMarksQuestion(dialog.aisle)}
        confirmLabel={resetMarksConfirm(dialog.aisle)}
        destructive
        onConfirm={() => onReset(dialog.aisle)}
        onCloseAutoFocus={(event) => {
          // The menu closed before the dialog opened, so radix would not return focus to Reset.
          event.preventDefault();
          trigger.current?.focus();
        }}
      />
    </>
  );
}

export function ResetMarks(props: ResetMarksProps) {
  const [dialog, setDialog] = useState<ResetMarksDialog>({ open: false, aisle: null });
  const trigger = useRef<HTMLButtonElement>(null);
  return <ResetMarksView {...props} dialog={dialog} onDialogChange={setDialog} trigger={trigger} />;
}
