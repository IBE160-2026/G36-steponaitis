"use client";

// Demo version asks first (decision 2026-12-09, FR-50): a user logged in with their own account
// who presses Demo version (front page or Log in page) gets a confirm before the session switches
// to the shared `demo` account. Cancel or Escape changes nothing; Switch runs Demo version. A
// logged-out visitor or `demo` itself is never asked. Focus goes back to the Demo version button on
// close, set by hand because Safari does not focus a clicked button, so radix would have no opener.

import { type ReactNode, type RefObject, useRef, useState } from "react";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { useSession } from "@/lib/api/session";

import { DEMO_SWITCH_CONFIRM, DEMO_SWITCH_TITLE, demoSwitchFrom, demoSwitchQuestion } from "./api";

export type DemoSwitchConfirm = {
  /** The Demo version button's click: asks first when someone else is logged in. */
  press: () => void;
  /** The Demo version button, which takes focus back when the dialog closes. */
  openerRef: RefObject<HTMLButtonElement | null>;
  /** The dialog; render it next to the button. */
  dialog: ReactNode;
};

export function useDemoSwitchConfirm(runDemo: () => void): DemoSwitchConfirm {
  const session = useSession();
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  // Kept after close, so the text does not change while the dialog fades out.
  const [user, setUser] = useState("");

  function press() {
    const loggedIn = demoSwitchFrom(session.data?.user);
    if (loggedIn === null) {
      runDemo();
      return;
    }
    setUser(loggedIn);
    setOpen(true);
  }

  const dialog = (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title={DEMO_SWITCH_TITLE}
      description={demoSwitchQuestion(user)}
      confirmLabel={DEMO_SWITCH_CONFIRM}
      destructive={false}
      onConfirm={runDemo}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        openerRef.current?.focus();
      }}
    />
  );

  return { press, openerRef, dialog };
}
