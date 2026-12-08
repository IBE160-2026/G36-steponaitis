import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/plans/p1/locations",
  useSearchParams: () => new URLSearchParams("aisle=A"),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import type { AisleLayout, LayoutCell, LayoutView, useImportLayout } from "@/lib/api/imports";
import { planWallKey } from "@/lib/api/plans";
import { CommandsProvider } from "@/lib/commands";
import { planViewKey } from "@/lib/view-state/storage";
import { parseLocationParams, rememberPlanView, storedPlanViewHref } from "@/lib/view-state/urls";
import { chooseAisle, chooseScope, pinHandledHref, urlAisle } from "@/modules/locations/aisle-choice";
import { AisleMode, type ScopeSwitch } from "@/modules/locations/aisle-mode";
import { refocusDue } from "@/modules/locations/moves-drawer";

// Epic-10 retro item 86 (R3, R4, R5; FR-42): One aisle keeps its header while the wall loads or
// fails, `?loc=` leaves the URL once its dialog is pinned, and the moves drawer's focus repair runs
// however far the version jumps. Static markup and pure helpers (Vitest has no DOM); focus, typed
// text, the held and failed `/wall` and the URL in a browser are in e2e/locations-wall.spec.ts.

const PLAN = "p1";

function cellAt(code: string, aisle: string): LayoutCell {
  return {
    run: 0,
    row: 0,
    column: 0,
    gap: false,
    location: { code, aisle, level: "1", section: null, position: null, is_best: false },
  };
}

const LAYOUT: AisleLayout = {
  aisle: "A",
  source: "code",
  walk_path_first: "0",
  walk_path_last: "10",
  runs: [{ levels: ["1"], columns: 1, sections: [{ section: "01", first_column: 0, columns: 1 }] }],
  cells: [cellAt("A-01-01-01", "A")],
};

const SWITCH: ScopeSwitch = { toWarehouse: () => {}, toAisle: () => {}, focusControl: false, onFocused: () => {} };

/** One aisle on aisle A with the layout here and the wall as `queryClient` holds it. */
function aisleMode(queryClient: QueryClient): string {
  const layout = { data: { aisles: [LAYOUT] }, error: null } as unknown as ReturnType<typeof useImportLayout>;
  const wrap = (children: ReactNode) => (
    <QueryClientProvider client={queryClient}>
      <CommandsProvider effects={{ notify: vi.fn(), navigate: vi.fn(), sessionExpired: vi.fn(async () => {}) }}>
        {children}
      </CommandsProvider>
    </QueryClientProvider>
  );
  return renderToStaticMarkup(
    wrap(<AisleMode planId={PLAN} params={{ aisle: "A" }} layout={layout} aisle="A" switchScope={SWITCH} />),
  );
}

/** The header: the title, the scope control on One aisle and the search field. */
function expectHeader(markup: string) {
  expect(markup).toMatch(/<h1[^>]*>Locations<\/h1>/);
  expect(markup).toContain('role="radiogroup" aria-label="Locations view"');
  expect(markup).toMatch(/role="radio" aria-checked="true"[^>]*>One aisle</);
  expect(markup).toMatch(/role="radio" aria-checked="false"[^>]*>Whole warehouse</);
  expect(markup).toMatch(/<input[^>]*type="search"/);
  expect(markup.indexOf("<h1")).toBeLessThan(markup.indexOf('role="radiogroup"'));
}

describe("fr42 retro 86 One aisle header while the wall loads or fails", () => {
  it("fr42_retro86_the_header_is_shown_while_the_wall_loads", () => {
    const markup = aisleMode(new QueryClient());
    expectHeader(markup);
    expect(markup).toMatch(/<p role="status"[^>]*>Opening the plan…<\/p>/);
    // The aisle tabs and the wall come only with the wall's data.
    expect(markup).not.toContain('role="tablist"');
    expect(markup).not.toContain('role="grid"');
  });

  it("fr42_retro86_the_header_is_shown_when_the_wall_fails", () => {
    // `retryOnMount: false` keeps the seeded error (a server render never fetches).
    const queryClient = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    queryClient
      .getQueryCache()
      .build(queryClient, { queryKey: planWallKey(PLAN, "A") })
      .setState({ status: "error", error: new Error("The wall could not be loaded."), fetchStatus: "idle" });
    const markup = aisleMode(queryClient);
    expectHeader(markup);
    expect(markup).toMatch(/<p role="alert"[^>]*>The wall could not be loaded.<\/p>/);
    expect(markup).not.toContain("Opening the plan");
    expect(markup).not.toContain('role="tablist"');
  });
});

