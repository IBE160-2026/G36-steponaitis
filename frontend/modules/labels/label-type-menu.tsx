"use client";

// The Label type button next to Print (FR-48, decided 2026-12-02): it opens a menu of the label
// types, with the shown one checked. Choosing one is a view choice kept in the URL (`?type=`); it
// never changes the plan.

import { DropdownMenu } from "radix-ui";

import { Button } from "@/components/common/button";
import { MENU_CONTENT_CLASS, MENU_ITEM_CLASS } from "@/components/common/menu-styles";
import { LABEL_TYPE, LABEL_TYPE_NAMES } from "@/lib/copy";
import type { LabelType } from "@/lib/view-state/urls";
import { cn } from "@/lib/utils";

/** The menu's choices, in order. */
export const LABEL_TYPE_CHOICES: readonly LabelType[] = ["location", "part"];

export type LabelTypeMenuProps = {
  /** The label type on the paper. */
  type: LabelType;
  onTypeChange?: (type: LabelType) => void;
};

export function LabelTypeMenu({ type, onTypeChange }: LabelTypeMenuProps) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button variant="secondary" data-label-type-button>
          {LABEL_TYPE}
          <span aria-hidden="true">▾</span>
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={16} className={MENU_CONTENT_CLASS}>
          <DropdownMenu.RadioGroup
            aria-label={LABEL_TYPE}
            value={type}
            onValueChange={(next) => {
              const chosen = LABEL_TYPE_CHOICES.find((choice) => choice === next);
              if (chosen !== undefined && chosen !== type) onTypeChange?.(chosen);
            }}
          >
            {LABEL_TYPE_CHOICES.map((choice) => (
              <DropdownMenu.RadioItem key={choice} value={choice} className={cn(MENU_ITEM_CLASS, "gap-2 pr-3")}>
                <span aria-hidden="true" className="inline-flex w-4 justify-center">
                  <DropdownMenu.ItemIndicator>✓</DropdownMenu.ItemIndicator>
                </span>
                {LABEL_TYPE_NAMES[choice]}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
