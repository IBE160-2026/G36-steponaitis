"use client";

// The Move markers button beside Open as list (FR-42, decided 2026-12-02): it opens a menu of the
// kinds of move marker on the wall, each beside its real marker and checked while it is drawn.
// Switching a kind off hides its markers and what they sit on (lifted bins, dashed targets,
// outdated outlines); Hide all switches every kind off, Show all brings them back. The menu stays
// open while kinds are toggled. The button says how many kinds are shown, so a wall without
// markers is never a puzzle. A view choice (`marker-choice.ts`); it never changes the plan.

import { DropdownMenu } from "radix-ui";

import { Button } from "@/components/common/button";
import { MENU_CONTENT_CLASS, MENU_ITEM_CLASS } from "@/components/common/menu-styles";
import { MARKER_GROUPS, type MarkerGroup, MoveMarkerSwatch } from "@/components/common/wall";
import {
  MOVE_MARKER_NAMES,
  MOVE_MARKERS,
  MOVE_MARKERS_HIDE_ALL,
  MOVE_MARKERS_SELECTED_NOTE,
  MOVE_MARKERS_SHOW_ALL,
  moveMarkersButtonText,
} from "@/lib/copy";
import { cn } from "@/lib/utils";

import { toggleMarkerGroup } from "./marker-choice";

export type MarkerMenuProps = {
  /** The kinds switched off. */
  hidden: readonly MarkerGroup[];
  onHiddenChange?: (hidden: readonly MarkerGroup[]) => void;
};

export function MarkerMenu({ hidden, onHiddenChange }: MarkerMenuProps) {
  const shown = MARKER_GROUPS.length - hidden.length;
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button variant="tertiary" size="md" data-move-markers-button="" data-markers-shown={shown}>
          {moveMarkersButtonText(shown, MARKER_GROUPS.length)}
          <span aria-hidden="true">▾</span>
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} collisionPadding={16} className={MENU_CONTENT_CLASS}>
          <DropdownMenu.Group aria-label={MOVE_MARKERS}>
            {MARKER_GROUPS.map((group) => (
              <DropdownMenu.CheckboxItem
                key={group}
                checked={!hidden.includes(group)}
                onCheckedChange={(checked) => onHiddenChange?.(toggleMarkerGroup(hidden, group, checked))}
                // Several kinds are usually toggled in one visit: the menu stays open.
                onSelect={(event) => event.preventDefault()}
                className={cn(MENU_ITEM_CLASS, "gap-2 pr-3")}
                data-marker-group={group}
              >
                <span aria-hidden="true" className="inline-flex w-4 justify-center">
                  <DropdownMenu.ItemIndicator>✓</DropdownMenu.ItemIndicator>
                </span>
                <MoveMarkerSwatch group={group} />
                {MOVE_MARKER_NAMES[group]}
              </DropdownMenu.CheckboxItem>
            ))}
          </DropdownMenu.Group>
          <DropdownMenu.Separator className="my-1 h-px bg-hairline" />
          <DropdownMenu.Item
            className={cn(MENU_ITEM_CLASS, "pl-8 pr-3")}
            onSelect={() => onHiddenChange?.([])}
            data-markers-all="show"
          >
            {MOVE_MARKERS_SHOW_ALL}
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={cn(MENU_ITEM_CLASS, "pl-8 pr-3")}
            onSelect={() => onHiddenChange?.(MARKER_GROUPS)}
            data-markers-all="hide"
          >
            {MOVE_MARKERS_HIDE_ALL}
          </DropdownMenu.Item>
          <DropdownMenu.Label className="max-w-64 px-2 pt-1 pb-1.5 type-caption text-ink-secondary">
            {MOVE_MARKERS_SELECTED_NOTE}
          </DropdownMenu.Label>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
