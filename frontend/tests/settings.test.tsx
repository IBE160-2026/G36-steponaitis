import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Button } from "@/components/common/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Input } from "@/components/common/input";
import { ResetPlanConfirm, type ResetPlanConfirmProps } from "@/components/common/reset-plan-confirm";
import { SettingsList } from "@/components/common/settings-list";
import type { CommandEvent, PlanSummary } from "@/lib/api/plans";
import { CommandClient, CommandsProvider, SAVING_REASON, type SendResult } from "@/lib/commands";
import {
  MEDIUM_NOT_BELOW_FAST,
  NO_RANGE,
  RESET_ITEM,
  resetQuestion,
  SETTING_NOT_IN_RANGE,
  SETTINGS_DISCARD,
  SETTINGS_FIELD_LABELS,
  SETTINGS_LOCKED,
  SETTINGS_NO_CHANGES,
  SETTINGS_NOTHING_TO_DISCARD,
  SETTINGS_SAVE,
  SETTINGS_THIS_PLAN_ONLY,
  settingsSavedToast,
  SLOW_NOT_BELOW_MEDIUM,
} from "@/lib/copy";
import {
  clearSettingsDraft,
  discardSettingsDraft,
  dropDraftWhenLocked,
  getSettingsDraft,
  resetFromSettings,
  saveSettingsDraft,
  subscribeSettingsDrafts,
  typeSettingsDraft,
} from "@/modules/settings/settings-draft";
import {
  checkSettings,
  firstErrorField,
  isUntouched,
  liveRanges,
  sameAsStored,
  sendSettings,
  settingNumber,
  SETTINGS_FIELDS,
  settingsCommand,
  type SettingsValues,
  storedValues,
} from "@/modules/settings/settings-form";
import {
  SettingsEditor,
  SettingsFormBody,
  SettingsFormView,
  type SettingsFormViewProps,
  SettingsLockedView,
  type SettingsLockedViewProps,
  SettingsView,
} from "@/modules/settings/settings-page";

// FR-18 (decided 2026-12-03): the class limits and the pick-group minimum are edited on the plan's
// Settings page while the plan has no run and no move. Vitest has no DOM, so the views are rendered
// to markup or walked as plain trees and their handlers are called directly; typing, focus and the
// real save are covered in e2e/plan-overview.spec.ts.

const html = renderToStaticMarkup;
const PLAN_ID = "3f2b8c1e-9a4d-4e2f-8b7a-1c2d3e4f5a6b";
const OTHER_PLAN_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const SETTINGS = {
  period_months: 12,
  fast_min_picks: 24,
  medium_min_picks: 6,
  slow_min_picks: 1,
  pick_group_min_shared_jobs: 5,
};
const STORED = storedValues(SETTINGS);

function summary(overrides: Partial<PlanSummary> = {}): PlanSummary {
  return {
    id: PLAN_ID,
    name: "Demo",
    import_id: "0b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
    data_as_of: "2026-09-30",
    uploaded_at: "2026-11-21T23:30:00Z",
    created_by: "planner",
    created_at: "2026-11-21T23:30:00Z",
    last_edited_by: "planner",
    last_edited_at: "2026-11-21T23:30:00Z",
    version: 1,
    current_round: 0,
    settings: SETTINGS,
    settings_editable: true,
    period_start: "2025-10-01",
    period_end: "2026-09-30",
    class_counts: { fast: 80, medium: 249, slow: 580, dead: 636 },
    best_locations: 0,
    empty_best_locations: 0,
    apply_all_count: 0,
    kept_in_place: 0,
    move_count: 0,
    undo_preview: null,
    steps: [],
    ...overrides,
  };
}

function typed(overrides: Partial<SettingsValues> = {}): SettingsValues {
  return { ...STORED, ...overrides };
}

function text(markup: string): string {
  return markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

type Element = ReactElement<Record<string, unknown>>;

function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...elements(node.props.children as ReactNode)];
}

function form(fields: Partial<SettingsFormViewProps> = {}): string {
  return html(
    <SettingsFormView
      periodMonths={12}
      values={STORED}
      errors={{}}
      saveReason={undefined}
      discardReason={undefined}
      {...fields}
    />,
  );
}

