"use client";

// The drop dialogs' popover shell (Stories 12.2 and 12.3, FR-51, UX-DR50, NFR-10): a Radix popover
// anchored to the dropped-on cell. On open, focus goes to the first checkbox, else to the popover
// content itself, never to a button. `Esc` or a press outside closes it and focus returns to the
// cell. The checkbox rows that choose parts are in components/common/occupied-choice.

import { Popover } from "radix-ui";
import { type ReactNode, useRef, useState } from "react";

export function DropPopover({
  anchor,
  titleId,
  onClose,
  children,
}: {
  /** The dropped-on cell: the popover's anchor, and where focus returns on close. */
  anchor: HTMLElement;
  titleId: string;
  /** `Esc` or a press outside. */
  onClose: () => void;
  children: ReactNode;
}) {
  const [anchorRef] = useState(() => ({ current: anchor }));
  const content = useRef<HTMLDivElement>(null);

  return (
    <Popover.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Popover.Anchor virtualRef={anchorRef} />
      <Popover.Portal>
        <Popover.Content
          ref={content}
          tabIndex={-1}
          aria-labelledby={titleId}
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={16}
          className="z-50 w-[min(360px,calc(100vw-32px))] rounded-lg border border-border bg-surface p-4 text-ink shadow-overlay outline-none"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            const box = content.current?.querySelector<HTMLInputElement>('input[type="checkbox"]');
            (box ?? content.current)?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (anchor.isConnected) anchor.focus({ preventScroll: true });
          }}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
