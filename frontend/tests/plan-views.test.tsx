import { QueryCache, QueryClient, QueryObserver } from "@tanstack/react-query";
import { DropdownMenu } from "radix-ui";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ALL_SAVED_PLANS,
  openMenuItems,
  PlanPlate,
  planMenuItems,
  plateMeta,
  uploadedText,
} from "@/components/common/app-shell/plan-plate";
import { NEW_PLAN_FROM_IMPORT, SETTINGS_LOCKED } from "@/lib/copy";
import { createAppQueryClient } from "@/app/query-client";
import { openingText, showsLoadError } from "@/components/common/plan-status";
import { SettingsList, settingsRows } from "@/components/common/settings-list";
import { ApiError, INTERNAL_MESSAGE, internalError } from "@/lib/api/errors";
import { planAisleCategoriesKey } from "@/lib/api/aisle-categories";
import { SESSION_KEY } from "@/lib/api/session";
import {
  fetchPlans,
  fetchPlanSummary,
  getJson,
  planPartsKey,
  type PlanSummary,
  planSummaryKey,
  type SavedPlanRow,
} from "@/lib/api/plans";
import {
  handleQueryError,
  PLAN_DELETED,
  type QueryErrorEffects,
  planIdOfQueryKey,
  queryErrorHandler,
} from "@/lib/api/query-errors";
import { CommandClient } from "@/lib/commands";
import {
  bestLocationsModeKey,
  forgetPlanStorage,
  planViewKey,
  planWallMarkersKey,
  planWallStorageKey,
} from "@/lib/view-state/storage";
import { parsePlanPath, planIdOfPath, planSettingsHref, planStepHref } from "@/lib/view-state/urls";
import {
  bestLocationsNote,
  emptyBestNote,
  keptInPlaceNote,
  periodNote,
  shareText,
  totalShareText,
} from "@/modules/overview/copy";
import { OverviewView } from "@/modules/overview/overview-page";
import { storedValues } from "@/modules/settings/settings-form";
import { SettingsView } from "@/modules/settings/settings-page";

// Story 1.9: overview, settings, plan plate and the shared plan queries (FR-7, FR-8, FR-9, FR-18,
// AD-12, AD-20, UX-DR5, UX-DR21, UX-DR22). Vitest runs with TZ=Europe/Oslo.

const html = renderToStaticMarkup;
const PLAN_ID = "3f2b8c1e-9a4d-4e2f-8b7a-1c2d3e4f5a6b";
const SETTINGS = {
  period_months: 12,
  fast_min_picks: 24,
  medium_min_picks: 6,
  slow_min_picks: 1,
  pick_group_min_shared_jobs: 5,
};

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
    class_counts: { fast: 1584, medium: 12, slow: 3, dead: 0 },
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

function text(markup: string): string {
  return markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fr18 settings list", () => {
  it("fr18_settings_list_shows_every_number_from_the_snapshot", () => {
    expect(settingsRows(SETTINGS)).toEqual([
      { term: "Period", value: "12 months" },
      { term: "Fast-moving", value: "24 or more picks" },
      { term: "Medium-moving", value: "6–23 picks" },
      { term: "Slow-moving", value: "1–5 picks" },
      { term: "Dead stock", value: "0 picks" },
      { term: "Pick group", value: "5 or more shared jobs" },
    ]);
  });

  it("fr18_settings_list_follows_other_limits_and_singular_month", () => {
    const rows = settingsRows({
      period_months: 1,
      fast_min_picks: 50,
      medium_min_picks: 10,
      slow_min_picks: 2,
      pick_group_min_shared_jobs: 3,
    });
    expect(rows.map((row) => row.value)).toEqual([
      "1 month",
      "50 or more picks",
      "10–49 picks",
      "2–9 picks",
      "0–1 picks",
      "3 or more shared jobs",
    ]);
  });

  it("fr18_settings_list_renders_a_description_list", () => {
    const markup = html(<SettingsList settings={SETTINGS} />);
    expect(markup).toMatch(/^<dl/);
    expect(markup).toContain("<dt");
    expect(text(markup)).toContain("Pick group 5 or more shared jobs");
  });

  it("fr18_settings_view_edits_the_numbers_and_says_they_are_this_plans_only", () => {
    // Before 2026-12-03 the view was read-only ("Changed in the config file, not in the app.").
    // The form, its checks and the locked state are covered in settings.test.tsx.
    const form = { values: storedValues(SETTINGS), errors: {}, saveReason: undefined, discardReason: undefined };
    const locked = { savingReason: undefined, dialogOpen: false, onDialogOpenChange: () => {}, onConfirm: () => {} };
    const markup = html(<SettingsView summary={summary()} form={form} locked={locked} />);
    expect(markup).toContain(">Settings</h1>");
    expect(markup.match(/<input/g)).toHaveLength(4);
    expect(text(markup)).toContain(
      "Changes apply to this plan only. A new plan starts with the values in the config file.",
    );
    expect(markup).not.toContain("not in the app");
  });

  it("fr18_overview_settings_list_stays_read_only_and_links_to_settings", () => {
    const markup = html(<OverviewView summary={summary()} />);
    expect(markup).not.toMatch(/<input|<button/);
    expect(markup).toContain(`href="${planSettingsHref(PLAN_ID)}"`);
    expect(text(markup)).toContain("Fast-moving 24 or more picks");
  });

  it("fr18_overview_settings_link_sits_on_the_settings_heading_line", () => {
    // User decision 2026-12-05: the link is a button beside the Settings heading, not under the list.
    const markup = html(<OverviewView summary={summary()} />);
    const line = /<div[^>]*data-settings-heading-line=""[^>]*>(.*?)<\/a><\/div>/.exec(markup)![1];
    expect(line).toContain(">Settings</h2>");
    expect(line).toContain(">Editable</span>");
    expect(line).toMatch(/<a [^>]*>Edit settings$/);
    expect(text(markup)).toContain("until the first run or move.");
  });

  it("fr18_overview_says_when_the_settings_are_read_only", () => {
    const markup = html(<OverviewView summary={summary({ settings_editable: false })} />);
    expect(markup).toContain('data-settings-state="read-only"');
    expect(markup).toMatch(/<a [^>]*>View settings<\/a>/);
    expect(text(markup)).toContain(SETTINGS_LOCKED);
  });
});

