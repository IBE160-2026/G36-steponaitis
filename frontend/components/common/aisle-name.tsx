// An aisle's name with its categories after it in brackets (FR-45): "Aisle A (Filters, Fluids)",
// or just "Aisle A" for an aisle without categories. The open aisle's heading in the Locations and
// Best locations steps; the name is the heading's own weight, the categories are plain text.

import { aisleHeading, categoriesInBrackets } from "@/lib/copy";

export function AisleName({ aisle, categories }: { aisle: string; categories: readonly string[] }) {
  return (
    <>
      {aisleHeading(aisle)}
      {categories.length > 0 && (
        <span className="type-body text-ink-secondary" data-aisle-categories={aisle}>
          {` ${categoriesInBrackets(categories)}`}
        </span>
      )}
    </>
  );
}