/** The `<input>` tag of `field` in `markup`, and the attributes the test reads from it. */
function input(markup: string, field: string) {
  const tag = markup.match(new RegExp(`<input[^>]*name="${field}"[^>]*>`))?.[0] ?? "";
  // The leading space keeps `id` from matching the end of `aria-invalid`.
  const attribute = (name: string) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
  return { tag, attribute };
}

function locked(fields: Partial<SettingsLockedViewProps> = {}) {
  const props: SettingsLockedViewProps = {
    summary: summary({ settings_editable: false, move_count: 18, current_round: 1 }),
    savingReason: undefined,
    dialogOpen: false,
    onDialogOpenChange: vi.fn(),
    onConfirm: vi.fn(),
    resetButton: { current: { focus: vi.fn() } as unknown as HTMLButtonElement },
    ...fields,
  };
  const tree = elements(SettingsLockedView(props));
  // The shared Reset plan confirm, expanded into the ConfirmDialog it renders.
  const confirm = tree.find((element) => element.type === ResetPlanConfirm)!;
  const dialog = ResetPlanConfirm(confirm.props as ResetPlanConfirmProps) as Element;
  expect(dialog.type).toBe(ConfirmDialog);
  return {
    props,
    list: tree.find((element) => element.type === SettingsList)!,
    button: tree.find((element) => element.type === Button)!,
    dialog,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  clearSettingsDraft(PLAN_ID);
  clearSettingsDraft(OTHER_PLAN_ID);
});

describe("fr18 settings check", () => {
  it("fr18_a_setting_is_a_whole_number_from_1_to_1_000_000", () => {
    expect(["1", "24", " 30 ", "030", "1000000"].map(settingNumber)).toEqual([1, 24, 30, 30, 1_000_000]);
    for (const wrong of ["", " ", "0", "000", "-1", "+5", "2.5", "2,5", "1e3", "0x10", "abc", "12a", "1000001", "9".repeat(400)]) {
      expect(settingNumber(wrong), wrong).toBeNull();
    }
  });

  it("fr18_the_stored_numbers_pass_the_check", () => {
    expect(checkSettings(STORED)).toEqual({
      errors: {},
      numbers: { fast_min_picks: 24, medium_min_picks: 6, slow_min_picks: 1, pick_group_min_shared_jobs: 5 },
    });
    expect(firstErrorField({})).toBeUndefined();
  });

  it("fr18_a_number_not_in_range_gets_the_sentence_under_its_field_and_nothing_is_sent", () => {
    expect(SETTING_NOT_IN_RANGE).toBe("Enter a whole number from 1 to 1,000,000.");
    for (const field of SETTINGS_FIELDS) {
      for (const wrong of ["", "0", "2.5", "many", "1000001"]) {
        const check = checkSettings(typed({ [field]: wrong }));
        expect(check.errors[field], `${field}=${wrong}`).toBe(SETTING_NOT_IN_RANGE);
        expect(check.numbers).toBeNull();
      }
    }
  });

  it("fr18_limits_out_of_order_get_the_sentence_under_the_lower_limit", () => {
    expect(MEDIUM_NOT_BELOW_FAST).toBe("The medium-moving limit must be lower than the fast-moving limit.");
    expect(SLOW_NOT_BELOW_MEDIUM).toBe("The slow-moving limit must be lower than the medium-moving limit.");
    expect(checkSettings(typed({ fast_min_picks: "6" }))).toEqual({
      errors: { medium_min_picks: MEDIUM_NOT_BELOW_FAST },
      numbers: null,
    });
    expect(checkSettings(typed({ medium_min_picks: "30" })).errors).toEqual({ medium_min_picks: MEDIUM_NOT_BELOW_FAST });
    expect(checkSettings(typed({ slow_min_picks: "6" })).errors).toEqual({ slow_min_picks: SLOW_NOT_BELOW_MEDIUM });
    expect(checkSettings(typed({ fast_min_picks: "3", medium_min_picks: "3", slow_min_picks: "3" })).errors).toEqual({
      medium_min_picks: MEDIUM_NOT_BELOW_FAST,
      slow_min_picks: SLOW_NOT_BELOW_MEDIUM,
    });
    // The pick-group minimum has no order: any number in range passes beside any limits.
    expect(checkSettings(typed({ pick_group_min_shared_jobs: "1000000" })).numbers).not.toBeNull();
  });

  it("fr18_an_order_error_waits_until_both_limits_are_numbers", () => {
    const check = checkSettings(typed({ fast_min_picks: "", medium_min_picks: "40" }));
    expect(check.errors).toEqual({ fast_min_picks: SETTING_NOT_IN_RANGE });
    expect(firstErrorField(check.errors)).toBe("fast_min_picks");
    expect(firstErrorField({ slow_min_picks: "x", pick_group_min_shared_jobs: "y" })).toBe("slow_min_picks");
  });

  it("fr18_same_values_have_nothing_to_save", () => {
    expect(sameAsStored(STORED, SETTINGS)).toBe(true);
    expect(sameAsStored(typed({ fast_min_picks: " 024 " }), SETTINGS)).toBe(true);
    expect(sameAsStored(typed({ fast_min_picks: "30" }), SETTINGS)).toBe(false);
    expect(sameAsStored(typed({ fast_min_picks: "" }), SETTINGS)).toBe(false);
    expect(isUntouched(STORED, SETTINGS)).toBe(true);
    expect(isUntouched(typed({ fast_min_picks: "024" }), SETTINGS)).toBe(false);
  });
});

