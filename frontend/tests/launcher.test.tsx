import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Dialog } from "radix-ui";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Button } from "@/components/common/button";
import { dismissToast, showToast } from "@/components/common/toast";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { type CommandEvent, PLANS_KEY, type PlanSummary, planSummaryKey } from "@/lib/api/plans";
import { CommandsProvider, SAVING_REASON, type SendResult } from "@/lib/commands";
import { applyAllQuestion, NO_OPEN_TO_APPLY, resetQuestion } from "@/lib/copy";
import {
  actionsHintExamples,
  BAND_ENTRIES,
  BEFORE_AFTER_ENTRY,
  LABELS_ENTRY,
  isLauncherShortcut,
  LAUNCHER_ACTIONS,
  LAUNCHER_STEPS,
  type LauncherAction,
  type LauncherContext,
  launcherResults,
  NO_MATCH,
  OVERVIEW_ENTRY,
  PLATE_ENTRIES,
  PLATES_LABEL,
  RESET_ACTION,
  SEARCH_PLACEHOLDER,
  STEP_CODES,
  stepCountLines,
  stepState,
} from "@/lib/launcher";
import { FLOW_STEPS, type StepKey } from "@/lib/view-state/steps";
import {
  NEW_PLAN_HREF,
  newPlanFromHref,
  planCategoriesHref,
  planLabelsHref,
  planSettingsHref,
  planStepHref,
  SAVED_PLANS_HREF,
} from "@/lib/view-state/urls";
import {
  entryTarget,
  isStepView,
  Launcher,
  LauncherBody,
  type LauncherBodyProps,
  LauncherClose,
  type LauncherResults,
  resolveActions,
} from "@/modules/launcher/launcher";

// The launcher drawer test (epic-6 retro item 51) sets the address bar; every other test renders
// `LauncherBody` and never reads it.
const nav = vi.hoisted(() => ({ path: "/", search: "", push: vi.fn() }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => nav.path,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: nav.push }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  nav.push.mockReset();
});

// Story 6.5 (UX-DR7, UX-DR8, UJ-8): the launcher's data lists, its pure helpers and the drawer
// body rendered to static markup (Vitest has no DOM, so keys and focus are covered in e2e).

const PLAN = "11111111-1111-4111-8111-111111111111";

function summary(fields: Partial<PlanSummary> = {}): PlanSummary {
  return {
    id: PLAN,
    name: "Spring layout",
    data_as_of: "2026-09-30",
    current_round: 1,
    apply_all_count: 4,
    best_locations: 120,
    empty_best_locations: 9,
    move_count: 0,
    undo_preview: null,
    class_counts: { fast: 312, medium: 400, slow: 500, dead: 333 },
    steps: [
      { key: "locations", checked: true, count: 2210 },
      { key: "best-locations", checked: false, count: null },
      { key: "recommendations", checked: false, count: null },
      { key: "categories", checked: false, count: null },
      { key: "pick-groups", checked: true, count: 87 },
      { key: "parts", checked: true, count: 1545 },
      { key: "move-list", checked: false, count: null },
    ],
    ...fields,
  } as PlanSummary;
}

function context(fields: Partial<LauncherContext> = {}): LauncherContext {
  return {
    planId: PLAN,
    summary: summary(),
    navigate: vi.fn(),
    send: vi.fn(async (): Promise<SendResult> => ({ outcome: "confirmed", events: [], notified: false })),
    notify: vi.fn(),
    ...fields,
  };
}

const [RUN, APPLY_ALL] = LAUNCHER_ACTIONS;
const OTHER = { id: "22222222-2222-4222-8222-222222222222", name: "Autumn trial" };

function text(markup: string): string {
  return markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

function body(
  props: {
    actions?: readonly LauncherAction[];
    query?: string;
    summary?: PlanSummary | null;
    currentStep?: StepKey | null;
  } = {},
) {
  const sum = props.summary === null ? undefined : (props.summary ?? summary());
  const resolved = sum ? resolveActions(props.actions ?? LAUNCHER_ACTIONS, context({ summary: sum })) : [];
  const results: LauncherResults = launcherResults(props.query ?? "", { actions: resolved, plans: [OTHER] });
  return renderToStaticMarkup(
    <LauncherBody
      planId={PLAN}
      currentStep={props.currentStep === null ? undefined : (props.currentStep ?? "parts")}
      summary={sum}
      plans={[OTHER]}
      results={results}
      query={props.query ?? ""}
      highlight={0}
      listboxId="results"
      optionId={(index) => `option-${index}`}
      onActivate={() => {}}
    />,
  );
}

/** The markup of the step or zone `role="group"` labelled `name` (up to the next group). */
function column(markup: string, name: string): string {
  const start = markup.indexOf(`role="group" aria-label="${name}"`);
  expect(start).toBeGreaterThanOrEqual(0);
  const next = markup.indexOf('role="group"', start + 1);
  return markup.slice(start, next < 0 ? undefined : next);
}

/** Every element in a component's returned tree (not rendering child components). */
function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...elements(node.props.children as ReactNode)];
}