describe("fr7 overview", () => {
  it("fr7_overview_shows_dates_period_counts_and_settings", () => {
    const markup = html(<OverviewView summary={summary()} />);
    const body = text(markup);
    expect(markup).toContain(">Overview</h1>");
    expect(body).toContain("Demo · round 0 · no moves yet");
    expect(body).toContain("Data as of 2026-09-30");
    // 23:30 UTC is already the next day in Oslo: the upload date is the viewer's local date.
    expect(body).toContain("Uploaded 2026-11-22");
    expect(body).toContain("Period 2025-10-01 to 2026-09-30");
    expect(body).toContain("Movement classes");
    // Each class beside the rule that produced its count, its count and its share.
    expect(body).toContain("Fast-moving 24 or more picks 1,584 99.1%");
    expect(body).toContain("Medium-moving 6–23 picks 12 0.8%");
    expect(body).toContain("Slow-moving 1–5 picks 3 0.2%");
    expect(body).toContain("Dead stock 0 picks 0 0.0%");
    expect(body).toContain("All parts 1,599 100.0%");
    expect(markup.match(/<tr data-class=/g)).toHaveLength(4);
    // One bin swatch per class row.
    expect(markup.match(/<svg[^>]*viewBox="0 0 24 26"[^>]*data-class=/g)).toHaveLength(4);
    // The other two settings rows.
    expect(body).toContain("Period Fixed 12 months");
    expect(body).toContain("Pick group 5 or more shared jobs");
    expect(markup).toContain(`href="${planSettingsHref(PLAN_ID)}"`);
  });

  it("fr7_overview_draws_a_bin_per_class_with_parts", () => {
    const markup = html(<OverviewView summary={summary()} />);
    // Dead stock has no parts here, so the distribution has three bins.
    const bar = /<div[^>]*data-class-distribution=""[^>]*>(.*?)<\/div>/.exec(markup)![0];
    expect(bar).toContain('aria-label="Parts by movement class: fast-moving 1,584 (99.1%), medium-moving 12 (0.8%), slow-moving 3 (0.2%), dead stock 0 (0.0%)."');
    expect(bar.match(/<svg[^>]*data-class=/g)).toHaveLength(3);
  });

  it("fr7_overview_counts_moves_in_the_plan_line", () => {
    expect(text(html(<OverviewView summary={summary({ current_round: 2, move_count: 1 })} />))).toContain(
      "Demo · round 2 · 1 move",
    );
    expect(text(html(<OverviewView summary={summary({ current_round: 2, move_count: 14 })} />))).toContain(
      "round 2 · 14 moves",
    );
  });

  it("fr7_overview_share_never_hides_a_class_with_parts", () => {
    expect(shareText(142, 2275)).toBe("6.2%");
    expect(shareText(1, 5000)).toBe("<0.1%");
    expect(shareText(0, 5000)).toBe("0.0%");
    expect(shareText(0, 0)).toBe("0.0%");
    expect(totalShareText(0)).toBe("0.0%");
    expect(totalShareText(2275)).toBe("100.0%");
  });

  it("fr7_overview_notes_use_singular_and_the_data_date", () => {
    expect(emptyBestNote(1)).toBe("of 1 best location");
    expect(emptyBestNote(12)).toBe("of 12 best locations");
    expect(bestLocationsNote(3)).toBe("Marked in Best locations");
    expect(keptInPlaceNote(2)).toBe("Recommendations leave them where they are");
    expect(periodNote(1, "2026-09-30")).toBe(
      "The 1 month up to 2026-09-30. Picks for every class are counted over this period.",
    );
  });

  it("fr32_overview_shows_parts_kept_in_place", () => {
    expect(text(html(<OverviewView summary={summary()} />))).toContain("Parts kept in place 0 None yet");
    expect(text(html(<OverviewView summary={summary({ kept_in_place: 1 })} />))).toContain("Parts kept in place 1");
  });

  it("fr22_overview_shows_best_and_empty_best_counts", () => {
    expect(text(html(<OverviewView summary={summary()} />))).toContain(
      "Best locations BEST 0 None marked yet Empty best locations 0 of 0 best locations",
    );
    const body = text(html(<OverviewView summary={summary({ best_locations: 1234, empty_best_locations: 7 })} />));
    expect(body).toContain("Best locations BEST 1,234");
    expect(body).toContain("Empty best locations 7 of 1,234 best locations");
  });

  it("fr7_overview_opening_text_uses_the_cached_plan_name", () => {
    const s = summary();
    const rows: SavedPlanRow[] = [
      {
        id: PLAN_ID,
        name: "Spring plan",
        import_id: s.import_id,
        data_as_of: s.data_as_of,
        uploaded_at: s.uploaded_at,
        created_by: s.created_by,
        created_at: s.created_at,
        last_edited_by: s.last_edited_by,
        last_edited_at: s.last_edited_at,
      },
    ];
    expect(openingText(PLAN_ID, rows)).toBe("Opening Spring plan…");
    expect(openingText("other", rows)).toBe("Opening the plan…");
    expect(openingText(PLAN_ID, undefined)).toBe("Opening the plan…");
  });
});