describe("fr18 settings ranges", () => {
  it("fr18_ranges_follow_the_typed_limits_by_plain_arithmetic", () => {
    expect(liveRanges(STORED)).toEqual({
      fast: "24 or more picks",
      medium: "6–23 picks",
      slow: "1–5 picks",
      dead: "0 picks",
      pick_group: "5 or more shared jobs",
    });
    expect(liveRanges(typed({ fast_min_picks: "30" }))).toMatchObject({ fast: "30 or more picks", medium: "6–29 picks" });
    expect(liveRanges(typed({ fast_min_picks: "7", slow_min_picks: "3" }))).toMatchObject({
      medium: "6 picks",
      slow: "3–5 picks",
      dead: "0–2 picks",
    });
    expect(liveRanges(typed({ fast_min_picks: "1000000", pick_group_min_shared_jobs: "4" }))).toMatchObject({
      fast: "1,000,000 or more picks",
      medium: "6–999,999 picks",
      pick_group: "4 or more shared jobs",
    });
  });

  it("fr18_a_row_without_two_ordered_numbers_has_no_range", () => {
    expect(liveRanges(typed({ fast_min_picks: "" }))).toMatchObject({ fast: null, medium: null, slow: "1–5 picks" });
    expect(liveRanges(typed({ fast_min_picks: "6" }))).toMatchObject({ fast: "6 or more picks", medium: null });
    expect(liveRanges(typed({ slow_min_picks: "9" }))).toMatchObject({ slow: null, dead: "0–8 picks" });
    expect(liveRanges(typed({ slow_min_picks: "x", pick_group_min_shared_jobs: "0" }))).toMatchObject({
      slow: null,
      dead: null,
      pick_group: null,
    });
  });
});

describe("fr18 settings command", () => {
  it("fr18_save_sends_one_set_analysis_settings_command_with_the_four_numbers", async () => {
    const numbers = checkSettings(typed({ fast_min_picks: "30" })).numbers!;
    expect(settingsCommand(numbers)).toEqual({
      type: "set_analysis_settings",
      fast_min_picks: 30,
      medium_min_picks: 6,
      slow_min_picks: 1,
      pick_group_min_shared_jobs: 5,
    });
    const events: CommandEvent[] = [{ type: "settings_changed", parts_reclassified: 36, pick_groups: 127 }];
    const send = vi.fn(async (): Promise<SendResult> => ({ outcome: "confirmed", events, notified: false }));
    const notify = vi.fn();
    const result = await sendSettings(send, numbers, notify);
    expect(send).toHaveBeenCalledExactlyOnceWith(settingsCommand(numbers));
    expect(result.outcome).toBe("confirmed");
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      "Settings saved. 36 parts changed movement class. The plan has 127 pick groups.",
    );
  });

  it("fr18_the_toast_words_the_servers_event", () => {
    expect(settingsSavedToast({ type: "settings_changed", parts_reclassified: 1, pick_groups: 1 })).toBe(
      "Settings saved. 1 part changed movement class. The plan has 1 pick group.",
    );
    expect(settingsSavedToast({ type: "settings_changed", parts_reclassified: 0, pick_groups: 1540 })).toBe(
      "Settings saved. 0 parts changed movement class. The plan has 1,540 pick groups.",
    );
    expect(settingsSavedToast(undefined)).toBe("The settings were already saved.");
  });

  it("fr18_a_save_the_server_did_not_confirm_is_not_toasted", async () => {
    const numbers = checkSettings(STORED).numbers!;
    const notify = vi.fn();
    for (const outcome of ["dropped", "busy"] as const) {
      const send = vi.fn(async (): Promise<SendResult> => ({ outcome, events: [], notified: false }));
      expect((await sendSettings(send, numbers, notify)).outcome).toBe(outcome);
    }
    expect(notify).not.toHaveBeenCalled();
  });
});

