import jsQR from "jsqr";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";
import * as importsApi from "@/lib/api/imports";
import { type AisleLabels, type LabelsView as LabelsData, planLabelsKey, planRootKey } from "@/lib/api/plans";
import {
  CHOOSE_LABEL_HINT,
  CHOSEN_LABEL_GONE,
  chosenLabelLine,
  LABEL_COPIES_INVALID,
  LABEL_TYPE,
  LABEL_TYPE_NAMES,
  LABELS_AFTER_MOVES,
  LABELS_EMPTY_AISLE,
  LABELS_LOAD_FAILED,
  LABELS_PRINT_BUSY,
  labelsCountLine,
  labelsFoundLine,
  labelsHeading,
  MAX_LABEL_COPIES,
  NO_LABELS_TO_PRINT,
  noLabelLine,
} from "@/lib/copy";
import { createPrintFlow } from "@/lib/print";
import { parseLabelType, planLabelsHref } from "@/lib/view-state/urls";
import { LABEL_TYPE_CHOICES, LabelTypeMenu } from "@/modules/labels/label-type-menu";
import {
  aisleWithLabelOf,
  chooseAisle,
  findChosenLabel,
  labelCodePt,
  LabelsLoadFailed,
  LabelsView,
  parseLabelCopies,
} from "@/modules/labels/labels-page";

// Story 14.1: the location labels print view (FR-48, NFR-9). A label is one (location, part): the
// location code in large text and, on the same line, a QR code of the part number (decided
// 2026-11-28); the part number is not printed as text (decided 2026-12-02). Rendered to static markup; Vitest has no DOM, so the QR codes are
// rasterised from the rendered path and decoded with jsQR.

const PLAN = "11111111-2222-3333-4444-555555555555";

type Pair = readonly [code: string, part: string];

function aisle(name: string, pairs: readonly Pair[]): AisleLabels {
  return {
    aisle: name,
    labels: pairs.map(([code, part]) => ({
      location: { code, aisle: name, level: "1", section: null, position: null, is_best: false },
      part,
      description: describe_(part),
    })),
  };
}

/** The server's description of `part`: none for "0100", a long one for "70455". */
function describe_(part: string): string {
  if (part === "0100") return "";
  if (part === "70455") return "Shock absorber, rear - Mercedes Sprinter 2.0 Petrol, left and right side";
  return `Oil filter ${part}`;
}

// Server order, deliberately not sorted: mixed code and part patterns, lowercase, a part number
// that looks like a location code, and one location with two parts (two labels, P1 then P2).
const A_PAIRS: readonly Pair[] = [
  ["A-19-03-01", "70455"],
  ["A-01-01-10", "P1"],
  ["A-01-01-10", "P2"],
  ["a-2b", "ab-12/x"],
  ["A1", "0100"],
  ["A-01-01-02", "B-01-01-01"],
  ["R-12-x-9", "30400 3050"],
  ["a-01-01-01-C1", "XK-2000-55-LONG.PART_1"],
];
const A_CODES = A_PAIRS.map(([code]) => code);
const A_PARTS = A_PAIRS.map(([, part]) => part);
const B_PAIRS: readonly Pair[] = [
  ["B-01-01-01", "Q1"],
  ["B-01-01-02", "Q2"],
];
const LABELS: LabelsData = { version: 1, aisles: [aisle("A", A_PAIRS), aisle("B", B_PAIRS), aisle("C", [])] };

function html(props: Partial<Parameters<typeof LabelsView>[0]> = {}): string {
  return renderToStaticMarkup(<LabelsView labels={LABELS} aisle={LABELS.aisles[0]} {...props} />);
}

function labelCodes(markup: string): string[] {
  return [...markup.matchAll(/data-label="([^"]*)"/g)].map((match) => match[1]);
}

function labelParts(markup: string): string[] {
  return [...markup.matchAll(/data-label-part="([^"]*)"/g)].map((match) => match[1]);
}

const SCALE = 4;