describe("ad20 plan urls", () => {
  it("ad20_parse_plan_path_reads_plan_id_and_view", () => {
    expect(parsePlanPath("/plans/x/overview")).toEqual({ planId: "x", view: "overview" });
    expect(parsePlanPath("/plans/x/settings")).toEqual({ planId: "x", view: "settings" });
    expect(parsePlanPath(planStepHref(PLAN_ID, "parts"))).toEqual({ planId: PLAN_ID, view: "parts" });
    expect(parsePlanPath("/plans/x/categories/check")).toEqual({ planId: "x", view: "categories/check" });
  });

  it("ad20_parse_plan_path_rejects_other_paths", () => {
    expect(parsePlanPath("/plans/new")).toBeNull();
    expect(parsePlanPath("/")).toBeNull();
    expect(parsePlanPath("/plans/x/overview/extra")).toBeNull();
    expect(parsePlanPath("/plans/x/categories/other")).toBeNull();
    expect(parsePlanPath("/other/x/overview")).toBeNull();
  });

  it("ad20_settings_href_is_built_in_view_state", () => {
    expect(planSettingsHref("a b")).toBe("/plans/a%20b/settings");
  });
});

describe("ad12 shared query error hook", () => {
  it("ad12_fr8_plan_not_found_toasts_and_opens_saved_plans", () => {
    const notify = vi.fn();
    const navigate = vi.fn();
    handleQueryError(new ApiError(404, "plan_not_found", "This plan does not exist."), { notify, navigate, sessionExpired: vi.fn(async () => {}) });
    expect(notify).toHaveBeenCalledWith(PLAN_DELETED);
    expect(PLAN_DELETED).toBe("This plan was deleted.");
    expect(navigate).toHaveBeenCalledWith("/plans");
  });

  it("ad12_plan_not_found_hook_ignores_other_errors", () => {
    const notify = vi.fn();
    const navigate = vi.fn();
    handleQueryError(new ApiError(422, "validation_failed", "Bad id."), { notify, navigate, sessionExpired: vi.fn(async () => {}) });
    handleQueryError(internalError(), { notify, navigate, sessionExpired: vi.fn(async () => {}) });
    handleQueryError(new Error("plan_not_found"), { notify, navigate, sessionExpired: vi.fn(async () => {}) });
    expect(notify).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("ad12_plan_queries_read_the_error_envelope", async () => {
    const body = JSON.stringify({ error: { code: "plan_not_found", message: "This plan does not exist.", details: [] } });
    const fetchMock = vi.fn(async () => new Response(body, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchPlanSummary(PLAN_ID)).rejects.toMatchObject({ code: "plan_not_found", status: 404 });
    expect(fetchMock).toHaveBeenCalledWith(`/api/plans/${PLAN_ID}`);
  });

  it("ad12_plan_queries_turn_a_network_failure_into_internal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(fetchPlans()).rejects.toMatchObject({ code: "internal", message: INTERNAL_MESSAGE });
  });
});

// Epic-6 retro item 50: the hook acts on `plan_not_found` only for the plan on screen.
describe("ad12 retro50 plan_not_found is scoped to the plan on screen", () => {
  const OTHER_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
  const gone = () => new ApiError(404, "plan_not_found", "This plan does not exist.");

  /** Effects whose plan on screen is read from `path`, as the app reads the address bar. */
  function effectsAt(path: string) {
    const effects = {
      notify: vi.fn(),
      navigate: vi.fn(),
      sessionExpired: vi.fn(async () => {}),
      planOnScreen: () => planIdOfPath(path),
    } satisfies QueryErrorEffects;
    return effects;
  }

  it("ad12_fr8_retro50_plan_on_screen_toasts_and_opens_saved_plans", () => {
    for (const path of [`/plans/${PLAN_ID}/locations`, `/plans/${PLAN_ID}`, `/plans/${PLAN_ID}/print`]) {
      const effects = effectsAt(path);
      expect(handleQueryError(gone(), effects, PLAN_ID)).toBe(true);
      expect(effects.notify).toHaveBeenCalledWith(PLAN_DELETED);
      expect(effects.navigate).toHaveBeenCalledWith("/plans");
    }
  });

  it("ad12_fr8_retro50_late_404_for_a_plan_left_is_ignored", () => {
    const effects = effectsAt(`/plans/${OTHER_ID}/parts`);
    expect(handleQueryError(gone(), effects, PLAN_ID)).toBe(false);
    expect(effects.notify).not.toHaveBeenCalled();
    expect(effects.navigate).not.toHaveBeenCalled();
  });

  it("ad12_fr8_retro50_no_plan_on_screen_ignores_the_404", () => {
    for (const path of ["/plans", `/plans/new`, "/"]) {
      const effects = effectsAt(path);
      expect(handleQueryError(gone(), effects, PLAN_ID)).toBe(false);
      expect(effects.notify).not.toHaveBeenCalled();
      expect(effects.navigate).not.toHaveBeenCalled();
    }
  });

  it("ad12_fr8_retro50_unknown_plan_or_no_plan_on_screen_effect_acts_as_before", () => {
    // No plan id for the failing request: acts, whatever is on screen.
    const effects = effectsAt(`/plans/${OTHER_ID}/parts`);
    expect(handleQueryError(gone(), effects)).toBe(true);
    expect(effects.notify).toHaveBeenCalledWith(PLAN_DELETED);
    // Effects that cannot tell the plan on screen (a test double): acts.
    const notify = vi.fn();
    const navigate = vi.fn();
    expect(handleQueryError(gone(), { notify, navigate, sessionExpired: vi.fn(async () => {}) }, PLAN_ID)).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/plans");
  });

  it("ad12_fr8_retro50_session_expiry_is_not_scoped", () => {
    const effects = effectsAt(`/plans/${OTHER_ID}/parts`);
    expect(handleQueryError(new ApiError(401, "unauthenticated", "Log in to continue."), effects, PLAN_ID)).toBe(false);
    expect(effects.sessionExpired).toHaveBeenCalledTimes(1);
    expect(effects.notify).not.toHaveBeenCalled();
  });

  it("ad12_fr8_retro50_plan_id_of_path", () => {
    expect(planIdOfPath(`/plans/${PLAN_ID}`)).toBe(PLAN_ID);
    expect(planIdOfPath(`/plans/${PLAN_ID}/`)).toBe(PLAN_ID);
    expect(planIdOfPath(`/plans/${PLAN_ID}/print`)).toBe(PLAN_ID);
    expect(planIdOfPath(`/plans/${PLAN_ID}/categories/check`)).toBe(PLAN_ID);
    expect(planIdOfPath("/plans/a%20b/overview")).toBe("a b");
    expect(planIdOfPath("/plans/%E0%A4%A/overview")).toBeNull();
    expect(planIdOfPath("/plans")).toBeNull();
    expect(planIdOfPath("/plans/new")).toBeNull();
    expect(planIdOfPath("/")).toBeNull();
    expect(planIdOfPath(`/other/${PLAN_ID}`)).toBeNull();
  });

  it("ad12_fr8_retro50_plan_id_of_query_key", () => {
    expect(planIdOfQueryKey(planSummaryKey(PLAN_ID))).toBe(PLAN_ID);
    expect(planIdOfQueryKey(planPartsKey(PLAN_ID))).toBe(PLAN_ID);
    expect(planIdOfQueryKey(planAisleCategoriesKey(PLAN_ID))).toBe(PLAN_ID);
    expect(planIdOfQueryKey(["plans"])).toBeUndefined();
    expect(planIdOfQueryKey(["categories", "rules"])).toBeUndefined();
    expect(planIdOfQueryKey(["import", PLAN_ID])).toBeUndefined();
  });

  /** A real QueryClient with the app's QueryCache hook, effects at `path`. */
  function clientAt(path: string) {
    const effects = effectsAt(path);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
      queryCache: new QueryCache({ onError: queryErrorHandler(effects) }),
    });
    return { client, effects };
  }

  it("ad12_fr8_retro50_query_cache_ignores_a_404_for_a_plan_no_longer_shown", async () => {
    const { client, effects } = clientAt(`/plans/${OTHER_ID}/parts`);
    await expect(
      client.fetchQuery({ queryKey: planSummaryKey(PLAN_ID), queryFn: async () => Promise.reject(gone()) }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(client.getQueryState(planSummaryKey(PLAN_ID))?.error).toBeInstanceOf(ApiError);
    expect(effects.notify).not.toHaveBeenCalled();
    expect(effects.navigate).not.toHaveBeenCalled();
  });

  it("ad12_fr8_retro50_query_cache_acts_for_the_plan_on_screen_and_for_a_key_without_plan", async () => {
    const onScreen = clientAt(`/plans/${PLAN_ID}/locations`);
    await expect(
      onScreen.client.fetchQuery({ queryKey: planPartsKey(PLAN_ID), queryFn: async () => Promise.reject(gone()) }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(onScreen.effects.notify).toHaveBeenCalledWith(PLAN_DELETED);
    expect(onScreen.effects.navigate).toHaveBeenCalledWith("/plans");

    const keyless = clientAt(`/plans/${OTHER_ID}/parts`);
    await expect(
      keyless.client.fetchQuery({ queryKey: ["import", PLAN_ID], queryFn: async () => Promise.reject(gone()) }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(keyless.effects.notify).toHaveBeenCalledWith(PLAN_DELETED);
  });

  it("ad12_fr8_retro50_get_json_passes_the_signal_to_fetch", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return new Response("{}", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    await getJson("/api/plans/x", controller.signal);
    expect(fetchMock).toHaveBeenCalledWith("/api/plans/x", { signal: controller.signal });
  });

  it("ad12_fr8_retro50_aborted_fetch_is_not_internal", async () => {
    const abort = new DOMException("The operation was aborted.", "AbortError");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw abort;
      }),
    );
    const controller = new AbortController();
    controller.abort();
    await expect(getJson("/api/plans/x", controller.signal)).rejects.toBe(abort);
    // A network failure with a live signal is still `internal`.
    await expect(getJson("/api/plans/x", new AbortController().signal)).rejects.toMatchObject({ code: "internal" });
  });

  it("ad12_fr8_retro50_unmounted_query_is_aborted_without_on_error", async () => {
    const onError = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } }, queryCache: new QueryCache({ onError }) });
    let seen: AbortSignal | undefined;
    // A fetch that answers only when aborted, as the browser's does.
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            seen = init?.signal ?? undefined;
            seen?.addEventListener("abort", () => reject(new DOMException("Aborted.", "AbortError")));
          }),
      ),
    );
    const observer = new QueryObserver(client, {
      queryKey: planSummaryKey(PLAN_ID),
      queryFn: ({ signal }) => fetchPlanSummary(PLAN_ID, signal),
    });
    const unsubscribe = observer.subscribe(() => {});
    await vi.waitFor(() => expect(seen).toBeDefined());
    unsubscribe();
    expect(seen?.aborted).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onError).not.toHaveBeenCalled();
    expect(client.getQueryState(planSummaryKey(PLAN_ID))?.error ?? null).toBeNull();
  });

  it("ad12_fr8_retro50_app_wiring_scopes_plan_not_found_to_the_address_bar", async () => {
    // The app's own QueryClient and command effects, with plan B (OTHER_ID) in the address bar.
    vi.stubGlobal("window", { location: { pathname: `/plans/${OTHER_ID}/parts`, search: "" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: "plan_not_found", message: "Plan not found.", details: [] } }), {
            status: 404,
          }),
      ),
    );
    const notify = vi.fn();
    const replace = vi.fn();
    const { queryClient, effects } = createAppQueryClient({ replace }, notify);
    const commands = new CommandClient(queryClient, effects, { sleep: async () => {}, randomId: () => "cmd" });
    const mark = { type: "set_best_mark", mark: { kind: "aisle", aisle: "A" } } as const;

    // Plan A, which the planner has left: nothing, through the QueryCache and through a command.
    await expect(
      queryClient.fetchQuery({ queryKey: planSummaryKey(PLAN_ID), queryFn: async () => Promise.reject(gone()) }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(await commands.sendWithEvents(PLAN_ID, mark)).toEqual({ outcome: "dropped", events: [], notified: false });
    expect(notify).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();

    // Plan B, the plan on screen: the toast and the saved-plans list, through both.
    await expect(
      queryClient.fetchQuery({ queryKey: planPartsKey(OTHER_ID), queryFn: async () => Promise.reject(gone()) }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenLastCalledWith(PLAN_DELETED);
    expect(replace).toHaveBeenLastCalledWith("/plans");
    expect(await commands.sendWithEvents(OTHER_ID, mark)).toEqual({ outcome: "dropped", events: [], notified: true });
    expect(notify).toHaveBeenCalledTimes(2);
    expect(replace).toHaveBeenCalledTimes(2);
  });

  it("fr40_fr50_a_401_get_after_log_out_leaves_the_page_open", async () => {
    // Log out opened the demo front page; a list query that refetched as the cache was cleared
    // answers 401 there.
    vi.stubGlobal("window", { location: { pathname: "/", search: "" } });
    const replace = vi.fn();
    const { queryClient } = createAppQueryClient({ replace }, vi.fn());
    const session = { feature_auth: true, feature_demo: true, max_upload_bytes: 1, user: "demo" };
    const unauthenticated = () => Promise.reject(new ApiError(401, "unauthenticated", "Log in to continue."));

    // Logged out already: nothing opens.
    queryClient.setQueryData(SESSION_KEY, { ...session, user: null });
    await expect(queryClient.fetchQuery({ queryKey: ["plans"], queryFn: unauthenticated })).rejects.toBeInstanceOf(ApiError);
    expect(replace).not.toHaveBeenCalled();

    // Still logged in (the session ended at the server): Log in opens, as before.
    queryClient.setQueryData(SESSION_KEY, session);
    await expect(queryClient.fetchQuery({ queryKey: ["plans", 2], queryFn: unauthenticated })).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(replace).toHaveBeenCalledExactlyOnceWith("/login");
    expect(queryClient.getQueryData<{ user: string | null }>(SESSION_KEY)?.user).toBeNull();
  });
});