describe("ux_dr7 launcher data", () => {
  it("ux_dr7_step_codes_in_flow_order", () => {
    expect(LAUNCHER_STEPS.map((step) => step.code)).toEqual(["LOC", "BST", "REC", "CAT", "GRP", "PRT", "MOV"]);
    expect(LAUNCHER_STEPS.map((step) => step.name)).toEqual([
      "Locations",
      "Best locations",
      "Recommendations",
      "Categories",
      "Pick groups",
      "Parts",
      "Move list",
    ]);
    expect(LAUNCHER_STEPS.map((step) => step.number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(LAUNCHER_STEPS.map((step) => step.key)).toEqual(FLOW_STEPS.map((step) => step.key));
    expect(STEP_CODES.categories).toBe("CAT");
    expect(planStepHref(PLAN, "categories")).toBe(planCategoriesHref(PLAN));
  });

  it("ux_dr7_band_plates_and_keyboard_lists", () => {
    expect(BAND_ENTRIES.map((entry) => [entry.code, entry.name, entry.href(PLAN)])).toEqual([
      ["SAV", "Saved plans", SAVED_PLANS_HREF],
      ["NEW", "New Plan", NEW_PLAN_HREF],
      ["NEW", "New Plan from this import", newPlanFromHref(PLAN)],
      ["SET", "Settings", planSettingsHref(PLAN)],
    ]);
    expect([OVERVIEW_ENTRY.code, OVERVIEW_ENTRY.name, OVERVIEW_ENTRY.href(PLAN)]).toEqual([
      "OVR",
      "Overview",
      `/plans/${PLAN}/overview`,
    ]);
    expect([BEFORE_AFTER_ENTRY.code, BEFORE_AFTER_ENTRY.name, BEFORE_AFTER_ENTRY.href(PLAN)]).toEqual([
      "B/A",
      "Before/after",
      `/plans/${PLAN}/before-after`,
    ]);
    expect([LABELS_ENTRY.code, LABELS_ENTRY.name, LABELS_ENTRY.href(PLAN)]).toEqual([
      "LBL",
      "Location labels",
      planLabelsHref(PLAN),
    ]);
    expect(LABELS_ENTRY.href(PLAN)).toBe(`/plans/${PLAN}/labels`);
    expect(LABELS_ENTRY.description).toBe("Print a QR label for every part stocked in an aisle");
    // Overview and Before/after sit beside LBL, not among the step columns (regrouped 2026-12-02).
    expect(PLATE_ENTRIES.map((entry) => entry.code)).toEqual(["OVR", "B/A", "LBL"]);
    expect(PLATES_LABEL).toBe("Views");
    expect(SEARCH_PLACEHOLDER).toBe("Search features, actions and plans");
  });

  it("ux_dr7_ctrl_or_cmd_k_is_the_shortcut", () => {
    const key = (fields: Partial<KeyboardEvent>) =>
      isLauncherShortcut({ key: "k", code: "KeyK", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...fields });
    expect(key({ ctrlKey: true })).toBe(true);
    expect(key({ metaKey: true })).toBe(true);
    expect(key({ ctrlKey: true, key: "K" })).toBe(true);
    expect(key({})).toBe(false);
    expect(key({ ctrlKey: true, altKey: true })).toBe(false);
    expect(key({ ctrlKey: true, key: "j", code: "KeyJ" })).toBe(false);
    // A non-Latin layout (Cyrillic "л" on the K key) still matches by key position.
    expect(key({ ctrlKey: true, key: "л" })).toBe(true);
    // Ctrl+Shift+K stays the browser's (Firefox web console).
    expect(key({ ctrlKey: true, shiftKey: true, key: "K" })).toBe(false);
  });
});

describe("ux_dr7 step state and counts", () => {
  it("ux_dr7_step_state_all_five", () => {
    const sum = summary();
    expect(stepState("parts", "parts", sum)).toBe("You are here");
    expect(stepState("move-list", "parts", sum)).toBe("Output");
    // Categories is never done: its rules are shared by every plan.
    expect(stepState("categories", "parts", sum)).toBe("Keyword rules and aisle categories");
    expect(stepState("categories", "categories", sum)).toBe("You are here");
    expect(stepState("locations", "parts", sum)).toBe("Done");
    expect(stepState("best-locations", "parts", sum)).toBe("Not done yet");
    // Before the summary loads nothing is known to be done.
    expect(stepState("locations", "parts")).toBe("Not done yet");
  });

  it("ux_dr7_ad3_count_lines_for_every_step", () => {
    const sum = summary();
    expect(stepCountLines("parts", sum)).toEqual(["1,545 parts", "312 fast-moving"]);
    expect(stepCountLines("locations", sum)).toEqual(["2,210 locations"]);
    expect(stepCountLines("pick-groups", sum)).toEqual(["87 pick groups"]);
    expect(stepCountLines("best-locations", sum)).toEqual(["120 best · 9 empty"]);
    expect(stepCountLines("recommendations", sum)).toEqual(["Round 1 · 4 to apply"]);
    expect(stepCountLines("categories", sum)).toEqual([]);
    expect(stepCountLines("move-list", sum)).toEqual([]);
  });
});

describe("ux_dr8 launcher search", () => {
  const actions = resolveActions(LAUNCHER_ACTIONS, context());
  const plans = [OTHER, { id: "3", name: "Recount" }];

  it("ux_dr8_blank_query_shows_the_columns", () => {
    expect(launcherResults("", { actions, plans })).toBeNull();
    expect(launcherResults("   ", { actions, plans })).toBeNull();
  });

  it("ux_dr8_groups_in_order_case_insensitive", () => {
    const groups = launcherResults("REC", { actions, plans }) ?? [];
    expect(groups.map((group) => group.label)).toEqual(["Steps", "Actions", "Saved plans"]);
    expect(groups[0].items.map((item) => item.id)).toEqual(["step:recommendations"]);
    // "Run round 2" matches through its keyword "run recommendations".
    expect(groups[1].items.map((item) => item.id)).toEqual(["action:run-recommendations"]);
    expect(groups[2].items.map((item) => item.id)).toEqual(["plan:3"]);

    const mov = launcherResults("  mov ", { actions, plans }) ?? [];
    expect(mov.map((group) => group.label)).toEqual(["Steps", "Actions"]);
    expect(mov[0].items[0]).toMatchObject({ kind: "step", step: { code: "MOV", name: "Move list" } });
    // "Undo last move" (Story 7.3) matches through its keyword.
    expect(mov[1].items.map((item) => item.id)).toEqual(["action:undo-last-move"]);
  });

  it("ux_dr8_actions_then_band_entries_by_code_and_name", () => {
    const groups = launcherResults("new", { actions, plans }) ?? [];
    expect(groups.map((group) => group.label)).toEqual(["Actions"]);
    expect(groups[0].items.map((item) => item.id)).toEqual(["band:new-plan", "band:new-plan-from-import"]);
    const run = launcherResults("run", { actions, plans }) ?? [];
    expect(run.flatMap((group) => group.items.map((item) => item.id))).toEqual(["action:run-recommendations"]);
    const plan = launcherResults("autumn", { actions, plans }) ?? [];
    expect(plan).toEqual([{ label: "Saved plans", items: [{ kind: "plan", id: `plan:${OTHER.id}`, plan: OTHER }] }]);
  });

  it("ux_dr7_cat_is_found_by_code_and_category", () => {
    for (const query of ["CAT", "Category", "keyword rules"]) {
      const groups = launcherResults(query, { actions, plans }) ?? [];
      const ids = groups.flatMap((group) => group.items.map((item) => item.id));
      expect(ids).toContain("step:categories");
      expect(ids).not.toContain("band:categories");
      expect(groups.find((group) => group.items.some((item) => item.id === "step:categories"))?.label).toBe("Steps");
    }
  });

  it("ux_dr7_ovr_and_b_a_are_found_as_band_entries", () => {
    for (const [query, id] of [
      ["OVR", "band:overview"],
      ["overview", "band:overview"],
      ["B/A", "band:before-after"],
      ["before", "band:before-after"],
    ]) {
      const groups = launcherResults(query, { actions, plans }) ?? [];
      expect(groups.find((group) => group.items.some((item) => item.id === id))?.label).toBe("Actions");
      expect(groups.find((group) => group.label === "Steps")).toBeUndefined();
    }
  });

  it("fr48_lbl_is_found_by_code_and_keywords", () => {
    for (const query of ["LBL", "labels", "qr"]) {
      const groups = launcherResults(query, { actions, plans }) ?? [];
      const group = groups.find((candidate) => candidate.items.some((item) => item.id === "band:labels"));
      expect(group?.label).toBe("Actions");
    }
  });

  it("ux_dr8_no_match_sentence", () => {
    expect(launcherResults("xyz", { actions, plans })).toEqual([]);
    expect(NO_MATCH(" xyz ")).toBe("No feature or saved plan matches “xyz”.");
    expect(text(body({ query: "xyz" }))).toContain("No feature or saved plan matches “xyz”.");
  });
});

describe("ux_dr7 registered actions", () => {
  it("ux_dr7_run_label_keywords_and_saving_reason", () => {
    expect(RUN.id).toBe("run-recommendations");
    expect(RUN.label(context())).toBe("Run round 2");
    expect(RUN.keywords).toEqual(["run recommendations"]);
    expect(RUN.disabledReason?.(context())).toBeUndefined();
    expect(RUN.disabledReason?.(context({ savingReason: SAVING_REASON }))).toBe("Saving the last change…");
    expect(RUN.confirm).toBeUndefined();
  });

  it("ux_dr7_fr23_run_navigates_sends_and_announces", async () => {
    const event = { type: "run_done", round: 2, recommendations: 13, no_space: 4 } as CommandEvent;
    const ctx = context({ send: vi.fn(async (): Promise<SendResult> => ({ outcome: "confirmed", events: [event], notified: false })) });
    await RUN.run(ctx);
    expect(ctx.navigate).toHaveBeenCalledWith(planStepHref(PLAN, "recommendations"));
    expect(ctx.send).toHaveBeenCalledWith({ type: "run" });
    expect(ctx.notify).toHaveBeenCalledWith("Recommendations, round 2, 13 recommendations, 4 no space");
  });

  it("fr35_retro60_launcher_run_toast_replaces_the_move_toast", async () => {
    // The launcher's Run toasts (unchanged); showToast closes the move toast and its Undo first.
    const event = { type: "run_done", round: 2, recommendations: 13, no_space: 4 } as CommandEvent;
    const ctx = context({ send: vi.fn(async (): Promise<SendResult> => ({ outcome: "confirmed", events: [event], notified: false })) });
    await RUN.run(ctx);
    expect(ctx.notify).toHaveBeenCalledTimes(1);
    expect(vi.mocked(ctx.notify).mock.calls[0]).toEqual(["Recommendations, round 2, 13 recommendations, 4 no space"]);

    const order: string[] = [];
    const dismiss = vi.spyOn(toast, "dismiss").mockImplementation((id) => {
      order.push(id === undefined ? "dismiss all" : "dismiss one");
      return id ?? "";
    });
    const custom = vi.spyOn(toast, "custom").mockImplementation(() => {
      order.push("show");
      return 1;
    });
    try {
      showToast("Recommendations, round 2, 13 recommendations, 4 no space");
      dismissToast();
      expect(order).toEqual(["dismiss all", "show", "dismiss all"]);
    } finally {
      dismiss.mockRestore();
      custom.mockRestore();
    }
  });

  it("ux_dr16_fr30_apply_all_disabled_reasons_and_confirm", () => {
    expect(APPLY_ALL.label(context())).toBe("Apply all (4)…");
    const none = context({ summary: summary({ apply_all_count: 0 }), savingReason: SAVING_REASON });
    expect(APPLY_ALL.disabledReason?.(none)).toBe(NO_OPEN_TO_APPLY);
    expect(NO_OPEN_TO_APPLY).toBe("No open recommendations to apply.");
    expect(APPLY_ALL.disabledReason?.(context({ savingReason: SAVING_REASON }))).toBe(SAVING_REASON);
    expect(APPLY_ALL.disabledReason?.(context())).toBeUndefined();
    expect(APPLY_ALL.confirm?.(context())).toEqual({
      title: "Apply all",
      description: applyAllQuestion(4, 1),
      confirmLabel: "Apply all",
      destructive: false,
    });
  });

  it("ux_dr16_fr30_apply_all_sends_and_toasts", async () => {
    const event = { type: "apply_all_done", applied: [1, 2], skipped: [] } as unknown as CommandEvent;
    const ctx = context({ send: vi.fn(async (): Promise<SendResult> => ({ outcome: "confirmed", events: [event], notified: false })) });
    await APPLY_ALL.run(ctx);
    expect(ctx.navigate).toHaveBeenCalledWith(planStepHref(PLAN, "recommendations"));
    expect(ctx.send).toHaveBeenCalledWith({ type: "apply_all" });
    expect(ctx.notify).toHaveBeenCalledWith("Applied 2 recommendations from round 1.");
  });

  it("ux_dr16_fr30_retro42_apply_all_that_applies_nothing_toasts_it", async () => {
    const ctx = context({ send: vi.fn(async (): Promise<SendResult> => ({ outcome: "confirmed", events: [], notified: false })) });
    await APPLY_ALL.run(ctx);
    expect(ctx.notify).toHaveBeenCalledWith("Nothing applied: the recommendations are outdated or kept in place.");
  });

  it("fr35_uxdr38_reset_label_confirm_and_saving_reason", () => {
    expect(LAUNCHER_ACTIONS.map((action) => action.id)).toEqual([
      "run-recommendations",
      "apply-all",
      "undo-last-move",
      "reset",
    ]);
    expect(LAUNCHER_ACTIONS.at(-1)).toBe(RESET_ACTION);
    expect(RESET_ACTION.id).toBe("reset");
    expect(RESET_ACTION.label(context())).toBe("Reset…");
    expect(RESET_ACTION.keywords).toEqual(["reset plan"]);
    expect(RESET_ACTION.disabledReason?.(context())).toBeUndefined();
    expect(RESET_ACTION.disabledReason?.(context({ savingReason: SAVING_REASON }))).toBe(SAVING_REASON);
    expect(RESET_ACTION.confirm?.(context({ summary: summary({ move_count: 18 }) }))).toEqual({
      title: "Reset plan",
      description: resetQuestion(18),
      confirmLabel: "Reset plan",
      destructive: true,
    });
  });

  it("fr35_uxdr38_reset_navigates_sends_and_toasts", async () => {
    const event = { type: "plan_reset", moves_removed: 2 } as CommandEvent;
    const ctx = context({ send: vi.fn(async (): Promise<SendResult> => ({ outcome: "confirmed", events: [event], notified: false })) });
    await RESET_ACTION.run(ctx);
    expect(ctx.navigate).toHaveBeenCalledWith(planStepHref(PLAN, "recommendations"));
    expect(ctx.send).toHaveBeenCalledWith({ type: "reset" });
    expect(ctx.notify).toHaveBeenCalledWith("Plan reset. 2 moves removed; marks kept. The next run is round 1.");
  });

  it("fr35_uxdr38_reset_noop_toasts_0_moves", async () => {
    const ctx = context();
    await RESET_ACTION.run(ctx);
    expect(ctx.notify).toHaveBeenCalledWith("Plan reset. 0 moves removed; marks kept. The next run is round 1.");
  });
});

describe("uj8 launcher drawer", () => {
  it("uj8_seven_columns_with_state_and_counts", () => {
    const markup = body();
    expect(FLOW_STEPS).toHaveLength(7);
    for (const step of FLOW_STEPS) expect(markup).toContain(`role="group" aria-label="${step.name}"`);
    // The columns come in flow order: Locations first, Move list last.
    const at = FLOW_STEPS.map((step) => markup.indexOf(`role="group" aria-label="${step.name}"`));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    for (const name of ["Overview", "Before/after"]) expect(markup).not.toContain(`role="group" aria-label="${name}"`);
    const parts = text(column(markup, "Parts"));
    expect(parts).toContain("PRT");
    expect(parts).toContain("You are here");
    expect(parts).toContain("1,545 parts");
    expect(text(column(markup, "Recommendations"))).toContain("Round 1 · 4 to apply");
    expect(text(column(markup, "Move list"))).toContain("Output");
    const categories = column(markup, "Categories");
    expect(categories).toContain(`href="${planCategoriesHref(PLAN)}"`);
    expect(text(categories)).toMatch(/4 CAT Categories Keyword rules and aisle categories (<div )?$/);
    const plates = column(markup, PLATES_LABEL);
    expect(plates).not.toContain("aria-disabled");
    expect(text(plates)).not.toContain("Coming in stage 2");
    expect(text(markup)).toContain("Autumn trial");
    expect(text(markup)).toContain("Data as of 2026-09-30 · round 1");
    // The Keyboard box was removed from the drawer (2026-12-06).
    expect(markup).not.toContain('aria-label="Keyboard"');
  });

  it("fr48_ovr_b_a_and_lbl_are_active_links", () => {
    const plates = column(body(), PLATES_LABEL);
    expect(plates).not.toContain("<button");
    const links = plates
      .split("<a")
      .slice(1)
      .map((link) => link.slice(0, link.indexOf("</a>")));
    expect(links).toHaveLength(3);
    const [ovr, beforeAfter, lbl] = links;
    // The views links are text-only: the name, no code (OVR, B/A and LBL still find them in search).
    expect(ovr).toContain(`href="${planStepHref(PLAN, "overview")}"`);
    const name = (link: string) => text(link.slice(link.indexOf(">") + 1)).trim();
    expect(name(ovr)).toBe("Overview");
    expect(beforeAfter).toContain(`href="${planStepHref(PLAN, "before-after")}"`);
    expect(name(beforeAfter)).toBe("Before/after");
    expect(lbl).toContain(`href="${planLabelsHref(PLAN)}"`);
    expect(name(lbl)).toBe("Location labels");
    expect(text(plates)).toContain("Pages beside the steps, not steps themselves");
    for (const link of links) {
      expect(link).not.toContain("aria-disabled");
      expect(text(link)).not.toContain("Coming in stage 2");
    }
  });

  it("uj8_before_the_summary_columns_show_links_and_states_only", () => {
    const markup = body({ summary: null });
    expect(text(column(markup, "Parts"))).toContain("You are here");
    expect(text(markup)).not.toContain("parts ");
    expect(text(markup)).not.toContain("Run round");
  });

  it("uj8_the_columns_list_no_actions", () => {
    const markup = body();
    // Each step column holds its link, state and counts only: no action buttons, no action labels.
    for (const step of FLOW_STEPS) expect(column(markup, step.name)).not.toContain("<button");
    const rec = text(column(markup, "Recommendations"));
    // Nothing follows the count line (the slice ends in the next column's opening `<div `).
    expect(rec).toMatch(/REC Recommendations Not done yet Round 1 · 4 to apply (<div )?$/);
    for (const label of ["Run round", "Apply all", "Undo last move", "Reset…"]) expect(text(markup)).not.toContain(label);
  });

  it("uj8_apply_all_with_none_open_is_aria_disabled_with_its_reason", () => {
    const found = body({ summary: summary({ apply_all_count: 0 }), query: "apply all" });
    expect(found).toMatch(/role="option" aria-selected="true" aria-disabled="true"[^>]*>.*Apply all \(0\)…/);
    expect(text(found)).toContain(NO_OPEN_TO_APPLY);
  });

  it("uj8_a_registered_action_is_found_by_search_without_launcher_changes", () => {
    const extra: LauncherAction = {
      id: "test-extra",
      label: () => "Extra test action",
      keywords: ["zebra"],
      run: () => {},
    };
    const actions = [...LAUNCHER_ACTIONS, extra];
    expect(text(body({ actions }))).not.toContain("Extra test action");
    const found = body({ actions, query: "zebra" });
    expect(found).toContain('role="listbox"');
    expect(found).toMatch(/role="option" aria-selected="true"[^>]*>.*Extra test action/);
  });

  it("uj8_results_listbox_highlights_the_first_option", () => {
    const markup = body({ query: "mov" });
    expect(markup).toContain('id="option-0" role="option" aria-selected="true"');
    expect(text(markup)).toContain("MOV Move list");
  });
});

/** The where-you-are sentence's text (tags dropped without adding spaces). */
function sentence(markup: string): string {
  const match = /<p[^>]*>(You are .*?|<span[^>]*>The steps .*?)<\/p>/.exec(markup);
  return (match?.[1] ?? "").replace(/<[^>]+>/g, "");
}

describe("ux_dr7 floor markings", () => {
  it("ux_dr7_sentence_on_a_step_names_the_step_and_the_plan", () => {
    expect(sentence(body({ currentStep: "recommendations" }))).toBe(
      "You are at step 3 of 7, Recommendations, in the plan Spring layout. The steps run left to right along the tape.",
    );
  });

  it("ux_dr7_sentence_off_a_step_names_the_plan_only", () => {
    const markup = body({ currentStep: null });
    expect(sentence(markup)).toBe("You are in the plan Spring layout. The steps run left to right along the tape.");
    // Off a step no link is current and no marker says "You are here".
    expect(markup).not.toContain('aria-current="step"');
    expect(markup).not.toContain('data-tag="You are here"');
  });

  it("ux_dr7_sentence_without_the_summary_leaves_out_the_plan", () => {
    const markup = body({ currentStep: "recommendations", summary: null });
    expect(sentence(markup)).toBe("You are at step 3 of 7, Recommendations. The steps run left to right along the tape.");
    // No Plan block until the summary loads; the steps still link and show their state.
    expect(text(markup)).not.toContain("Data as of");
    expect(text(markup)).not.toContain("Spring layout");
    expect(column(markup, "Recommendations")).toContain(`href="${planStepHref(PLAN, "recommendations")}"`);
  });

  it("ux_dr7_the_current_step_link_is_aria_current_on_the_plate", () => {
    const markup = body({ currentStep: "recommendations" });
    expect(markup).toContain('<p id="launcher-where"');
    const rec = column(markup, "Recommendations");
    expect(rec).toMatch(/<a [^>]*aria-current="step"/);
    expect(rec).toContain('data-tag="You are here"');
    expect(markup.match(/aria-current="step"/g)).toHaveLength(1);
    for (const step of FLOW_STEPS.filter((candidate) => candidate.key !== "recommendations")) {
      expect(column(markup, step.name)).not.toContain("aria-current");
    }
    // One link per step covers the whole marking: number, code, name, state, counts; the marker is hidden.
    expect(rec.match(/<a /g)).toHaveLength(1);
    expect(text(rec.slice(rec.indexOf("<a "), rec.indexOf("</a>")))).toMatch(
      /^ 3 REC Recommendations You are here Round 1 · 4 to apply $/,
    );
    expect(rec).toMatch(/^role="group" aria-label="Recommendations"[^>]*><span aria-hidden="true"/);
  });

  it("ux_dr7_switch_plan_holds_the_other_plans_then_the_band_entries", () => {
    const markup = body();
    expect(text(markup)).toContain("Plan Spring layout Data as of 2026-09-30 · round 1");
    const switchPlan = column(markup, "Switch plan");
    const links = switchPlan
      .split("<a")
      .slice(1)
      .map((link) => link.slice(0, link.indexOf("</a>")));
    expect(links.map((link) => text(link.slice(link.indexOf(">") + 1)).trim())).toEqual([
      "Autumn trial",
      ...BAND_ENTRIES.map((entry) => entry.name),
    ]);
    expect(links.map((link) => /href="([^"]+)"/.exec(link)?.[1])).toEqual([
      `/plans/${OTHER.id}`,
      ...BAND_ENTRIES.map((entry) => entry.href(PLAN)),
    ]);
    for (const code of ["SAV", "NEW", "SET"]) expect(text(switchPlan)).not.toContain(code);
    // The open plan is not a link.
    expect(markup).not.toContain(`href="/plans/${PLAN}"`);
  });

  it("ux_dr7_hint_run_example_follows_the_plans_round", () => {
    expect(actionsHintExamples(0)).toBe("Try “round 1”, “apply all”, “undo” or “reset”.");
    expect(actionsHintExamples(1)).toBe("Try “round 2”, “apply all”, “undo” or “reset”.");
    // Each run example finds the run action of that plan.
    for (const round of [0, 1]) {
      const actions = resolveActions(LAUNCHER_ACTIONS, context({ summary: summary({ current_round: round }) }));
      const example = /“(round \d+)”/.exec(actionsHintExamples(round))?.[1] ?? "";
      const ids = (launcherResults(example, { actions, plans: [] }) ?? []).flatMap((group) => group.items.map((item) => item.id));
      expect(ids).toContain("action:run-recommendations");
    }
    // Before the summary gives the round, the run example is left out.
    expect(actionsHintExamples()).toBe("Try “apply all”, “undo” or “reset”.");
  });

  it("ux_dr7_no_sentence_off_a_step_before_the_summary", () => {
    const markup = body({ currentStep: null, summary: null });
    expect(markup).not.toContain('id="launcher-where"');
    expect(text(markup)).not.toContain("along the tape");
  });

  it("ux_dr7_close_button_with_its_esc_hint", () => {
    const markup = renderToStaticMarkup(
      <Dialog.Root open>
        <LauncherClose />
      </Dialog.Root>,
    );
    expect(markup).toMatch(/^<button type="button" aria-keyshortcuts="Escape"/);
    expect(markup).toMatch(/<kbd aria-hidden="true"[^>]*>Esc<\/kbd>/);
    expect(markup).toContain("<span>Close</span>");
    expect(markup.match(/<button/g)).toHaveLength(1);
  });
});

