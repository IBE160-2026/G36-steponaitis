"use client";

// Input, InputError and InputErrorSlot (UX-DR11). Esc clears a non-empty field, or leaves an empty
// one. An error is never colour alone: the 1.5px error border comes with a warning icon and a
// sentence. A form puts each field's error in an InputErrorSlot, a polite live region that is
// always in the page, so the sentence is also announced when it appears while its field already
// has the focus (`aria-describedby` alone is read only when the focus arrives).

import { type ComponentProps, type KeyboardEvent, type ReactNode } from "react";

import { Icon } from "@/components/common/icons";
import { cn } from "@/lib/utils";

export type InputProps = ComponentProps<"input"> & {
  /** Id of the InputError that describes what is wrong; marks the field invalid. */
  errorId?: string;
};

function clearNativeValue(input: HTMLInputElement) {
  // Set the value through the native setter so React's onChange sees the change.
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, "");
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

export function Input({ errorId, className, onKeyDown, "aria-describedby": describedBy, ...rest }: InputProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== "Escape") return;
    const input = event.currentTarget;
    if (input.readOnly || input.disabled || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (input.value !== "") {
      clearNativeValue(input);
    } else {
      input.blur();
    }
  }

  const describedByIds = [describedBy, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <input
      className={cn(
        "h-control-lg w-full min-w-0 rounded-lg border border-input-border bg-surface px-3 text-ink type-body placeholder:text-ink-muted",
        errorId && "border-[1.5px] border-error",
        className,
      )}
      aria-invalid={errorId ? true : undefined}
      aria-describedby={describedByIds}
      onKeyDown={handleKeyDown}
      {...rest}
    />
  );
}

export function InputError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1 flex items-start gap-2 text-ink type-caption">
      <Icon name="warning" size={16} className="text-error" />
      <span>{children}</span>
    </p>
  );
}

/** The margin that takes back the parent's flex gap while the slot is empty, per gap size. */
const EMPTY_SLOT_GAP = { 1: "empty:-mt-1", 2: "empty:-mt-2" } as const;

export type InputErrorSlotProps = {
  /** The id the field's `errorId` / `aria-describedby` points at; on the InputError, as before. */
  id: string;
  /** The sentence; nothing (null, undefined, "", false) leaves the slot empty. */
  error?: ReactNode;
  /** The `gap-*` of the flex column the slot sits in: an empty slot must not add a gap. */
  gap?: keyof typeof EMPTY_SLOT_GAP;
};

/**
 * A field's error slot: an always-mounted `aria-live="polite"` region holding the InputError when
 * there is one. Empty, it takes no room (its negative margin cancels the parent's gap); it is never
 * `display: none`, because a hidden region is not a live region. Not `role="alert"`: a field error
 * is said after what the screen reader is saying, not over it.
 */
export function InputErrorSlot({ id, error, gap = 1 }: InputErrorSlotProps) {
  return (
    <div aria-live="polite" className={EMPTY_SLOT_GAP[gap]} data-input-error-slot="">
      {error ? <InputError id={id}>{error}</InputError> : null}
    </div>
  );
}