describe("ad12 plan views leave a deleted plan to the shared hook", () => {
  it("ad12_plan_not_found_keeps_the_opening_text", () => {
    expect(showsLoadError(new ApiError(404, "plan_not_found", "This plan does not exist."))).toBe(false);
    expect(showsLoadError(null)).toBe(false);
  });

  it("ad12_other_errors_show_their_message", () => {
    expect(showsLoadError(new ApiError(422, "validation_failed", "Bad id."))).toBe(true);
    expect(showsLoadError(internalError())).toBe(true);
  });
});

describe("ux_dr5 plan plate", () => {
  const plate = () =>
    html(<PlanPlate name="Demo" menu={planMenuItems("p0")} dataAsOf="2026-09-30" uploadedAt="2026-11-21T23:30:00Z" round={0} />);

  it("ux_dr5_plan_plate_shows_name_data_as_of_and_round", () => {
    expect(plateMeta("2026-09-30", 2)).toBe("Data as of 2026-09-30 · round 2");
    const markup = plate();
    expect(markup).toMatch(/^<span[^>]*><button/);
    expect(markup).toContain(">Demo</span>");
    expect(markup).toContain("Data as of 2026-09-30 · round 0");
  });

  it("ux_dr5_plan_plate_links_the_upload_tooltip", () => {
    expect(uploadedText("2026-11-21T23:30:00Z")).toBe("Uploaded 2026-11-22");
    const markup = plate();
    const describedBy = /aria-describedby="([^"]+)"/.exec(markup)?.[1];
    expect(describedBy).toBeTruthy();
    expect(markup).toContain(`id="${describedBy}" role="tooltip"`);
    expect(markup).toContain("Uploaded 2026-11-22");
    expect(markup).toContain('aria-haspopup="menu"');
  });

  const plans = (ids: string[]) => ids.map((id) => ({ id, name: `Plan ${id}` }));

  it("ux_dr5_fr2_plan_plate_menu_ends_with_all_saved_plans_and_new_plan_from_this_import", () => {
    expect(planMenuItems("p0")).toEqual([
      { label: ALL_SAVED_PLANS, href: "/plans", kind: "action" },
      { label: NEW_PLAN_FROM_IMPORT, href: "/plans/new?from=p0", kind: "action" },
    ]);
    expect(ALL_SAVED_PLANS).toBe("All saved plans");
    expect(NEW_PLAN_FROM_IMPORT).toBe("New Plan from this import");
  });

  it("ux_dr5_fr8_plan_plate_menu_lists_at_most_five_other_plans_in_server_order", () => {
    const items = planMenuItems("p2", plans(["p1", "p2", "p3", "p4", "p5", "p6", "p7"]));
    expect(items.map((item) => item.label)).toEqual([
      "Plan p1",
      "Plan p3",
      "Plan p4",
      "Plan p5",
      "Plan p6",
      ALL_SAVED_PLANS,
      NEW_PLAN_FROM_IMPORT,
    ]);
    expect(items[0]).toEqual({ label: "Plan p1", href: "/plans/p1", kind: "recent" });
    expect(items.at(-1)?.href).toBe("/plans/new?from=p2");
  });

  it("ux_dr5_plan_plate_menu_never_lists_the_open_plan", () => {
    const items = planMenuItems("p1", plans(["p1"]));
    expect(items.map((item) => item.label)).toEqual([ALL_SAVED_PLANS, NEW_PLAN_FROM_IMPORT]);
  });
});