describe("ux_dr16 confirm dialog", () => {
  const props = {
    open: true,
    onOpenChange: () => {},
    title: "Apply all",
    description: "Apply?",
    confirmLabel: "Apply all",
    onConfirm: () => {},
  };
  const confirmVariant = (node: ReactNode) =>
    elements(node).find((element) => element.type === Button && element.props.variant !== "tertiary")?.props.variant;

  it("ux_dr16_destructive_by_default_primary_when_not", () => {
    expect(confirmVariant(ConfirmDialog(props))).toBe("destructive");
    expect(confirmVariant(ConfirmDialog({ ...props, destructive: false }))).toBe("primary");
  });
});

// Epic-6 retro item 51: the entry of the step on screen keeps the page as it is, and opening the
// drawer refetches the saved plans.
describe("retro51 launcher hand-offs", () => {
  const HERE = `/plans/${PLAN}/locations?aisle=3&part=P`;
  const stepItem = (key: StepKey) => {
    const step = LAUNCHER_STEPS.find((candidate) => candidate.key === key);
    if (!step) throw new Error(key);
    return { kind: "step" as const, id: `step:${key}`, step };
  };

  /** The step link's `href` in a step column (`&` as the markup escapes it). */
  const stepHref = (markup: string, name: string) => /<a [^>]*href="([^"]+)"/.exec(column(markup, name))?.[1];

  /** `LauncherBody` with the step on screen at `currentHref`, and `plans` as Switch plan. */
  function floor(fields: Partial<LauncherBodyProps> = {}) {
    return renderToStaticMarkup(
      <LauncherBody
        planId={PLAN}
        currentStep="locations"
        summary={summary()}
        plans={[OTHER]}
        results={null}
        query=""
        highlight={0}
        listboxId="results"
        optionId={(index) => `option-${index}`}
        onActivate={() => {}}
        {...fields}
      />,
    );
  }

  it("fr9_retro51_enter_on_the_step_on_screen_stays", () => {
    // Typed "LOC" → Enter activates the first result: Locations, the step on screen.
    const [first] = launcherResults("LOC", { actions: [], plans: [] })?.[0].items ?? [];
    expect(first).toEqual(stepItem("locations"));
    expect(entryTarget(first, PLAN, "locations", HERE)).toBeNull();
  });

  it("fr9_retro51_step_on_screen_link_keeps_the_query", () => {
    const markup = floor({ currentHref: HERE });
    expect(stepHref(markup, "Locations")).toBe(HERE.replace("&", "&amp;"));
    for (const step of FLOW_STEPS.filter((candidate) => candidate.key !== "locations")) {
      expect(stepHref(markup, step.name)).toBe(planStepHref(PLAN, step.key));
    }
  });

  it("fr9_retro51_another_step_opens_its_own_url", () => {
    expect(entryTarget(stepItem("recommendations"), PLAN, "locations", HERE)).toBe(`/plans/${PLAN}/recommendations`);
    // Plans, band entries and actions are unchanged.
    expect(entryTarget({ kind: "plan", id: `plan:${OTHER.id}`, plan: OTHER }, PLAN, "locations", HERE)).toBe(
      `/plans/${OTHER.id}`,
    );
    const [action] = resolveActions([RUN], context());
    expect(entryTarget({ kind: "action", id: "action:run", action }, PLAN, "locations", HERE)).toBeUndefined();
  });

  it("fr9_retro51_categories_from_the_category_check_opens_categories", () => {
    expect(isStepView("categories/check")).toBe(false);
    for (const view of ["locations", "categories", "print"]) expect(isStepView(view)).toBe(true);
    for (const view of ["overview", "before-after", "settings", "labels"]) expect(isStepView(view)).toBe(false);
    // Off a step's own view there is no current href: Categories links and goes to `/categories`.
    expect(entryTarget(stepItem("categories"), PLAN, "categories", undefined)).toBe(planCategoriesHref(PLAN));
    expect(stepHref(floor({ currentStep: "categories" }), "Categories")).toBe(planCategoriesHref(PLAN));
  });

  it("fr8_retro51_switch_plan_follows_the_plans_it_is_given", () => {
    expect(text(column(floor(), "Switch plan"))).toContain(OTHER.name);
    expect(text(column(floor({ plans: [] }), "Switch plan"))).not.toContain(OTHER.name);
  });

  /**
   * The launcher on `path?search`, rendered once with `client`: its returned tree (hooks run inside
   * a rendering component, the plan launcher called as a function so its elements can be read).
   */
  function launcherTree(client: QueryClient, path: string, search: string): ReactNode {
    nav.path = path;
    nav.search = search;
    let tree: ReactNode = null;
    function Capture() {
      const suspense = Launcher({}) as ReactElement<{ children: ReactElement<Record<string, unknown>> }>;
      const plan = suspense.props.children;
      tree = (plan.type as (props: Record<string, unknown>) => ReactNode)(plan.props);
      return null;
    }
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <CommandsProvider effects={{ notify: vi.fn(), navigate: vi.fn(), sessionExpired: vi.fn(async () => {}) }}>
          <Capture />
        </CommandsProvider>
      </QueryClientProvider>,
    );
    return tree;
  }

  function client(plans: { id: string; name: string }[]) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    queryClient.setQueryData(PLANS_KEY, plans);
    queryClient.setQueryData(planSummaryKey(PLAN), summary());
    return queryClient;
  }

  const find = (tree: ReactNode, type: unknown) => elements(tree).find((element) => element.type === type);

  it("fr9_retro51_drawer_enter_on_the_step_on_screen_closes_without_navigating", () => {
    // `onCloseAutoFocus` drops `inert` from `#content` (none here) before the pending step runs.
    vi.stubGlobal("document", { getElementById: () => null });
    const tree = launcherTree(client([OTHER]), `/plans/${PLAN}/locations`, "aisle=3&part=P");
    const body = find(tree, LauncherBody);
    expect(body?.props.currentHref).toBe(HERE);
    const closed = () =>
      (find(tree, Dialog.Content)?.props.onCloseAutoFocus as (event: { preventDefault(): void }) => void)({
        preventDefault() {},
      });
    const activate = body?.props.onActivate as (item: ReturnType<typeof stepItem>) => void;

    activate(stepItem("locations"));
    closed();
    expect(nav.push).not.toHaveBeenCalled();

    activate(stepItem("recommendations"));
    closed();
    expect(nav.push).toHaveBeenCalledWith(`/plans/${PLAN}/recommendations`);
  });

  it("fr9_retro51_drawer_on_the_category_check_has_no_current_href", () => {
    const tree = launcherTree(client([OTHER]), `/plans/${PLAN}/categories/check`, "aisle=3");
    const body = find(tree, LauncherBody);
    expect(body?.props.currentStep).toBe("categories");
    expect(body?.props.currentHref).toBeUndefined();
  });

  it("fr8_retro51_opening_the_launcher_refetches_the_plans", async () => {
    // Plan B (OTHER) was deleted elsewhere since the list was fetched.
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = client([OTHER]);
    const before = launcherTree(queryClient, `/plans/${PLAN}/parts`, "");
    expect(find(before, LauncherBody)?.props.plans).toEqual([OTHER]);
    expect(fetchMock).not.toHaveBeenCalled();

    (find(before, Dialog.Root)?.props.onOpenChange as (open: boolean) => void)(true);
    expect(fetchMock).toHaveBeenCalledWith("/api/plans");
    await vi.waitFor(() => expect(queryClient.getQueryData(PLANS_KEY)).toEqual([]));
    // Once the answer is in, Switch plan no longer lists B.
    expect(find(launcherTree(queryClient, `/plans/${PLAN}/parts`, ""), LauncherBody)?.props.plans).toEqual([]);
  });
});