describe("fr18 settings draft", () => {
  const THIRTY = typed({ fast_min_picks: "30" });
  const NUMBERS = checkSettings(THIRTY).numbers!;
  const answers = (outcome: SendResult["outcome"], events: CommandEvent[] = []) =>
    vi.fn(async (): Promise<SendResult> => ({ outcome, events, notified: false }));

  it("fr18_typed_numbers_are_kept_per_plan_outside_the_page", () => {
    expect(getSettingsDraft(PLAN_ID)).toBeNull();
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    // Still there for whoever reads it next: the page that comes back in the same tab.
    expect(getSettingsDraft(PLAN_ID)).toBe(THIRTY);
    expect(getSettingsDraft(OTHER_PLAN_ID)).toBeNull();
    typeSettingsDraft(OTHER_PLAN_ID, typed({ slow_min_picks: "2" }), SETTINGS);
    expect(getSettingsDraft(PLAN_ID)).toBe(THIRTY);
  });

  it("fr18_text_typed_back_to_the_plans_own_numbers_is_no_draft", () => {
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    typeSettingsDraft(PLAN_ID, STORED, SETTINGS);
    expect(getSettingsDraft(PLAN_ID)).toBeNull();
    // "024" is not what the plan put there: it is kept, so Discard changes has something to discard.
    typeSettingsDraft(PLAN_ID, typed({ fast_min_picks: "024" }), SETTINGS);
    expect(getSettingsDraft(PLAN_ID)).toEqual(typed({ fast_min_picks: "024" }));
  });

  it("fr18_the_page_hears_every_change_of_the_draft", () => {
    const listener = vi.fn();
    const stop = subscribeSettingsDrafts(listener);
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    clearSettingsDraft(PLAN_ID);
    expect(listener).toHaveBeenCalledTimes(2);
    clearSettingsDraft(PLAN_ID); // nothing to drop: nothing to hear
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("fr18_a_confirmed_save_drops_the_draft", async () => {
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    const notify = vi.fn();
    const send = answers("confirmed", [{ type: "settings_changed", parts_reclassified: 36, pick_groups: 127 }]);
    expect((await saveSettingsDraft(PLAN_ID, send, NUMBERS, notify)).outcome).toBe("confirmed");
    expect(send).toHaveBeenCalledExactlyOnceWith(settingsCommand(NUMBERS));
    expect(notify).toHaveBeenCalledOnce();
    expect(getSettingsDraft(PLAN_ID)).toBeNull();
  });

  it("fr18_a_save_the_server_refused_keeps_the_typed_numbers", async () => {
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    for (const outcome of ["dropped", "busy"] as const) {
      await saveSettingsDraft(PLAN_ID, answers(outcome), NUMBERS, vi.fn());
      expect(getSettingsDraft(PLAN_ID)).toBe(THIRTY);
    }
  });

  it("fr18_discard_changes_drops_the_draft", () => {
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    typeSettingsDraft(OTHER_PLAN_ID, THIRTY, SETTINGS);
    discardSettingsDraft(PLAN_ID);
    expect(getSettingsDraft(PLAN_ID)).toBeNull();
    expect(getSettingsDraft(OTHER_PLAN_ID)).toBe(THIRTY);
  });

  it("fr18_a_reset_made_from_the_page_drops_the_draft_and_resets_the_plan", async () => {
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    const notify = vi.fn();
    const send = answers("confirmed", [{ type: "plan_reset", moves_removed: 2 }]);
    const result = await resetFromSettings(PLAN_ID, send, notify);
    expect(result.outcome).toBe("confirmed");
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "reset" });
    expect(notify).toHaveBeenCalledExactlyOnceWith("Plan reset. 2 moves removed; marks kept. The next run is round 1.");
    expect(getSettingsDraft(PLAN_ID)).toBeNull();
  });

  it("fr18_a_plan_whose_settings_are_locked_has_no_draft", () => {
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    dropDraftWhenLocked(PLAN_ID, true);
    expect(getSettingsDraft(PLAN_ID)).toBe(THIRTY);
    dropDraftWhenLocked(PLAN_ID, false);
    expect(getSettingsDraft(PLAN_ID)).toBeNull();
  });

  it("fr18_the_form_opens_on_the_draft_with_save_enabled_when_the_planner_comes_back", () => {
    typeSettingsDraft(PLAN_ID, THIRTY, SETTINGS);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const effects = { notify: vi.fn(), navigate: vi.fn(), sessionExpired: vi.fn(async () => {}) };
    const markup = html(
      <QueryClientProvider client={queryClient}>
        <CommandsProvider client={new CommandClient(queryClient, effects)} effects={effects}>
          <SettingsEditor planId={PLAN_ID} summary={summary()} notify={vi.fn()} />
        </CommandsProvider>
      </QueryClientProvider>,
    );
    expect(input(markup, "fast_min_picks").attribute("value")).toBe("30");
    expect(input(markup, "medium_min_picks").attribute("value")).toBe("6");
    expect(text(markup)).toContain("30 or more picks");
    expect(text(markup)).toContain("6–29 picks");
    expect(markup).toMatch(/<button type="submit"[^>]*>Save<\/button>/);
    expect(markup).not.toContain("aria-disabled");
    // Another plan's form is untouched by this plan's draft.
    clearSettingsDraft(PLAN_ID);
    typeSettingsDraft(OTHER_PLAN_ID, THIRTY, SETTINGS);
    const own = html(
      <QueryClientProvider client={queryClient}>
        <CommandsProvider client={new CommandClient(queryClient, effects)} effects={effects}>
          <SettingsEditor planId={PLAN_ID} summary={summary()} notify={vi.fn()} />
        </CommandsProvider>
      </QueryClientProvider>,
    );
    expect(input(own, "fast_min_picks").attribute("value")).toBe("24");
  });
});

