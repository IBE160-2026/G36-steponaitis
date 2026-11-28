import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { PickGroupPart, PickGroupRow, PickGroupsView as PickGroupsData } from "@/lib/api/plans";
import { emptyMessage, groupCountLine, otherLocationsLine, PickGroupsView } from "@/modules/pick-groups/pick-groups-page";

// Story 2.5: the pick groups table (FR-20, UX-DR29). Rendered to static markup; Vitest has no DOM.

type Ref = NonNullable<PickGroupPart["current_location"]>;

function ref(code: string): Ref {
  const [aisle, section, level, position] = code.split("-");
  return { code, aisle, level, section, position, is_best: false };
}

/** A part at `location` (a code like "A-01-02-03", its aisle first), or with no current location. */
function part(number: string, location: string | null, others: string[] = []): PickGroupPart {
  return {
    part: number,
    description: `Description ${number}`,
    aisle: location === null ? null : ref(location).aisle,
    current_location: location === null ? null : ref(location),
    other_locations: others.map(ref),
  };
}

function group(
  a: [string, string | null],
  b: [string, string | null],
  shared_jobs: number,
  same_aisle: boolean,
): PickGroupRow {
  return { part_a: part(...a), part_b: part(...b), shared_jobs, same_aisle };
}

// Server order is kept even where it is not the shared-jobs order the server would send.
const ROWS = [
  group(["8100", "A-01-01-01"], ["8200", "B-02-03-04"], 1234, false),
  group(["9100", "D-05-01-02"], ["9200", "D-06-02-01"], 6, true),
  group(["1008614-00", null], ["2300", "C-03-04-05"], 7, false),
  // Equal aisles but the server says not the same aisle: the server flag wins (AD-3).
  group(["5000", "A-07-01-01"], ["5100", "A-08-01-01"], 5, false),
];

function text(markup: string): string {
  return markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

describe("fr20 group count line", () => {
  it("fr20_group_count_line", () => {
    expect(groupCountLine(10)).toBe("10 pick groups");
    expect(groupCountLine(1)).toBe("1 pick group");
    expect(groupCountLine(1500)).toBe("1,500 pick groups");
  });
});

describe("uxdr29 pick groups table", () => {
  it("uxdr29_pick_groups_table_markup", () => {
    const view: PickGroupsData = { version: 1, min_shared_jobs: 5, pick_groups: ROWS };
    const markup = renderToStaticMarkup(<PickGroupsView view={view} />);
    const plain = text(markup);
    expect(markup).toContain('aria-label="Pick groups"');
    expect(plain).toContain("4 pick groups");
    expect(markup).toContain(">Overview of parts often picked together</h1>");
    for (const head of ["Part A", "Part B", "Shared jobs", "Location of part A", "Location of part B", "Same aisle"]) {
      expect(plain).toContain(head);
    }
    expect(plain).not.toContain("Aisle of part");
    // Each part's current location code, not its aisle.
    for (const code of ["A-01-01-01", "B-02-03-04", "D-05-01-02", "D-06-02-01", "C-03-04-05"]) {
      expect(markup).toContain(`data-current-location="${code}">${code}</span>`);
    }
    expect(plain).toContain("8100 Description 8100");
    expect(plain).toContain("8200 Description 8200");
    expect(plain).toContain("1,234");
    expect(markup).toMatch(/data-same-aisle="true"[^>]*><svg[^>]*data-icon="link"/);
    expect(markup).toContain("Same aisle</span>");
    expect(markup).toContain('data-same-aisle="false">Different aisles<');
    expect(plain).toContain("No current location");
    const serverFlag = markup.slice(markup.indexOf(">5000<"));
    expect(serverFlag).toContain('data-same-aisle="false">Different aisles<');
    expect(serverFlag).not.toContain('data-same-aisle="true"');
    const order = ["8100", "9100", "1008614-00", "5000"].map((part) => plain.indexOf(`${part} Description`));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(plain).not.toContain(emptyMessage(5));
    // No part here has other locations: no second line.
    expect(markup).not.toContain("data-other-locations");
    expect(plain).not.toContain("Other location");
  });

  it("fr20_other_locations_under_the_current_location", () => {
    expect(otherLocationsLine(["A-01-02-01"])).toBe("Other location: A-01-02-01");
    expect(otherLocationsLine(["A-01-02-01", "B-03-01-02"])).toBe("Other locations: A-01-02-01, B-03-01-02");
    const row: PickGroupRow = {
      // Server order of the other locations is kept, not re-sorted.
      part_a: part("1200", "C-01-01-01", ["B-03-01-02", "A-01-02-01"]),
      part_b: part("9100", "D-05-01-02", ["D-09-09-09"]),
      shared_jobs: 9,
      same_aisle: false,
    };
    const markup = renderToStaticMarkup(<PickGroupsView view={{ version: 1, min_shared_jobs: 5, pick_groups: [row] }} />);
    expect(markup).toContain('data-current-location="C-01-01-01">C-01-01-01</span>');
    expect(markup).toContain('data-other-locations="true">Other locations: B-03-01-02, A-01-02-01</span>');
    expect(markup).toContain('data-current-location="D-05-01-02">D-05-01-02</span>');
    expect(markup).toContain('data-other-locations="true">Other location: D-09-09-09</span>');
    // The current location comes first in its cell.
    expect(markup.indexOf(">C-01-01-01<")).toBeLessThan(markup.indexOf("Other locations: B-03-01-02"));
  });

  it("uxdr29_empty_state", () => {
    const markup = renderToStaticMarkup(<PickGroupsView view={{ version: 1, min_shared_jobs: 5, pick_groups: [] }} />);
    expect(text(markup)).toContain("No pick groups: no two parts share 5 or more jobs in the period.");
    expect(markup).not.toContain("<table");
    expect(text(markup)).not.toMatch(/\d pick group/);
  });

  it("fr20_empty_message_uses_the_servers_min_shared_jobs", () => {
    expect(emptyMessage(5)).toBe("No pick groups: no two parts share 5 or more jobs in the period.");
    expect(emptyMessage(3)).toBe("No pick groups: no two parts share 3 or more jobs in the period.");
    const markup = renderToStaticMarkup(<PickGroupsView view={{ version: 2, min_shared_jobs: 3, pick_groups: [] }} />);
    expect(text(markup)).toContain(emptyMessage(3));
    expect(text(markup)).not.toContain("share 5 or more");
  });
});
