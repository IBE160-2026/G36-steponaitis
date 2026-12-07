import { DropdownMenu } from "radix-ui";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { Button } from "@/components/common/button";
import { CONFIRM_BUTTON_ORDER, ConfirmDialog } from "@/components/common/confirm-dialog";
import type { CommandEvent } from "@/lib/api/plans";
import { SAVING_REASON, type SendResult } from "@/lib/commands";
import {
  MARKS_CHANGED,
  NO_BEST_TO_RESET,
  noBestInAisle,
  resetMarksAisleItem,
  resetMarksConfirm,
  resetMarksQuestion,
} from "@/lib/copy";
import { sendMarkChange } from "@/modules/best-locations/marking";
import { ResetMarksView, type ResetMarksViewProps } from "@/modules/best-locations/reset-marks";

// Reset of the best locations (FR-21, UX-DR16): the Marks panel's Reset menu and its confirm.
// Vitest has no DOM, so the menu is walked as a plain tree and its handlers are called directly;
// keys, real focus and the saved result are covered in e2e/best-locations-wall.spec.ts.

type Element = ReactElement<Record<string, unknown>>;

function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...elements(node.props.children as ReactNode)];
}

function menu(fields: Partial<ResetMarksViewProps> = {}) {
  const props: ResetMarksViewProps = {
    best: 174,
    aisle: "A",
    aisleReason: undefined,
    disabledReason: undefined,
    onReset: vi.fn(),
    dialog: { open: false, aisle: null },
    onDialogChange: vi.fn(),
    trigger: { current: { focus: vi.fn() } as unknown as HTMLButtonElement },
    ...fields,
  };
  const tree = elements(ResetMarksView(props));
  const [aisleItem, allItem] = tree.filter((element) => element.type === DropdownMenu.Item);
  const dialog = tree.find((element) => element.type === ConfirmDialog)!;
  const trigger = tree.find((element) => element.type === DropdownMenu.Trigger)!;
  const button = tree.find((element) => element.type === Button)!;
  return { props, aisleItem: aisleItem!, allItem: allItem!, dialog, trigger, button };
}