describe("fr18 settings form", () => {
  it("fr18_every_number_is_an_input_with_a_visible_label_and_its_range", () => {
    const markup = form();
    expect(markup).toMatch(/^<form[^>]*novalidate/i);
    expect(markup.match(/<input/g)).toHaveLength(4);
    for (const field of SETTINGS_FIELDS) {
      const { tag, attribute } = input(markup, field);
      const id = attribute("id")!;
      expect(markup).toContain(`<label for="${id}"`);
      expect(markup).toContain(`>${SETTINGS_FIELD_LABELS[field]}</label>`);
      expect(attribute("value")).toBe(STORED[field]);
      expect(attribute("type")).toBe("text");
      expect(attribute("inputMode")).toBe("numeric");
      expect(attribute("aria-describedby")).toBe(`${id}-range`);
      expect(tag).not.toContain("aria-invalid");
      expect(tag).not.toContain("readOnly");
    }
    expect(Object.values(SETTINGS_FIELD_LABELS)).toEqual([
      "Fast-moving: lowest number of picks",
      "Medium-moving: lowest number of picks",
      "Slow-moving: lowest number of picks",
      "Pick group: lowest number of shared jobs",
    ]);
    const body = text(markup);
    expect(body).toContain("Period 12 months");
    expect(body).toContain("24 or more picks");
    expect(body).toContain("6–23 picks");
    expect(body).toContain("1–5 picks");
    expect(body).toContain("Dead stock 0 picks");
    expect(body).toContain("5 or more shared jobs");
  });

  it("fr18_the_period_and_dead_stock_are_text_not_inputs", () => {
    const markup = form();
    expect(markup).not.toMatch(/<input[^>]*name="period_months"/);
    expect(markup).not.toMatch(/<input[^>]*name="dead/);
    expect(markup).toMatch(/data-field="dead"/);
  });

  it("fr18_the_ranges_follow_what_is_typed", () => {
    const body = text(form({ values: typed({ fast_min_picks: "30" }) }));
    expect(body).toContain("30 or more picks");
    expect(body).toContain("6–29 picks");
    expect(text(form({ values: typed({ fast_min_picks: "x" }) }))).toContain(`${NO_RANGE} `);
  });

  it("fr18_an_error_is_a_sentence_under_its_field_announced_through_aria_describedby", () => {
    const values = typed({ fast_min_picks: "6", pick_group_min_shared_jobs: "" });
    const markup = form({ values, errors: checkSettings(values).errors });
    const medium = input(markup, "medium_min_picks");
    const mediumId = medium.attribute("id")!;
    expect(medium.attribute("aria-invalid")).toBe("true");
    expect(medium.attribute("aria-describedby")).toBe(`${mediumId}-range ${mediumId}-error`);
    expect(markup).toContain(`<p id="${mediumId}-error"`);
    expect(text(markup)).toContain(MEDIUM_NOT_BELOW_FAST);
    const jobs = input(markup, "pick_group_min_shared_jobs");
    expect(jobs.attribute("aria-describedby")).toBe(`${jobs.attribute("id")}-range ${jobs.attribute("id")}-error`);
    expect(text(markup)).toContain(SETTING_NOT_IN_RANGE);
    // The fields without an error are not marked.
    expect(input(markup, "fast_min_picks").tag).not.toContain("aria-invalid");
    expect(input(markup, "slow_min_picks").tag).not.toContain("aria-invalid");
    expect(markup.match(/aria-invalid="true"/g)).toHaveLength(2);
  });

  it("fr18_nfr10_every_field_has_a_polite_live_error_slot_also_without_an_error", () => {
    // Enter in the failing field leaves the focus where it is, so `aria-describedby` alone would
    // say nothing: the sentence appears in a live region that was already in the page.
    const clean = form();
    expect(clean.match(/<div aria-live="polite" class="empty:-mt-1" data-input-error-slot=""><\/div>/g)).toHaveLength(4);

    const values = typed({ fast_min_picks: "6" });
    const markup = form({ values, errors: checkSettings(values).errors });
    const mediumId = input(markup, "medium_min_picks").attribute("id")!;
    expect(markup).toContain(`<div aria-live="polite" class="empty:-mt-1" data-input-error-slot=""><p id="${mediumId}-error"`);
    expect(markup.match(/<div aria-live="polite"[^>]*data-input-error-slot=""><\/div>/g)).toHaveLength(3);
    expect(markup).not.toContain('role="alert"');
  });

  it("fr18_save_and_discard_changes_are_enabled_once_the_numbers_differ", () => {
    const markup = form({ values: typed({ fast_min_picks: "30" }) });
    expect(markup).toMatch(new RegExp(`<button type="submit"[^>]*>${SETTINGS_SAVE}</button>`));
    expect(markup).toMatch(new RegExp(`<button type="button"[^>]*>${SETTINGS_DISCARD}</button>`));
    expect(markup).not.toContain("aria-disabled");
    expect([SETTINGS_SAVE, SETTINGS_DISCARD]).toEqual(["Save", "Discard changes"]);
  });

  it("fr18_save_is_aria_disabled_with_its_reason_while_the_numbers_are_the_plans_own", () => {
    const markup = form({ saveReason: SETTINGS_NO_CHANGES, discardReason: SETTINGS_NOTHING_TO_DISCARD });
    expect(markup).toMatch(/<button type="submit"[^>]*aria-disabled="true"[^>]*>Save<\/button>/);
    expect(markup).toMatch(/<button type="button"[^>]*aria-disabled="true"[^>]*>Discard changes<\/button>/);
    expect(markup).not.toMatch(/<button[^>]* disabled/);
    expect(text(markup)).toContain("No changes to save.");
    expect(text(markup)).toContain("No changes to discard.");
  });

  it("fr18_ad12_a_save_in_flight_disables_save_with_the_saving_reason", () => {
    const markup = form({
      values: typed({ fast_min_picks: "30" }),
      saveReason: SAVING_REASON,
      discardReason: SAVING_REASON,
      saving: true,
    });
    const save = markup.match(/<button type="submit"[^>]*>/)![0];
    expect(save).toContain('aria-disabled="true"');
    const tipId = save.match(/aria-describedby="([^"]*)"/)![1];
    expect(markup).toContain(`<span id="${tipId}" role="tooltip"`);
    expect(markup.match(/Saving the last change…/g)).toHaveLength(2);
    expect(markup.match(/<input[^>]*readOnly=""/gi)).toHaveLength(4);
  });

  it("fr18_typing_submitting_and_discarding_reach_the_page", () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const onDiscard = vi.fn();
    const tree = elements(
      SettingsFormBody({
        id: "settings",
        periodMonths: 12,
        values: STORED,
        errors: {},
        saveReason: undefined,
        discardReason: undefined,
        onChange,
        onSubmit,
        onDiscard,
      }),
    );
    const formElement = tree.find((element) => element.type === "form")!;
    expect(formElement.props.onSubmit).toBe(onSubmit);
    const buttons = tree.filter((element) => element.type === Button);
    expect(buttons.map((button) => button.props.children)).toEqual([SETTINGS_SAVE, SETTINGS_DISCARD]);
    expect(buttons[0].props.type).toBe("submit");
    (buttons[1].props.onClick as () => void)();
    expect(onDiscard).toHaveBeenCalledOnce();
    const inputs = tree.filter((element) => element.type === Input);
    expect(inputs.map((element) => element.props.id)).toEqual(SETTINGS_FIELDS.map((field) => `settings-${field}`));
    expect(inputs.map((element) => element.props.name)).toEqual([...SETTINGS_FIELDS]);
    (inputs[0].props.onChange as (event: unknown) => void)({ currentTarget: { value: "30" } });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("fast_min_picks", "30");
  });
});