/** Rasterises one rendered QR `<svg>` at `SCALE` px per module and decodes it with jsQR. */
function decode(svg: string): string | undefined {
  const size = Number(/viewBox="0 0 (\d+) \1"/.exec(svg)?.[1]);
  const d = /<path d="([^"]*)"/.exec(svg)?.[1] ?? "";
  const width = size * SCALE;
  const rgba = new Uint8ClampedArray(width * width * 4).fill(255);
  for (const [, x, y] of d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    for (let dy = 0; dy < SCALE; dy++) {
      for (let dx = 0; dx < SCALE; dx++) {
        const offset = ((Number(y) * SCALE + dy) * width + Number(x) * SCALE + dx) * 4;
        rgba[offset] = rgba[offset + 1] = rgba[offset + 2] = 0;
      }
    }
  }
  return jsQR(rgba, width, width)?.data;
}

/** Every element of a React tree (function components are not called). */
function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...elements(node.props.children as ReactNode)];
}

/** The view's one primary button (Print), as a React element. */
function printButton(props: Partial<Parameters<typeof LabelsView>[0]> = {}): ReactElement<Record<string, unknown>> {
  const tree = LabelsView({ labels: LABELS, aisle: LABELS.aisles[0], ...props });
  const primaries = elements(tree).filter((element) => element.props.variant === "primary");
  expect(primaries).toHaveLength(1);
  return primaries[0];
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fr48 location labels", () => {
  it("test_fr48_qr_encodes_exact_code", () => {
    const markup = html();
    const labels = markup.split("<div data-label=").slice(1);
    expect(labels).toHaveLength(A_PAIRS.length);
    labels.forEach((label, index) => {
      const [code, part] = A_PAIRS[index];
      expect(/^"([^"]*)"/.exec(label)?.[1]).toBe(code);
      expect(/data-label-part="([^"]*)"/.exec(label)?.[1]).toBe(part);
      const svg = label.slice(label.indexOf("<svg"), label.indexOf("</svg>"));
      expect(svg).toContain('role="img"');
      expect(svg).toContain(`aria-label="QR code ${part}"`);
      // The QR code gives the part number and nothing else: never the location code.
      const decoded = decode(svg);
      expect(decoded).toBe(part);
      expect(decoded).not.toBe(code);
      // The label prints the location code large, then the QR code, and no other text: the part
      // number is given by the QR code only.
      const card = `<div data-label=${label.split("<div data-label-row")[0]}`;
      const spans = [...card.matchAll(/<span([^>]*)>([^<]*)<\/span>/g)];
      expect(spans.map((span) => span[2])).toEqual([code]);
      expect(spans[0][1]).toContain("data-label-code");
      expect(spans[0][1]).toContain("text-[20pt]");
      expect(card.indexOf("<span")).toBeLessThan(card.indexOf("<svg"));
      expect(card.replace(/<svg.*?<\/svg>/s, "").replace(/<[^>]*>/g, "")).toBe(code);
      // A code of up to 10 characters is set in 20pt; a longer one proportionally smaller, so it
      // still fits whole left of the QR code.
      const size = /style="font-size:([^"]*)"/.exec(spans[0][1])?.[1];
      expect(size).toBe(code.length <= 10 ? undefined : `${labelCodePt(code)}pt`);
      // A code too wide even then ends with an ellipsis instead of running under the QR code.
      expect(spans[0][1]).toContain("min-w-0 truncate");
    });
  });

  it("fr48_a_long_code_is_set_smaller_so_it_fits_on_the_line", () => {
    expect(labelCodePt("A1")).toBe(20);
    expect(labelCodePt("A-01-01-01")).toBe(20);
    // Proportional to the length, rounded down: 11 characters take the room of 10 at 20pt.
    expect(labelCodePt("A-01-01-011")).toBe(18.18);
    expect(labelCodePt("a-01-01-01-C1")).toBe(15.38);
    expect(labelCodePt("A".repeat(20))).toBe(10);
    // Never smaller than 8pt: beyond that the code ends with an ellipsis.
    expect(labelCodePt("A".repeat(25))).toBe(8);
    expect(labelCodePt("A".repeat(60))).toBe(8);
    expect(html()).toContain('style="font-size:15.38pt"');
  });

  it("fr48_label_type_button_is_next_to_print_and_part_labels_are_a_view_choice", () => {
    expect(LABEL_TYPE).toBe("Label type");
    expect(LABEL_TYPE_CHOICES).toEqual(["location", "part"]);
    expect(LABEL_TYPE_NAMES).toEqual({ location: "Location labels", part: "Part labels" });
    // The button follows Print in the toolbar (which never prints) and is not a primary button.
    const markup = html();
    const toolbar = markup.slice(markup.indexOf("data-labels-toolbar"), markup.indexOf("data-paper"));
    const buttons = [...toolbar.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((match) => match[0]);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain(">Print<");
    expect(buttons[1]).toContain("data-label-type-button");
    expect(buttons[1]).toContain("Label type");
    expect(buttons[1]).toContain('aria-haspopup="menu"');
    expect(buttons[1]).not.toContain("bg-ink");
    // The view hands the shown type and the change handler to the menu.
    const onTypeChange = vi.fn();
    const tree = LabelsView({ labels: LABELS, aisle: LABELS.aisles[0], type: "part", onTypeChange });
    const menus = elements(tree).filter((element) => element.type === LabelTypeMenu);
    expect(menus).toHaveLength(1);
    expect(menus[0].props.type).toBe("part");
    expect(menus[0].props.onTypeChange).toBe(onTypeChange);
    // Location labels are the default, and the heading names the type.
    expect(html()).toContain('data-label-type="location"');
    expect(html()).toContain(labelsHeading("A"));
    const part = html({ type: "part" });
    expect(part).toContain('data-label-type="part"');
    expect(part).toContain(labelsHeading("A", "part"));
    expect(labelsHeading("A", "part")).toBe("Part labels · Aisle A");
    // The type is in the URL: `type=part`, left out for location labels; unknown values are location labels.
    expect(planLabelsHref(PLAN, "B", "part")).toBe(`/plans/${PLAN}/labels?aisle=B&type=part`);
    expect(planLabelsHref(PLAN, "B", "location")).toBe(`/plans/${PLAN}/labels?aisle=B`);
    expect(planLabelsHref(PLAN, undefined, "part")).toBe(`/plans/${PLAN}/labels?type=part`);
    expect(parseLabelType({ type: "part" })).toBe("part");
    expect(parseLabelType(new URLSearchParams("aisle=A&type=part"))).toBe("part");
    expect(parseLabelType({ type: "location" })).toBe("location");
    expect(parseLabelType({ type: "shelf" })).toBe("location");
    expect(parseLabelType({})).toBe("location");
  });

  it("fr48_part_label_shows_description_then_part_number_then_the_qr_code", () => {
    const markup = html({ type: "part" });
    // The same labels in the same order as the location labels.
    expect(labelCodes(markup)).toEqual(A_CODES);
    expect(labelParts(markup)).toEqual(A_PARTS);
    const labels = markup.split("<div data-label=").slice(1);
    expect(labels).toHaveLength(A_PAIRS.length);
    labels.forEach((label, index) => {
      const [code, part] = A_PAIRS[index];
      const card = `<div data-label=${label.split("<div data-label-row")[0]}`;
      expect(card).toContain("flex h-[42mm] flex-col items-center");
      const spans = [...card.matchAll(/<span([^>]*)>([^<]*)<\/span>/g)];
      const description = describe_(part);
      if (description === "") {
        // A part without a description: the part number is the first line.
        expect(spans.map((span) => span[2])).toEqual([part]);
      } else {
        // The description in bold bigger letters on top, at most two lines.
        expect(spans.map((span) => span[2])).toEqual([description, part]);
        expect(spans[0][1]).toContain("data-label-description");
        expect(spans[0][1]).toContain("line-clamp-2");
        expect(spans[0][1]).toContain("text-[13pt]");
        expect(spans[0][1]).toContain("font-bold");
      }
      // The part number slightly smaller under it, not bold.
      const number = spans[spans.length - 1][1];
      expect(number).toContain("data-label-part-number");
      expect(number).toContain("text-[11pt]");
      expect(number).not.toContain("font-bold");
      expect(number).toContain("max-w-full shrink-0 truncate");
      // The QR code of the part number at the bottom, after both lines.
      const svg = card.slice(card.indexOf("<svg"), card.indexOf("</svg>"));
      expect(card.lastIndexOf("</span>")).toBeLessThan(card.indexOf("<svg"));
      expect(svg).toContain(`aria-label="QR code ${part}"`);
      expect(svg).toContain("mt-auto size-[22mm] shrink-0");
      expect(decode(svg)).toBe(part);
      // The location code is not printed on a part label.
      const text = card.replace(/<svg.*?<\/svg>/s, "").replace(/<[^>]*>/g, "");
      expect(text).toBe(`${description}${part}`);
      if (code !== part) expect(text).not.toContain(code);
    });
    // Rows of 3 that never break, as the location labels.
    const rows = markup.split("data-label-row").slice(1);
    expect(rows.map((row) => labelCodes(row).length)).toEqual([3, 3, 2]);
    expect(markup).toContain(labelsCountLine(A_PAIRS.length));
  });

  it("fr48_labels_render_in_response_order_one_per_location_and_part", () => {
    const markup = html();
    expect(labelCodes(markup)).toEqual(A_CODES);
    expect(labelParts(markup)).toEqual(A_PARTS);
    // A location with two parts gets two labels, in the server's part order.
    expect(labelCodes(markup).filter((code) => code === "A-01-01-10")).toHaveLength(2);
    const rows = markup.split("data-label-row").slice(1);
    expect(rows.map((row) => labelCodes(row.split("data-label-row")[0]).length)).toEqual([3, 3, 2]);
    for (const row of markup.match(/<div data-label-row[^>]*>/g) ?? []) expect(row).toContain("break-inside-avoid");
    expect(markup).toContain(labelsHeading("A"));
    expect(markup).toContain(labelsCountLine(A_PAIRS.length));
    expect(markup).not.toContain("data-labels-empty");
    expect(labelsHeading("A")).toBe("Location labels · Aisle A");
    expect(labelsCountLine(123)).toBe("123 labels");
    expect(labelsCountLine(1)).toBe("1 label");
    // The picker lists every server aisle in order, the shown one selected.
    expect([...markup.matchAll(/<option[^>]*value="([^"]*)"/g)].map((match) => match[1])).toEqual(["A", "B", "C"]);
    expect(markup).toMatch(/<option[^>]*value="A" selected=""/);
    const b = html({ aisle: LABELS.aisles[1] });
    expect(labelCodes(b)).toEqual(["B-01-01-01", "B-01-01-02"]);
    expect(labelParts(b)).toEqual(["Q1", "Q2"]);
    expect(b).toMatch(/<option[^>]*value="B" selected=""/);
  });

  it("fr48_aisle_without_stock_shows_an_empty_paper_and_says_so", () => {
    const markup = html({ aisle: LABELS.aisles[2] });
    // The aisle is in the picker and selected; the paper is there, with no row, label or QR code.
    expect(markup).toMatch(/<option[^>]*value="C" selected=""/);
    expect(markup).toContain("data-paper");
    expect(markup).not.toContain("data-label-row");
    expect(labelCodes(markup)).toEqual([]);
    expect(markup).not.toContain("<svg");
    expect(markup).toMatch(/data-labels-count[^>]*>0 labels</);
    expect(labelsCountLine(0)).toBe("0 labels");
    expect(LABELS_EMPTY_AISLE).toBe("No parts are stocked in this aisle.");
    // The line is in the toolbar, which never prints.
    const toolbar = markup.slice(markup.indexOf("data-labels-toolbar"), markup.indexOf("data-paper"));
    expect(toolbar).toMatch(new RegExp(`data-labels-empty[^>]*>${LABELS_EMPTY_AISLE}<`));
    // Nothing to print: Print is disabled and says why.
    expect(printButton({ aisle: LABELS.aisles[2] }).props.disabledReason).toBe(NO_LABELS_TO_PRINT);
    expect(NO_LABELS_TO_PRINT).toBe("There are no labels to print.");
  });

  it("fr48_says_the_labels_show_the_stock_after_the_moves", () => {
    expect(LABELS_AFTER_MOVES).toBe(
      "The labels show each part where the plan puts it. Print them after the moves are carried out.",
    );
    for (const shown of [LABELS.aisles[0], LABELS.aisles[2]]) {
      const markup = html({ aisle: shown });
      // On screen only: the line is in the toolbar, which never prints.
      const toolbar = markup.slice(markup.indexOf("data-labels-toolbar"), markup.indexOf("data-paper"));
      expect(toolbar).toMatch(new RegExp(`data-labels-note[^>]*>${LABELS_AFTER_MOVES}<`));
      expect(markup.slice(markup.indexOf("data-paper"))).not.toContain(LABELS_AFTER_MOVES);
    }
  });

  it("fr48_print_waits_while_the_labels_are_fetched", () => {
    expect(printButton().props.disabledReason).toBeUndefined();
    expect(printButton().props["aria-busy"]).toBeUndefined();
    const busy = printButton({ fetching: true });
    expect(busy.props.disabledReason).toBe(LABELS_PRINT_BUSY);
    expect(busy.props["aria-busy"]).toBe(true);
    expect(LABELS_PRINT_BUSY).toBe("Getting the latest labels…");
    // The paper stays while the refetch runs; no error shows.
    const markup = html({ fetching: true });
    expect(labelCodes(markup)).toEqual(A_CODES);
    expect(markup).not.toContain("data-labels-error");
  });

  it("fr48_failed_refetch_shows_the_error_above_the_paper_and_disables_print", () => {
    const error = new Error("The plan is busy. Try again.");
    const markup = html({ error });
    // The error is on screen only, between the toolbar and the stale paper.
    const alert = /<div data-labels-error="true" class="print:hidden"><p role="alert"[^>]*>([^<]*)<\/p><\/div>/.exec(markup);
    expect(alert?.[1]).toBe("The plan is busy. Try again.");
    expect(markup.indexOf("data-labels-toolbar")).toBeLessThan(markup.indexOf("data-labels-error"));
    expect(markup.indexOf("data-labels-error")).toBeLessThan(markup.indexOf("data-paper"));
    expect(labelCodes(markup)).toEqual(A_CODES);
    expect(printButton({ error }).props.disabledReason).toBe(LABELS_LOAD_FAILED);
    // A new fetch after the failure says it is fetching; an error without a message has the default.
    expect(printButton({ error, fetching: true }).props.disabledReason).toBe(LABELS_PRINT_BUSY);
    expect(html({ error: new Error("") })).toMatch(new RegExp(`role="alert"[^>]*>${LABELS_LOAD_FAILED}<`));
    // A deleted plan is left to the shared query hook: no message here.
    const deleted = new ApiError(404, "plan_not_found", "This plan does not exist.");
    expect(html({ error: deleted })).not.toContain("data-labels-error");
    expect(printButton({ error: deleted }).props.disabledReason).toBeUndefined();
  });

  it("fr48_toolbar_is_print_hidden_and_paper_prints_bare", () => {
    const markup = html();
    expect(markup).toMatch(/data-labels-toolbar[^>]*print:hidden/);
    expect(markup).toMatch(/data-paper[^>]*print:p-0[^>]*print:shadow-none/);
    // One line per label: the code and the QR code side by side (a row, not a column), 26mm tall.
    expect(markup).toContain("flex h-[26mm] items-center justify-center overflow-hidden");
    expect(markup).not.toContain("flex-col items-center");
    expect(markup).not.toContain("data-label-part-text");
    expect(markup).toContain("grid-cols-3");
    expect(markup).toContain("font-code text-[20pt]");
    // The QR code is at least 20mm wide and never shrinks to fit.
    expect(markup).toContain("size-[22mm] shrink-0");
  });

  it("fr48_labels_query_is_plan_scoped", () => {
    // Under `['plan', planId]`, so a confirmed command refetches the labels.
    expect(planLabelsKey(PLAN)).toEqual([...planRootKey(PLAN), "labels"]);
    expect(planLabelsKey(PLAN)).toEqual(["plan", PLAN, "labels"]);
    // No import-scoped labels client is left behind.
    expect(Object.keys(importsApi).filter((name) => /labels/i.test(name))).toEqual([]);
  });

  it("fr48_print_asks_the_page_to_print", () => {
    // Print is the one primary button; the page refetches and prints after the render (below).
    const onPrint = vi.fn();
    const button = printButton({ onPrint });
    expect(button.props.children).toBe("Print");
    (button.props.onClick as () => void)();
    expect(onPrint).toHaveBeenCalledTimes(1);
  });

  it("fr48_ad17_print_fetches_again_and_prints_only_after_the_new_labels_are_rendered", async () => {
    const print = vi.fn();
    const flow = createPrintFlow(print, LABELS_LOAD_FAILED);
    // The labels on screen were fetched at 100; Print refetches and gets labels fetched at 200.
    flow.committed(100);
    expect(print).not.toHaveBeenCalled();
    expect(await flow.request(async () => ({ isSuccess: true, dataUpdatedAt: 200, error: null }))).toBeNull();
    flow.committed(100);
    expect(print).not.toHaveBeenCalled();
    flow.committed(200);
    expect(print).toHaveBeenCalledTimes(1);
    // A later render (a command's refetch) prints nothing more.
    flow.committed(300);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("fr48_ad17_a_failed_refetch_never_prints", async () => {
    const print = vi.fn();
    const flow = createPrintFlow(print, LABELS_LOAD_FAILED);
    const error = await flow.request(async () => ({ isSuccess: false, dataUpdatedAt: 100, error: null }));
    expect(error?.message).toBe(LABELS_LOAD_FAILED);
    flow.committed(100);
    flow.committed(500);
    expect(print).not.toHaveBeenCalled();
  });

  it("fr48_plan_labels_href", () => {
    expect(planLabelsHref(PLAN)).toBe(`/plans/${PLAN}/labels`);
    expect(planLabelsHref(PLAN, "B")).toBe(`/plans/${PLAN}/labels?aisle=B`);
    expect(planLabelsHref("a b", "A 1")).toBe("/plans/a%20b/labels?aisle=A+1");
  });

  it("fr48_aisle_choice_falls_back_to_the_first_server_aisle", () => {
    expect(chooseAisle(LABELS.aisles, "B")?.aisle).toBe("B");
    expect(chooseAisle(LABELS.aisles, "A")?.aisle).toBe("A");
    expect(chooseAisle(LABELS.aisles, undefined)?.aisle).toBe("A");
    expect(chooseAisle(LABELS.aisles, "ZZ")?.aisle).toBe("A");
    expect(chooseAisle(LABELS.aisles, "b")?.aisle).toBe("A");
    expect(chooseAisle([], "A")).toBeUndefined();
  });

  it("fr48_load_error_shows_the_message_and_no_paper", () => {
    const markup = renderToStaticMarkup(<LabelsLoadFailed error={new Error("This import no longer exists.")} />);
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("This import no longer exists.");
    expect(markup).not.toContain("data-paper");
  });
});

// The Labels page's search field (FR-15 as on Parts): a chosen part or location shows the first
// server aisle with a label of it, outlines those labels and says how many; no label says why.
describe("fr15 fr48 labels search", () => {
  function found(markup: string): string[] {
    return [...markup.matchAll(/data-label="([^"]*)" data-label-part="([^"]*)" data-label-found="true"/g)].map(
      (match) => `${match[1]} ${match[2]}`,
    );
  }

  it("fr15_fr48_search_field_sits_in_the_toolbar_which_never_prints", () => {
    const markup = html({ search: <input data-test-search="" /> });
    const toolbar = markup.slice(markup.indexOf("data-labels-toolbar"), markup.indexOf("data-paper"));
    expect(toolbar).toContain("data-test-search");
    expect(markup).toMatch(/data-labels-toolbar[^>]*print:hidden/);
  });

  it("fr15_fr48_a_found_location_outlines_its_labels_and_says_how_many", () => {
    const markup = html({ found: { target: { kind: "location", value: "A-01-01-10" } } });
    expect(found(markup)).toEqual(["A-01-01-10 P1", "A-01-01-10 P2"]);
    expect(markup).toMatch(/data-labels-found[^>]*>Location A-01-01-10: 2 labels in aisle A\.</);
    // The outline is screen only.
    expect(markup).toMatch(/data-label-found="true" class="[^"]*print:outline-none/);
  });

  it("fr15_fr48_a_found_part_matches_its_number_exactly", () => {
    // "B-01-01-01" is a part number in aisle A and a location code in aisle B (AD-3: never parsed).
    const markup = html({ found: { target: { kind: "part", value: "B-01-01-01" } }, type: "part" });
    expect(found(markup)).toEqual(["A-01-01-02 B-01-01-01"]);
    expect(labelsFoundLine({ kind: "part", value: "B-01-01-01" }, 1, "A")).toBe("Part B-01-01-01: 1 label in aisle A.");
    expect(aisleWithLabelOf(LABELS.aisles, { kind: "location", value: "B-01-01-01" })?.aisle).toBe("B");
    expect(aisleWithLabelOf(LABELS.aisles, { kind: "part", value: "Q2" })?.aisle).toBe("B");
  });

  it("fr15_fr48_a_result_without_a_label_says_why", () => {
    const part = { kind: "part", value: "NOPE" } as const;
    const location = { kind: "location", value: "A-99" } as const;
    expect(aisleWithLabelOf(LABELS.aisles, part)).toBeUndefined();
    expect(html({ found: { target: part } })).toContain(`>${noLabelLine(part)}<`);
    expect(noLabelLine(part)).toBe("Part NOPE has no label: it is not stocked in any location.");
    expect(noLabelLine(location)).toBe("Location A-99 has no label: no part is stocked there.");
    expect(found(html({ found: { target: part } }))).toEqual([]);
  });

  it("fr15_fr48_a_label_in_another_aisle_is_not_called_missing", () => {
    // While the page moves to aisle B, aisle A says nothing rather than "no label".
    const markup = html({ found: { target: { kind: "part", value: "Q1" } } });
    expect(markup).toMatch(/data-labels-found[^>]*><\/p>/);
  });
});

// Printing one label (decided 2026-12-06): a label chosen on the paper or with Search prints alone,
// in the shown label type, as many times as Copies says (1 to MAX_LABEL_COPIES).
describe("fr48 print one label", () => {
  const onChoose = () => {};
  const chosen = { code: "B-01-01-02", part: "Q2" };

  /** The markup of the print-only paper of copies, or "" when there is none. */
  function onePaper(markup: string): string {
    const start = markup.indexOf("data-paper-one");
    return start < 0 ? "" : markup.slice(start);
  }

  it("fr48_copies_are_a_whole_number_from_1_to_99", () => {
    expect(MAX_LABEL_COPIES).toBe(99);
    expect(parseLabelCopies("1")).toBe(1);
    expect(parseLabelCopies(" 12 ")).toBe(12);
    expect(parseLabelCopies("99")).toBe(99);
    for (const wrong of ["", "0", "100", "2.5", "-1", "abc", "1e2", "007a"]) expect(parseLabelCopies(wrong)).toBeNull();
    expect(LABEL_COPIES_INVALID).toBe("Enter a whole number of copies from 1 to 99.");
  });

  it("fr48_a_choosable_label_is_a_toggle_button_and_the_page_says_how_to_choose", () => {
    const markup = html({ onChoose });
    expect(markup).toContain(`>${CHOOSE_LABEL_HINT}<`);
    expect(markup).toMatch(/data-label="A-19-03-01" data-label-part="70455"[^>]*role="button" tabindex="0" aria-pressed="false" aria-label="Label A-19-03-01, part 70455"/);
    // Without a chooser (e.g. a static render) the cards are plain.
    expect(html()).not.toContain('role="button" tabindex="0"');
    expect(html()).not.toContain(CHOOSE_LABEL_HINT);
  });

  it("fr48_the_chosen_label_is_marked_and_the_bar_offers_copies_and_print_label", () => {
    const markup = html({ aisle: LABELS.aisles[1], onChoose, chosen, copies: "4" });
    expect(markup).toMatch(/data-label="B-01-01-02" data-label-part="Q2"[^>]*data-label-chosen="true"[^>]*aria-pressed="true"/);
    expect(markup).toMatch(/data-label="B-01-01-01" data-label-part="Q1"[^>]*aria-pressed="false"/);
    expect(markup).toContain(`>${chosenLabelLine("Q2", "B-01-01-02")}<`);
    expect(chosenLabelLine("Q2", "B-01-01-02")).toBe("Chosen label: part Q2 in B-01-01-02");
    expect(markup).toMatch(/data-labels-copies[^>]*value="4"/);
    expect(markup).toMatch(/>Print label</);
    expect(markup).not.toContain(CHOOSE_LABEL_HINT);
    // The bar is in the toolbar, which never prints; nothing but the aisle prints until Print label.
    const toolbar = markup.slice(markup.indexOf("data-labels-toolbar"), markup.indexOf("data-paper"));
    expect(toolbar).toContain("data-labels-print-one");
    expect(onePaper(markup)).toBe("");
  });

  it("fr48_print_label_prints_only_the_chosen_label_copies_times_in_the_shown_type", () => {
    const markup = html({ onChoose, chosen, copies: "5", printingOne: true, type: "part" });
    // The aisle's paper does not print; the paper of copies prints only (hidden on screen).
    expect(markup).toMatch(/data-paper="true" data-label-type="part" class="[^"]*print:hidden/);
    const one = onePaper(markup);
    expect(one).toMatch(/^data-paper-one="true" data-label-type="part" class="[^"]*\bhidden print:flex/);
    expect(labelCodes(one)).toEqual(Array(5).fill("B-01-01-02"));
    expect(one.match(/data-label-part-number/g)).toHaveLength(5);
    // Rows of 3, never broken across pages; the copies are plain cards, never buttons or marked.
    expect(one.match(/data-label-row/g)).toHaveLength(2);
    expect(one).not.toContain('role="button"');
    expect(one).not.toContain("data-label-chosen");
  });

  it("fr48_a_chosen_label_gone_from_the_plan_never_prints", () => {
    const gone = { code: "A-01-01-10", part: "Q9" };
    expect(findChosenLabel(LABELS.aisles, gone)).toBeUndefined();
    expect(findChosenLabel(LABELS.aisles, chosen)?.location.code).toBe("B-01-01-02");
    const markup = html({ onChoose, chosen: gone, printingOne: true });
    expect(markup).toContain(`>${CHOSEN_LABEL_GONE}<`);
    expect(onePaper(markup)).toBe("");
    expect(markup).not.toMatch(/data-paper="true" data-label-type="location" class="[^"]*print:hidden/);
  });

  it("fr48_wrong_copies_say_why_and_print_nothing", () => {
    const markup = html({ onChoose, chosen, copies: "0", printingOne: true });
    expect(markup).toContain(LABEL_COPIES_INVALID);
    expect(markup).toContain('aria-invalid="true"');
    expect(onePaper(markup)).toBe("");
  });
});