describe("fr21 reset best locations", () => {
  it("fr21_reset_button_offers_the_chosen_aisle_and_all_locations", () => {
    const { aisleItem, allItem, button, trigger } = menu();
    expect(button.props.children).toBe("Reset");
    expect(button.props.disabledReason).toBeUndefined();
    expect(trigger.props.disabled).toBe(false);
    expect(aisleItem.props.children).toBe("All locations in aisle A");
    expect(aisleItem.props.disabled).toBe(false);
    expect(allItem.props.children).toBe("All locations");
    expect(allItem.props.disabled).toBeUndefined();
  });

  it("fr21_reset_is_disabled_with_the_reason_while_saving_or_with_no_best_location", () => {
    const saving = menu({ disabledReason: SAVING_REASON });
    expect(saving.button.props.disabledReason).toBe(SAVING_REASON);
    expect(saving.trigger.props.disabled).toBe(true);
    const none = menu({ best: 0 });
    expect(none.button.props.disabledReason).toBe(NO_BEST_TO_RESET);
    expect(none.trigger.props.disabled).toBe(true);
    expect(menu({ best: 0, disabledReason: SAVING_REASON }).button.props.disabledReason).toBe(SAVING_REASON);
    expect(NO_BEST_TO_RESET).toBe("No best locations to reset.");
  });

  it("fr21_aisle_item_is_disabled_with_the_reason_without_an_aisle_or_a_best_location_in_it", () => {
    const empty = menu({ aisleReason: noBestInAisle("A") });
    expect(empty.aisleItem.props.disabled).toBe(true);
    expect(empty.aisleItem.props.title).toBe("Aisle A has no best locations.");
    expect(empty.allItem.props.disabled).toBeUndefined();
    const none = menu({ aisle: undefined, aisleReason: "Choose an aisle in the aisle filter." });
    expect(none.aisleItem.props.children).toBe("All locations in the chosen aisle");
    expect(none.aisleItem.props.disabled).toBe(true);
    (none.aisleItem.props.onSelect as () => void)();
    expect(none.props.onDialogChange).not.toHaveBeenCalled();
    expect(resetMarksAisleItem("B")).toBe("All locations in aisle B");
  });

  it("uxdr16_each_item_opens_the_destructive_confirm_that_names_what_is_lost", () => {
    const { aisleItem, allItem, props } = menu();
    (aisleItem.props.onSelect as () => void)();
    expect(props.onDialogChange).toHaveBeenLastCalledWith({ open: true, aisle: "A" });
    (allItem.props.onSelect as () => void)();
    expect(props.onDialogChange).toHaveBeenLastCalledWith({ open: true, aisle: null });
    expect(props.onReset).not.toHaveBeenCalled();

    expect(menu({ dialog: { open: true, aisle: "A" } }).dialog.props).toMatchObject({
      open: true,
      title: "Reset best locations",
      description:
        "Reset removes the best-location marks in aisle A. No location in aisle A is best afterwards; the other aisles keep their best locations. This cannot be undone.",
      confirmLabel: "Reset aisle A",
      destructive: true,
    });
    expect(menu({ dialog: { open: true, aisle: null } }).dialog.props).toMatchObject({
      description:
        "Reset removes every best-location mark in the plan. No location is best afterwards. This cannot be undone.",
      confirmLabel: "Reset all locations",
      destructive: true,
    });
    expect(resetMarksQuestion("B")).toContain("in aisle B");
    expect(resetMarksConfirm("B")).toBe("Reset aisle B");
  });

  it("uxdr16_cancel_comes_first", () => {
    const { dialog } = menu({ dialog: { open: true, aisle: "A" } });
    expect(CONFIRM_BUTTON_ORDER[0]).toBe("cancel");
    const buttons = elements(ConfirmDialog(dialog.props as Parameters<typeof ConfirmDialog>[0])).filter(
      (element) => element.type === Button,
    );
    expect(buttons.map((button) => [button.props.children, button.props.variant])).toEqual([
      ["Cancel", "tertiary"],
      ["Reset aisle A", "destructive"],
    ]);
  });

  it("uxdr16_cancel_or_esc_resets_nothing_and_focuses_reset", () => {
    const { dialog, props } = menu({ dialog: { open: true, aisle: "A" } });
    (dialog.props.onOpenChange as (open: boolean) => void)(false);
    // The aisle stays while the dialog closes, so its text does not change on the way out.
    expect(props.onDialogChange).toHaveBeenCalledWith({ open: false, aisle: "A" });
    const event = { preventDefault: vi.fn() };
    (dialog.props.onCloseAutoFocus as (event: unknown) => void)(event);
    expect(props.onReset).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalled();
    expect(props.trigger.current?.focus).toHaveBeenCalled();
  });

  it("fr21_confirm_resets_the_aisle_of_the_dialog_or_every_aisle", () => {
    const aisle = menu({ dialog: { open: true, aisle: "A" } });
    (aisle.dialog.props.onConfirm as () => void)();
    expect(aisle.props.onReset).toHaveBeenCalledExactlyOnceWith("A");
    const all = menu({ dialog: { open: true, aisle: null } });
    (all.dialog.props.onConfirm as () => void)();
    expect(all.props.onReset).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("fr21_fr29_a_confirmed_reset_is_one_command_and_one_marks_toast", async () => {
    const events = [
      { type: "mark_removed", mark: { kind: "aisle", aisle: "A" } },
      { type: "mark_removed", mark: { kind: "location", location: "A-01-01-02" } },
    ] as CommandEvent[];
    const send = vi.fn(async (): Promise<SendResult> => ({ outcome: "confirmed", events, notified: false }));
    const notify = vi.fn();
    await sendMarkChange(send, { type: "clear_best_marks", aisle: "A" }, notify);
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "clear_best_marks", aisle: "A" });
    expect(notify).toHaveBeenCalledExactlyOnceWith(MARKS_CHANGED, undefined);
  });
});