describe("fr18 settings locked", () => {
  it("fr18_a_plan_with_work_shows_the_numbers_read_only_with_the_reason_and_reset", () => {
    const { list, button, props } = locked();
    expect(list.props.settings).toBe(props.summary.settings);
    expect(button.props.children).toBe(RESET_ITEM);
    expect(button.props.disabledReason).toBeUndefined();
    const markup = html(SettingsLockedView(props));
    expect(markup).not.toContain("<input");
    expect(markup).toMatch(/^<dl/);
    expect(text(markup)).toContain("Fast-moving 24 or more picks");
    expect(text(markup)).toContain(SETTINGS_LOCKED);
    expect(SETTINGS_LOCKED).toBe(
      "The settings can be changed only before the first run or move. Reset the plan to change them.",
    );
    expect(markup).toMatch(/<button[^>]*>Reset…<\/button>/);
  });

  it("fr18_uxdr16_reset_asks_the_shared_destructive_confirm_with_the_servers_move_count", () => {
    const { button, props } = locked();
    (button.props.onClick as () => void)();
    expect(props.onDialogOpenChange).toHaveBeenCalledExactlyOnceWith(true);
    const { dialog, props: open } = locked({ dialogOpen: true });
    expect(dialog.props).toMatchObject({
      open: true,
      title: "Reset plan",
      description: resetQuestion(18),
      confirmLabel: "Reset plan",
      destructive: true,
    });
    expect(open.onConfirm).not.toHaveBeenCalled();
    (dialog.props.onConfirm as () => void)();
    expect(open.onConfirm).toHaveBeenCalledOnce();
  });

  it("fr18_closing_the_confirm_returns_focus_to_reset", () => {
    const { dialog, props } = locked({ dialogOpen: true });
    const event = { preventDefault: vi.fn() };
    (dialog.props.onCloseAutoFocus as (event: unknown) => void)(event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(props.resetButton!.current!.focus).toHaveBeenCalledOnce();
  });

  it("fr18_ad12_reset_is_disabled_with_the_reason_while_a_change_is_saving", () => {
    const { button, props } = locked({ savingReason: SAVING_REASON });
    expect(button.props.disabledReason).toBe(SAVING_REASON);
    expect(html(SettingsLockedView(props))).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Reset…<\/button>/);
  });
});