function storage(values: Record<string, string>): Storage {
  return {
    getItem: (key: string) => values[key] ?? null,
    setItem: (key: string, value: string) => {
      values[key] = value;
    },
  } as unknown as Storage;
}

describe("fr42 retro 86 `?loc=` leaves the URL once pinned", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("fr42_retro86_the_pinned_url_drops_loc_and_keeps_the_other_keys", () => {
    const params = { loc: "A-01-02-03", part: "8044172", rec: "run:1", move: "4" };
    expect(pinHandledHref(PLAN, "A", params)).toBe("/plans/p1/locations?aisle=A&part=8044172&rec=run%3A1&move=4");
    // A bare `?loc=` link: the URL becomes the chosen aisle only.
    expect(pinHandledHref(PLAN, "A", { loc: "A-01-02-03" })).toBe("/plans/p1/locations?aisle=A");
  });

  it("fr42_retro86_the_stored_last_view_has_no_loc_after_the_pin", () => {
    const values: Record<string, string> = {};
    vi.stubGlobal("localStorage", storage(values));
    // The link is recorded first, then the URL the pin leaves.
    rememberPlanView(`/plans/${PLAN}/locations`, "loc=A-01-02-03");
    rememberPlanView(`/plans/${PLAN}/locations`, new URL(pinHandledHref(PLAN, "A", { loc: "A-01-02-03" }), "http://x").search);
    expect(JSON.parse(values[planViewKey(PLAN)])).toEqual({ step: "locations", query: { aisle: "A" } });
    // A reopened plan opens that view: no `loc`, so nothing pins.
    expect(storedPlanViewHref(PLAN)).toBe("/plans/p1/locations?aisle=A");
  });

  it("fr42_retro86_after_the_pin_one_aisle_opens_on_the_urls_aisle", () => {
    // The URL the pin leaves keeps `aisle`: a reload (or the reopened plan's stored view) opens One
    // aisle on it, whatever scope and aisle are stored, and pins nothing.
    const params = parseLocationParams(new URL(pinHandledHref(PLAN, "C", { loc: "C-01-01-01" }), "http://x").searchParams);
    expect(params).toEqual({ aisle: "C" });
    expect(chooseScope(params, "warehouse")).toBe("aisle");
    expect(chooseAisle(urlAisle(params, undefined), "A", ["A", "B", "C"])).toBe("C");
  });

  it("fr42_retro86_a_bare_loc_opens_the_aisle_that_holds_the_location", () => {
    const layout = { aisles: [LAYOUT, { ...LAYOUT, aisle: "C", cells: [cellAt("C-01-02-03", "C")] }] } as LayoutView;
    const aisles = ["A", "C"];
    // Not the stored or the first aisle: the location's own.
    expect(chooseAisle(urlAisle({ loc: "C-01-02-03" }, layout), "A", aisles)).toBe("C");
    // An explicit `?aisle=` still wins; an unknown location or no layout yet keeps the order.
    expect(urlAisle({ aisle: "A", loc: "C-01-02-03" }, layout)).toBe("A");
    expect(chooseAisle(urlAisle({ loc: "Z-99" }, layout), "A", aisles)).toBe("A");
    expect(urlAisle({ loc: "C-01-02-03" }, undefined)).toBeUndefined();
    expect(urlAisle({}, layout)).toBeUndefined();
  });
});

describe("fr42 retro 86 the moves drawer's focus repair on a version jump", () => {
  const request = { sentOn: 7 };

  it("fr42_retro86_drawer_refocus_runs_one_version_ahead", () => {
    expect(refocusDue(request, undefined, 7)).toBe(false);
    expect(refocusDue(request, undefined, 8)).toBe(true);
  });

  it("fr42_retro86_drawer_refocus_runs_two_or_more_versions_ahead", () => {
    expect(refocusDue(request, undefined, 9)).toBe(true);
    expect(refocusDue(request, undefined, 12)).toBe(true);
  });

  it("fr42_retro86_drawer_refocus_does_not_run_again_on_a_later_version", () => {
    // Once it has run for this request, later versions move nothing; a new command asks again.
    expect(refocusDue(request, request, 10)).toBe(false);
    expect(refocusDue({ sentOn: 10 }, request, 11)).toBe(true);
    expect(refocusDue(undefined, undefined, 11)).toBe(false);
  });
});
