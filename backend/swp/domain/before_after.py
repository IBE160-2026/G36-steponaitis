"""Before/after counts per aisle and for the whole warehouse (FR-37, AD-3, AD-14).

Pure: `build_before_after` compares the import ("before", via `planning.import_copy`) with
a planning copy ("after") the caller has already replayed. `build_before_after_view` is the
view behind GET /api/plans/{id}/before-after: one `replay` per request, it never writes.
Both sides use the current best-location marks; classes and pick groups come from
`analysis` and are never recomputed.

Two of the measures show what rule 1 does (FR-24): `empty_best`, the empty best locations,
and `fast_best_column`, the average column of the fast-moving parts whose current location is
best. Columns are counted from 1 as the planner counts them (the kernel's column + 1).
"""

from collections.abc import Sequence
from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated

from pydantic import BaseModel, PlainSerializer

from swp.domain.analysis import Analysis
from swp.domain.columns import Columns
from swp.domain.import_data import ImportData
from swp.domain.ordering import aisle_order, part_number_order
from swp.domain.planning import (
    PlanningCopy,
    aisle_of,
    current_aisle,
    current_location,
    import_copy,
    is_best,
    is_empty,
    is_occupied,
    listed_parts,
    replay,
)
from swp.domain.state import BestMark, PlanState

ONE_DECIMAL = Decimal("0.1")


class Count(BaseModel):
    before: int
    after: int


def _one_decimal_text(value: Decimal) -> str:
    """The plain string of a value already rounded to one decimal, the decimal kept: "4.0",
    never "4" (the kernel's `Dec` drops trailing zeros)."""
    return format(value.quantize(ONE_DECIMAL, rounding=ROUND_HALF_UP), "f")


OneDecimal = Annotated[
    Decimal, PlainSerializer(_one_decimal_text, return_type=str, when_used="json")
]
"""A Decimal shown with exactly one decimal on the wire (FR-37)."""


class Average(BaseModel):
    """An average rounded to one decimal (half up) on each side, sent with that one decimal
    ("4.0"); None when there is nothing to take the average of."""

    before: OneDecimal | None
    after: OneDecimal | None


class AisleBeforeAfter(BaseModel):
    aisle: str
    moved_in: list[str]
    moved_out: list[str]
    fast_in_best: Count
    pick_groups_together: Count
    occupied: Count
    empty: Count
    empty_best: Count
    fast_best_column: Average


class BeforeAfterTotal(BaseModel):
    fast_in_best: Count
    pick_groups_together: Count
    occupied: Count
    empty: Count
    empty_best: Count
    fast_best_column: Average


class BeforeAfter(BaseModel):
    aisles: list[AisleBeforeAfter]
    total: BeforeAfterTotal


def _aisles_holding(copy: PlanningCopy, part: str) -> set[str]:
    """The aisles where `part` has stock above zero at some location."""
    return {aisle_of(copy, location) for location, qty in copy.stock_of(part).items() if qty > 0}


def _fast_in_best(
    copy: PlanningCopy, fast_parts: list[str], marks: Sequence[BestMark], columns: Columns
) -> dict[str, list[int]]:
    """Per aisle: the column, counted from 1, of every fast part whose current location is
    best, one entry per part (a part counts once)."""
    in_best: dict[str, list[int]] = {}
    for part in fast_parts:
        current = current_location(copy, part)
        if current is not None and is_best(copy, current, marks):
            in_best.setdefault(aisle_of(copy, current), []).append(columns.of(current) + 1)
    return in_best


def _average(values: Sequence[int]) -> Decimal | None:
    """The mean of `values` to one decimal, half up; None without values."""
    if not values:
        return None
    return (Decimal(sum(values)) / len(values)).quantize(ONE_DECIMAL, rounding=ROUND_HALF_UP)


def _empty_best(copy: PlanningCopy, marks: Sequence[BestMark]) -> dict[str, int]:
    """Per aisle: the best locations that are empty."""
    counts: dict[str, int] = {}
    for code, location in copy.locations.items():
        if is_best(copy, code, marks) and is_empty(copy, code):
            counts[location.aisle] = counts.get(location.aisle, 0) + 1
    return counts


