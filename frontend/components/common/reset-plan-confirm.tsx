"use client";

// The Reset plan confirm (FR-35, UX-DR38, UX-DR16): the shared destructive confirm (Cancel first
// with the focus) with the server's effective move count in its question (AD-3). One wiring for
// every button that asks it: the Recommendations header's "⋯" menu and the locked Settings page.
// The opener sends the command on confirm and says where the focus goes when the dialog closes.

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { RESET_CONFIRM, RESET_TITLE, resetQuestion } from "@/lib/copy";

export type ResetPlanConfirmProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The plan summary's `move_count`: effective moves, never counted in the client. */
  moveCount: number;
  /** Runs on confirm only. */
  onConfirm: () => void;
  /** Runs when the dialog closes; call `event.preventDefault()` and place the focus. */
  onCloseAutoFocus?: (event: Event) => void;
};

export function ResetPlanConfirm({ open, onOpenChange, moveCount, onConfirm, onCloseAutoFocus }: ResetPlanConfirmProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={RESET_TITLE}
      description={resetQuestion(moveCount)}
      confirmLabel={RESET_CONFIRM}
      destructive
      onConfirm={onConfirm}
      onCloseAutoFocus={onCloseAutoFocus}
    />
  );
}