describe("fr18 settings view", () => {
  const formProps = { values: STORED, errors: {}, saveReason: SETTINGS_NO_CHANGES, discardReason: SETTINGS_NOTHING_TO_DISCARD };
  const lockedProps = { savingReason: undefined, dialogOpen: false, onDialogOpenChange: () => {}, onConfirm: () => {} };

  it("fr18_the_plan_summary_decides_whether_the_numbers_are_editable", () => {
    const editable = html(<SettingsView summary={summary()} form={formProps} locked={lockedProps} />);
    expect(editable.match(/<input/g)).toHaveLength(4);
    expect(editable).not.toContain(SETTINGS_LOCKED);
    expect(editable).not.toContain("Reset…");

    const worked = summary({ settings_editable: false, move_count: 2 });
    const readOnly = html(<SettingsView summary={worked} form={formProps} locked={lockedProps} />);
    expect(readOnly).not.toContain("<input");
    expect(readOnly).not.toContain(">Save<");
    expect(readOnly).toContain(SETTINGS_LOCKED);
    expect(readOnly).toContain("Reset…");
  });

  it("fr18_both_states_say_a_change_reaches_this_plan_only", () => {
    expect(SETTINGS_THIS_PLAN_ONLY).toBe(
      "Changes apply to this plan only. A new plan starts with the values in the config file.",
    );
    for (const state of [summary(), summary({ settings_editable: false })]) {
      const markup = html(<SettingsView summary={state} form={formProps} locked={lockedProps} />);
      expect(markup).toContain(">Settings</h1>");
      expect(markup).toContain(SETTINGS_THIS_PLAN_ONLY);
    }
  });
});