def _groups_together(copy: PlanningCopy, analysis: Analysis) -> dict[str, int]:
    """Per aisle: pick groups whose two parts' current aisles are that aisle."""
    counts: dict[str, int] = {}
    for group in analysis.pick_groups:
        aisle = current_aisle(copy, group.part_a)
        if aisle is not None and aisle == current_aisle(copy, group.part_b):
            counts[aisle] = counts.get(aisle, 0) + 1
    return counts


def _occupied(copy: PlanningCopy) -> dict[str, int]:
    counts: dict[str, int] = {}
    for code, location in copy.locations.items():
        if is_occupied(copy, code):
            counts[location.aisle] = counts.get(location.aisle, 0) + 1
    return counts


def build_before_after(
    data: ImportData, copy: PlanningCopy, analysis: Analysis, marks: Sequence[BestMark]
) -> BeforeAfter:
    """Per-aisle and total before/after counts: the import against the planning copy."""
    before = import_copy(data)
    fast = [
        p for p, entry in listed_parts(data, analysis).items() if entry.movement_class == "fast"
    ]
    parts = set(before.by_part) | set(copy.by_part)
    held_before = {part: _aisles_holding(before, part) for part in parts}
    held_after = {part: _aisles_holding(copy, part) for part in parts}
    columns = copy.columns  # a fact of the import: one instance serves both sides
    fast_b = _fast_in_best(before, fast, marks, columns)
    fast_a = _fast_in_best(copy, fast, marks, columns)
    groups_b, groups_a = _groups_together(before, analysis), _groups_together(copy, analysis)
    occ_b, occ_a = _occupied(before), _occupied(copy)
    free_b, free_a = _empty_best(before, marks), _empty_best(copy, marks)
    sizes: dict[str, int] = {}
    for location in data.locations.values():
        sizes[location.aisle] = sizes.get(location.aisle, 0) + 1

    rows = []
    for aisle in aisle_order(sizes):
        moved_in = (p for p in parts if aisle in held_after[p] and aisle not in held_before[p])
        moved_out = (p for p in parts if aisle in held_before[p] and aisle not in held_after[p])
        rows.append(
            AisleBeforeAfter(
                aisle=aisle,
                moved_in=part_number_order(moved_in),
                moved_out=part_number_order(moved_out),
                fast_in_best=Count(
                    before=len(fast_b.get(aisle, ())), after=len(fast_a.get(aisle, ()))
                ),
                pick_groups_together=Count(
                    before=groups_b.get(aisle, 0), after=groups_a.get(aisle, 0)
                ),
                occupied=Count(before=occ_b.get(aisle, 0), after=occ_a.get(aisle, 0)),
                empty=Count(
                    before=sizes[aisle] - occ_b.get(aisle, 0),
                    after=sizes[aisle] - occ_a.get(aisle, 0),
                ),
                empty_best=Count(before=free_b.get(aisle, 0), after=free_a.get(aisle, 0)),
                fast_best_column=Average(
                    before=_average(fast_b.get(aisle, ())), after=_average(fast_a.get(aisle, ()))
                ),
            )
        )

    def total(field: str) -> Count:
        counts = [getattr(row, field) for row in rows]
        return Count(before=sum(c.before for c in counts), after=sum(c.after for c in counts))

    return BeforeAfter(
        aisles=rows,
        total=BeforeAfterTotal(
            fast_in_best=total("fast_in_best"),
            pick_groups_together=total("pick_groups_together"),
            occupied=total("occupied"),
            empty=total("empty"),
            empty_best=total("empty_best"),
            # Over every such part, not the mean of the aisles' averages.
            fast_best_column=Average(
                before=_average([column for columns in fast_b.values() for column in columns]),
                after=_average([column for columns in fast_a.values() for column in columns]),
            ),
        ),
    )


class BeforeAfterView(BaseModel):
    version: int
    has_moves: bool
    aisles: list[AisleBeforeAfter]
    total: BeforeAfterTotal


def build_before_after_view(
    data: ImportData, analysis: Analysis, state: PlanState, version: int
) -> BeforeAfterView:
    """The plan's before/after as it is now. `has_moves` is whether any effective move is
    left after replay (a move undone by moving back counts as none)."""
    result = replay(data, state.steps)
    counts = build_before_after(data, result.copy, analysis, state.best_marks)
    return BeforeAfterView(
        version=version,
        has_moves=len(result.moves) > 0,
        aisles=counts.aisles,
        total=counts.total,
    )