// Epic-6 retro item 51: a gone plan's keys are forgotten, and the plate menu follows a fresh list.
describe("retro51 deleted plan hand-offs", () => {
  const OTHER_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
  const gone = () => new ApiError(404, "plan_not_found", "This plan does not exist.");

  /** PLAN_ID's four keys, another plan's keys and the Key colours, in a stubbed localStorage. */
  function stored(): Record<string, string> {
    const values: Record<string, string> = {
      [planViewKey(PLAN_ID)]: '{"step":"locations","query":"aisle=3"}',
      [planWallStorageKey(PLAN_ID)]: '{"aisle":"3"}',
      [planWallMarkersKey(PLAN_ID)]: '{"hidden":[]}',
      [bestLocationsModeKey(PLAN_ID)]: "level",
      [planViewKey(OTHER_ID)]: "{}",
      [bestLocationsModeKey(OTHER_ID)]: "single",
      "swp:colours": "{}",
    };
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values[key] ?? null,
      setItem: (key: string, value: string) => {
        values[key] = value;
      },
      removeItem: (key: string) => {
        delete values[key];
      },
    });
    return values;
  }

  const kept = [planViewKey(OTHER_ID), bestLocationsModeKey(OTHER_ID), "swp:colours"].sort();

  function blockedStorage() {
    const blocked = () => {
      throw new DOMException("Blocked.", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
  }

  function effectsAt(path: string) {
    return {
      notify: vi.fn(),
      navigate: vi.fn(),
      sessionExpired: vi.fn(async () => {}),
      planOnScreen: () => planIdOfPath(path),
    } satisfies QueryErrorEffects;
  }

  it("fr12_retro51_forget_plan_storage_removes_only_that_plans_keys", () => {
    const values = stored();
    forgetPlanStorage(PLAN_ID);
    expect(Object.keys(values).sort()).toEqual(kept);
  });

  it("fr8_retro51_404_on_screen_forgets_the_keys_and_toasts", () => {
    const values = stored();
    const effects = effectsAt(`/plans/${PLAN_ID}/locations`);
    expect(handleQueryError(gone(), effects, PLAN_ID)).toBe(true);
    expect(Object.keys(values).sort()).toEqual(kept);
    expect(effects.notify).toHaveBeenCalledWith(PLAN_DELETED);
    expect(effects.navigate).toHaveBeenCalledWith("/plans");
  });

  it("fr8_retro51_404_off_screen_forgets_the_keys_without_toast_or_navigation", () => {
    for (const path of [`/plans/${OTHER_ID}/parts`, "/plans"]) {
      const values = stored();
      const effects = effectsAt(path);
      expect(handleQueryError(gone(), effects, PLAN_ID)).toBe(false);
      expect(Object.keys(values).sort()).toEqual(kept);
      expect(effects.notify).not.toHaveBeenCalled();
      expect(effects.navigate).not.toHaveBeenCalled();
    }
  });

  it("fr8_retro51_404_through_the_query_cache_forgets_the_keys", async () => {
    const values = stored();
    const effects = effectsAt(`/plans/${OTHER_ID}/parts`);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
      queryCache: new QueryCache({ onError: queryErrorHandler(effects) }),
    });
    await expect(
      client.fetchQuery({ queryKey: planSummaryKey(PLAN_ID), queryFn: async () => Promise.reject(gone()) }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(Object.keys(values).sort()).toEqual(kept);
    expect(effects.notify).not.toHaveBeenCalled();
  });

  it("fr8_retro51_404_without_a_plan_id_or_another_error_forgets_nothing", () => {
    const values = stored();
    const all = Object.keys(values).sort();
    handleQueryError(gone(), effectsAt(`/plans/${PLAN_ID}/parts`));
    handleQueryError(new ApiError(422, "validation_failed", "Bad."), effectsAt(`/plans/${PLAN_ID}/parts`), PLAN_ID);
    handleQueryError(new ApiError(401, "unauthenticated", "Log in."), effectsAt(`/plans/${PLAN_ID}/parts`), PLAN_ID);
    expect(Object.keys(values).sort()).toEqual(all);
  });

  it("fr8_retro51_blocked_storage_leaves_the_hook_working", () => {
    blockedStorage();
    expect(() => forgetPlanStorage(PLAN_ID)).not.toThrow();
    const onScreen = effectsAt(`/plans/${PLAN_ID}/parts`);
    expect(handleQueryError(gone(), onScreen, PLAN_ID)).toBe(true);
    expect(onScreen.navigate).toHaveBeenCalledWith("/plans");
    const offScreen = effectsAt(`/plans/${OTHER_ID}/parts`);
    expect(handleQueryError(gone(), offScreen, PLAN_ID)).toBe(false);
    expect(offScreen.notify).not.toHaveBeenCalled();
    // No storage at all (server render): the same.
    vi.stubGlobal("localStorage", undefined);
    expect(handleQueryError(gone(), effectsAt(`/plans/${PLAN_ID}/parts`), PLAN_ID)).toBe(true);
  });

  const plans = (ids: string[]) => ids.map((id) => ({ id, name: `Plan ${id}` }));

  it("fr8_retro51_a_gone_plan_leaves_the_open_plate_menu_nothing_added_or_reordered", () => {
    const shown = planMenuItems("p0", plans(["p1", "p2", "p3"]));
    // p2 was deleted elsewhere; p4 is new and p3 now comes first: only the removal shows.
    expect(openMenuItems(shown, plans(["p3", "p4", "p0", "p1"])).map((item) => item.label)).toEqual([
      "Plan p1",
      "Plan p3",
      ALL_SAVED_PLANS,
      NEW_PLAN_FROM_IMPORT,
    ]);
    // Every plan gone: the actions stay.
    expect(openMenuItems(shown, []).map((item) => item.label)).toEqual([ALL_SAVED_PLANS, NEW_PLAN_FROM_IMPORT]);
    // No list (not answered): nothing is dropped.
    expect(openMenuItems(shown)).toEqual(shown);
  });

  it("fr8_retro51_a_new_plan_at_the_front_keeps_the_fifth_shown_plan", () => {
    const listed = plans(["p0", "p1", "p2", "p3", "p4", "p5", "p6"]);
    const shown = planMenuItems("p0", listed);
    expect(shown.filter((item) => item.kind === "recent").map((item) => item.label)).toEqual([
      "Plan p1",
      "Plan p2",
      "Plan p3",
      "Plan p4",
      "Plan p5",
    ]);
    // A new plan first pushes p5 out of a fresh five, but p5 still exists: the open menu keeps it.
    const fresh = plans(["new", ...listed.map((plan) => plan.id)]);
    expect(openMenuItems(shown, fresh)).toEqual(shown);
    expect(openMenuItems(shown, fresh)).toHaveLength(7);
  });

  /** Every element in a returned tree (not rendering child components). */
  function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
    if (Array.isArray(node)) return node.flatMap(elements);
    if (!isValidElement<Record<string, unknown>>(node)) return [];
    return [node, ...elements(node.props.children as ReactNode)];
  }

  it("fr8_retro51_opening_the_plate_menu_calls_on_menu_open", () => {
    const onMenuOpen = vi.fn();
    let tree: ReactNode = null;
    // PlanPlate uses hooks, so it is called inside a rendering component to get its element tree.
    function Capture() {
      tree = PlanPlate({
        name: "Demo",
        menu: planMenuItems("p0", plans(["p1"])),
        dataAsOf: "2026-09-30",
        uploadedAt: "2026-11-21T23:30:00Z",
        round: 0,
        onMenuOpen,
      });
      return null;
    }
    renderToStaticMarkup(<Capture />);
    const root = elements(tree).find((element) => element.type === DropdownMenu.Root);
    const onOpenChange = root?.props.onOpenChange as (open: boolean) => void;
    onOpenChange(false);
    expect(onMenuOpen).not.toHaveBeenCalled();
    onOpenChange(true);
    expect(onMenuOpen).toHaveBeenCalledTimes(1);
  });
});