describe("fr18 settings editor", () => {
  function editor(client: CommandClient, queryClient: QueryClient, state: PlanSummary) {
    return html(
      <QueryClientProvider client={queryClient}>
        <CommandsProvider
          client={client}
          effects={{ notify: vi.fn(), navigate: vi.fn(), sessionExpired: vi.fn(async () => {}) }}
        >
          <SettingsEditor planId={PLAN_ID} summary={state} notify={vi.fn()} />
        </CommandsProvider>
      </QueryClientProvider>,
    );
  }

  function clients() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const effects = { notify: vi.fn(), navigate: vi.fn(), sessionExpired: vi.fn(async () => {}) };
    return { queryClient, client: new CommandClient(queryClient, effects) };
  }

  it("fr18_the_form_opens_on_the_plans_own_numbers_with_nothing_to_save", () => {
    const { client, queryClient } = clients();
    const markup = editor(client, queryClient, summary());
    for (const field of SETTINGS_FIELDS) expect(input(markup, field).attribute("value")).toBe(STORED[field]);
    expect(markup).toMatch(/<button type="submit"[^>]*aria-disabled="true"[^>]*>Save<\/button>/);
    expect(text(markup)).toContain(SETTINGS_NO_CHANGES);
    expect(text(markup)).toContain(SETTINGS_NOTHING_TO_DISCARD);
    expect(markup).not.toContain("aria-invalid");
  });

  it("fr18_ad12_a_save_in_flight_shows_save_aria_disabled_with_saving_the_last_change", async () => {
    const { client, queryClient } = clients();
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    void client.send(PLAN_ID, settingsCommand(checkSettings(typed({ fast_min_picks: "30" })).numbers!));
    await Promise.resolve();
    expect(client.getState(PLAN_ID).pending).toBe(true);

    const markup = editor(client, queryClient, summary());
    expect(markup).toMatch(/<button type="submit"[^>]*aria-disabled="true"[^>]*>Save<\/button>/);
    expect(text(markup)).toContain("Saving the last change…");
    expect(text(markup)).not.toContain(SETTINGS_NO_CHANGES);
    expect(markup.match(/<input[^>]*readOnly=""/gi)).toHaveLength(4);
  });

  it("fr18_a_plan_with_work_opens_locked_with_reset", () => {
    const { client, queryClient } = clients();
    const markup = editor(client, queryClient, summary({ settings_editable: false, current_round: 1 }));
    expect(markup).not.toContain("<input");
    expect(text(markup)).toContain(SETTINGS_LOCKED);
    expect(markup).toMatch(/<button[^>]*>Reset…<\/button>/);
  });
});
