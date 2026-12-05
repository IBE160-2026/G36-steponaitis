"""FR-24/FR-27/FR-28/FR-29/FR-31/AD-14: rule 1 packs the best locations from column 1 (domain
only).

Hand-built imports. An aisle is `n` columns of locations `<aisle>-<column>` on level 1 (and
`<aisle>-<column>/<level>` above it), with Section 1 and Position = the column, so "column 2"
in a test is the location `A-2`. A location of a best aisle that a test neither stocks nor
lists as empty holds a medium-moving filler part, which rule 1 never moves.

A run goes rule 1 for the fast-moving parts (`rule_1`), rule 2, rule 3, and last rule 1 for
the medium-moving parts (`rule_1_fill`).
"""

import uuid
from decimal import Decimal

import pytest

import swp.domain.columns as columns_module
from swp.domain.analysis import Analysis, MovementClass, PartAnalysis, PickGroup
from swp.domain.apply import apply
from swp.domain.commands import (
    ApplyAll,
    ApplyOtherLocation,
    ManualMove,
    RemoveBestMark,
    SetBestMark,
)
from swp.domain.import_data import ImportData, InventoryLine, LocationData
from swp.domain.ordering import column_order, farthest_column_order
from swp.domain.planning import StepFold, fits_rule_1_from, replay
from swp.domain.recommendations import build_recommendations_view, other_locations
from swp.domain.rules import RuleMove, rule_1, rule_1_fill
from swp.domain.state import AisleMark, BestMark, LocationMark, NoSpace, PlanState, Run
from tests.domain.answer_key import CTX, apply_command, command, empty_analysis, run_command

A = [AisleMark(aisle="A")]


def _code(aisle: str, column: int, level: int) -> str:
    return f"{aisle}-{column}" if level == 1 else f"{aisle}-{column}/{level}"


def _class(picks: int) -> MovementClass:
    if picks >= 24:
        return "fast"
    if picks >= 6:
        return "medium"
    return "slow" if picks >= 1 else "dead"


def _plan(
    aisles: dict[str, int],
    stock: dict[str, tuple[str, int]],
    *,
    empty: set[str] | None = None,
    fill: str = "A",
    levels: int = 1,
) -> tuple[ImportData, Analysis]:
    """`aisles`: aisle -> its number of columns. `stock`: part -> (location, picks). The
    locations of the `fill` aisles that are neither stocked nor in `empty` get a filler."""
    locations: dict[str, LocationData] = {}
    for aisle, width in aisles.items():
        for column in range(1, width + 1):
            for level in range(1, levels + 1):
                locations[_code(aisle, column, level)] = LocationData(
                    walk_path=Decimal(len(locations) * 10),
                    aisle=aisle,
                    level=str(level),
                    section="1",
                    position=str(column),
                )
    placed = dict(stock)
    taken = {location for location, _ in stock.values()} | (empty or set())
    for code, location in locations.items():
        if location.aisle in fill and code not in taken:
            placed[f"~{code}"] = (code, 10)
    data = ImportData(
        locations=locations,
        inventory=[
            InventoryLine(part=part, location=location, quantity=Decimal(1))
            for part, (location, _) in placed.items()
        ],
        parts={part: f"Part {part}" for part in placed},
        transactions=[],
    )
    parts = {
        part: PartAnalysis(picks=picks, movement_class=_class(picks))
        for part, (_, picks) in placed.items()
    }
    return data, empty_analysis().model_copy(update={"parts": parts})


def _rule_1(
    data: ImportData, analysis: Analysis, state: PlanState
) -> tuple[list[tuple[str, str, str]], list[NoSpace]]:
    moves, no_space = rule_1(data, replay(data, state.steps).copy, analysis, state)
    assert all(isinstance(move, RuleMove) and move.rule == "rule_1" for move in moves)
    return [(m.part, m.from_location, m.to_location) for m in moves], no_space


def _rule_1_and_fill(
    data: ImportData, analysis: Analysis, state: PlanState
) -> tuple[list[tuple[str, str, str]], list[NoSpace]]:
    """Rule 1 for the fast-moving parts and then the medium fill, as a run without rule 2
    and rule 3 moves makes them."""
    copy = replay(data, state.steps).copy
    moves, no_space = rule_1(data, copy, analysis, state)
    fill = rule_1_fill(data, copy, analysis, state, moves, no_space)
    assert all(move.rule == "rule_1" for move in fill)
    return [(m.part, m.from_location, m.to_location) for m in [*moves, *fill]], no_space


def _outcome(run: Run) -> list[tuple[int, str, str, str]]:
    return [(r.number, r.rule, r.part, r.to_location) for r in run.recommendations]


def _latest(state: PlanState) -> Run:
    return state.runs[-1]


def _mark(state: PlanState, mark: BestMark, data: ImportData, analysis: Analysis) -> PlanState:
    set_mark = SetBestMark(command_id=uuid.uuid4(), base_version=1, mark=mark)
    return command(state, set_mark, data, analysis).state


def _apply_all(state: PlanState, data: ImportData, analysis: Analysis) -> PlanState:
    return command(state, ApplyAll(command_id=uuid.uuid4(), base_version=1), data, analysis).state


# --- The I/O matrix of the spec, row by row ---


def test_fr24_fast_outside_take_the_lowest_columns_most_picks_first() -> None:
    data, analysis = _plan(
        {"A": 9, "Z": 2}, {"X": ("Z-1", 40), "Y": ("Z-2", 30)}, empty={"A-2", "A-5", "A-9"}
    )

    moves, no_space = _rule_1(data, analysis, PlanState(best_marks=A))

    assert moves == [("X", "Z-1", "A-2"), ("Y", "Z-2", "A-5")]
    assert no_space == []


def test_fr24_fast_in_best_farthest_from_column_1_moves_closer() -> None:
    data, analysis = _plan({"A": 8}, {"P": ("A-3", 30), "Q": ("A-8", 25)}, empty={"A-1"})

    moves, no_space = _rule_1(data, analysis, PlanState(best_marks=A))

    # The part in column 8 gets column 1 although P has more picks; P stays.
    assert moves == [("Q", "A-8", "A-1")]
    assert no_space == []


def test_fr24_fast_in_best_gets_nothing_without_a_lower_column() -> None:
    # Empty best in column 6; fast-moving parts in best locations in columns 2 and 6.
    data, analysis = _plan(
        {"A": 6, "B": 6}, {"P": ("A-2", 30), "Q": ("B-6", 40)}, empty={"A-6"}, fill="AB"
    )
    state = PlanState(best_marks=[AisleMark(aisle="A"), AisleMark(aisle="B")])

    assert _rule_1(data, analysis, state) == ([], [])


def test_fr24_medium_outside_fill_what_the_fast_movers_and_rules_2_and_3_leave() -> None:
    # S (slow, in a best location) gets a rule 2 move; the medium fill comes after it.
    data, analysis = _plan(
        {"A": 5, "Z": 4},
        {"X": ("Z-1", 40), "N": ("Z-2", 9), "M": ("Z-3", 20), "S": ("A-5", 2)},
        empty={"A-1", "A-3", "A-4"},
    )

    run = _latest(run_command(data, analysis, PlanState(best_marks=A)).state)

    assert _outcome(run) == [
        (1, "rule_1", "X", "A-1"),
        (2, "rule_2", "S", "Z-4"),
        (3, "rule_1", "M", "A-3"),
        (4, "rule_1", "N", "A-4"),
    ]
    assert run.no_space == []


def test_fr24_fr26_rule_3_takes_its_best_location_before_the_medium_fill() -> None:
    # Two empty best locations in partner R's aisle A. P (medium, in a pick group with R)
    # gets its rule 3 move into the first in location-code order ("A-10" < "A-9"); M, with
    # more picks than P, fills the other one afterwards; P gets no fill move.
    data, analysis = _plan(
        {"A": 10, "Z": 2},
        {"P": ("Z-1", 10), "M": ("Z-2", 20), "R": ("A-1", 15)},
        empty={"A-9", "A-10"},
    )
    analysis = analysis.model_copy(
        update={"pick_groups": [PickGroup(part_a="P", part_b="R", shared_jobs=6)]}
    )

    run = _latest(run_command(data, analysis, PlanState(best_marks=A)).state)

    assert [(r.number, r.rule, r.part, r.to_location, r.partner) for r in run.recommendations] == [
        (1, "rule_3", "P", "A-10", "R"),
        (2, "rule_1", "M", "A-9", None),
    ]
    assert run.no_space == []


def test_fr24_fr26_fill_takes_no_medium_part_that_is_in_a_pick_group() -> None:
    # P moves to its partner R in aisle Y under rule 3. R is medium-moving and outside the
    # best locations, with more picks than M, but the fill leaves it with P: M fills.
    data, analysis = _plan(
        {"A": 2, "Y": 2, "Z": 2},
        {"P": ("Z-1", 10), "M": ("Z-2", 12), "R": ("Y-1", 20)},
        empty={"A-1"},
    )
    analysis = analysis.model_copy(
        update={"pick_groups": [PickGroup(part_a="P", part_b="R", shared_jobs=6)]}
    )

    run = _latest(run_command(data, analysis, PlanState(best_marks=A)).state)

    assert [(r.number, r.rule, r.part, r.to_location, r.partner) for r in run.recommendations] == [
        (1, "rule_3", "P", "Y-2", "R"),
        (2, "rule_1", "M", "A-1", None),
    ]
    assert run.no_space == []


def test_fr24_fr26_fill_leaves_a_pick_group_that_waits_to_rule_3() -> None:
    # F (fast) and M (medium) are a pick group in different aisles. Rule 3 waits in run 1,
    # because F has a rule 1 move; the fill leaves M alone, so run 2 can bring M to F.
    data, analysis = _plan(
        {"A": 3, "Y": 1, "Z": 1}, {"F": ("Z-1", 30), "M": ("Y-1", 10)}, empty={"A-1", "A-2"}
    )
    analysis = analysis.model_copy(
        update={"pick_groups": [PickGroup(part_a="F", part_b="M", shared_jobs=6)]}
    )

    state = run_command(data, analysis, PlanState(best_marks=A)).state
    assert _outcome(_latest(state)) == [(1, "rule_1", "F", "A-1")]

    state = run_command(data, analysis, _apply_all(state, data, analysis)).state
    assert _outcome(_latest(state)) == [(1, "rule_3", "M", "A-2")]


def test_fr24_fr26_fast_part_beside_a_partner_is_not_moved_closer() -> None:
    # Q (column 8) and its partner R (column 7) share aisle A, so Q stays; P in column 6,
    # the next part from the far end, takes column 1 instead.
    data, analysis = _plan(
        {"A": 8}, {"P": ("A-6", 30), "Q": ("A-8", 25), "R": ("A-7", 10)}, empty={"A-1"}
    )
    analysis = analysis.model_copy(
        update={"pick_groups": [PickGroup(part_a="Q", part_b="R", shared_jobs=6)]}
    )

    moves, no_space = _rule_1(data, analysis, PlanState(best_marks=A))

    assert moves == [("P", "A-6", "A-1")]
    assert no_space == []


def test_fr24_fr26_fast_part_with_its_partner_in_another_aisle_moves_closer() -> None:
    data, analysis = _plan({"A": 8, "Z": 1}, {"Q": ("A-8", 25), "R": ("Z-1", 10)}, empty={"A-1"})
    analysis = analysis.model_copy(
        update={"pick_groups": [PickGroup(part_a="Q", part_b="R", shared_jobs=6)]}
    )

    moves, _ = _rule_1(data, analysis, PlanState(best_marks=A))

    assert moves == [("Q", "A-8", "A-1")]


def test_fr24_fr27_medium_that_is_no_space_under_rule_3_gets_no_fill_move() -> None:
    # P's partner R sits in aisle Y, which has no empty location: P is "no space" under
    # rule 3 and is skipped by the fill, although it has more picks than M.
    data, analysis = _plan(
        {"A": 3, "Y": 1, "Z": 2},
        {"P": ("Z-1", 20), "M": ("Z-2", 10), "R": ("Y-1", 23)},
        empty={"A-1", "A-2"},
    )
    analysis = analysis.model_copy(
        update={"pick_groups": [PickGroup(part_a="P", part_b="R", shared_jobs=6)]}
    )

    run = _latest(run_command(data, analysis, PlanState(best_marks=A)).state)

    # R, the partner, is in a pick group too: the fill takes neither of them.
    assert _outcome(run) == [(1, "rule_1", "M", "A-1")]
    assert run.no_space == [NoSpace(part="P", rule="rule_3", partner="R", aisle="Y")]


def test_fr24_fr27_fill_skips_handled_parts_and_taken_locations() -> None:
    data, analysis = _plan(
        {"A": 4, "Z": 3},
        {"M": ("Z-1", 20), "N": ("Z-2", 9), "O": ("Z-3", 8)},
        empty={"A-1", "A-2", "A-3"},
    )
    state = PlanState(best_marks=A)
    copy = replay(data, []).copy
    earlier = [RuleMove(rule="rule_3", part="M", from_location="Z-1", to_location="A-1")]

    fill = rule_1_fill(data, copy, analysis, state, earlier, [NoSpace(part="N", rule="rule_3")])

    assert fill == [RuleMove(rule="rule_1", part="O", from_location="Z-3", to_location="A-2")]


def test_fr24_fr27_too_few_locations_is_no_space_for_fast_and_nothing_for_medium() -> None:
    data, analysis = _plan(
        {"A": 3, "Z": 3},
        {"Y": ("Z-1", 30), "X": ("Z-2", 40), "M": ("Z-3", 20)},
        empty={"A-2"},
    )

    moves, no_space = _rule_1_and_fill(data, analysis, PlanState(best_marks=A))

    assert moves == [("X", "Z-2", "A-2")]
    assert no_space == [NoSpace(part="Y", rule="rule_1")]
    run = _latest(run_command(data, analysis, PlanState(best_marks=A)).state)
    assert _outcome(run) == [(1, "rule_1", "X", "A-2")]
    assert run.no_space == no_space


def test_fr24_fr29_medium_move_is_outdated_by_marks_when_its_from_location_is_marked_best() -> None:
    data, analysis = _plan({"A": 3, "Z": 3}, {"M": ("Z-3", 20)}, empty={"A-1"})
    state = run_command(data, analysis, PlanState(best_marks=A)).state
    [rec] = _latest(state).recommendations
    assert (rec.rule, rec.part, rec.to_location, rec.status) == ("rule_1", "M", "A-1", "open")

    applied = command(
        state,
        SetBestMark(command_id=uuid.uuid4(), base_version=1, mark=LocationMark(location="Z-3")),
        data,
        analysis,
    )

    [rec] = _latest(applied.state).recommendations
    assert rec.status == "outdated"
    assert rec.outdated is not None and rec.outdated.cause == "marks"
    assert ("recommendations_outdated", 1, "marks") in [
        (e.type, getattr(e, "count", None), getattr(e, "cause", None)) for e in applied.events
    ]


# --- The order of the empty best locations and of the parts (AD-14) ---


def test_fr24_column_1_of_every_aisle_comes_before_column_2_of_any() -> None:
    fast = {f"F{n}": (f"Z-{n}", 50 - n) for n in range(1, 9)}
    data, analysis = _plan({"B": 2, "A": 2, "Z": 4}, fast, fill="", levels=2)
    state = PlanState(best_marks=[AisleMark(aisle="A"), AisleMark(aisle="B")])

    moves, no_space = _rule_1(data, analysis, state)

    # Within a column by aisle, then level; the parts most picks first.
    assert [(part, to) for part, _, to in moves] == [
        ("F1", "A-1"),
        ("F2", "A-1/2"),
        ("F3", "B-1"),
        ("F4", "B-1/2"),
        ("F5", "A-2"),
        ("F6", "A-2/2"),
        ("F7", "B-2"),
        ("F8", "B-2/2"),
    ]
    assert no_space == []


def test_fr24_walk_path_aisle_counts_its_columns_in_walk_path_order() -> None:
    # Aisle W has no Section or Position, so its wall follows the Walk Path: W-c, W-a, W-b.
    # Column 1 of W is W-c, although W-a comes first in location-code order. Aisle A is
    # sectioned; its column 2 comes after column 1 of both aisles.
    def walk(aisle: str, walk_path: int, column: str | None = None) -> LocationData:
        return LocationData(
            walk_path=Decimal(walk_path),
            aisle=aisle,
            level="1",
            section=None if column is None else "1",
            position=column,
        )

    locations = {
        "W-a": walk("W", 10),
        "W-b": walk("W", 20),
        "W-c": walk("W", 0),
        "A-1": walk("A", 30, "1"),
        "A-2": walk("A", 40, "2"),
        "Z-1": walk("Z", 50, "1"),
        "Z-2": walk("Z", 60, "2"),
        "Z-3": walk("Z", 70, "3"),
    }
    stock = {"F": ("Z-1", 40), "G": ("Z-2", 30), "H": ("Z-3", 25), "~A-1": ("A-1", 10)}
    data = ImportData(
        locations=locations,
        inventory=[
            InventoryLine(part=part, location=location, quantity=Decimal(1))
            for part, (location, _) in stock.items()
        ],
        parts={part: f"Part {part}" for part in stock},
        transactions=[],
    )
    parts = {
        part: PartAnalysis(picks=picks, movement_class=_class(picks))
        for part, (_, picks) in stock.items()
    }
    analysis = empty_analysis().model_copy(update={"parts": parts})
    state = PlanState(best_marks=[AisleMark(aisle="A"), AisleMark(aisle="W")])

    moves, no_space = _rule_1(data, analysis, state)

    assert moves == [("F", "Z-1", "W-c"), ("G", "Z-2", "A-2"), ("H", "Z-3", "W-a")]
    assert no_space == []


def test_fr24_ad14_column_order_and_farthest_column_order() -> None:
    data, analysis = _plan({"A": 3, "B": 3}, {}, fill="", levels=11)
    column_of = replay(data, []).copy.columns.of

    # Levels sort as numbers (2 before 10), the code breaks the last tie.
    assert column_order(
        ["B-1", "A-2", "A-1/10", "A-1/2", "A-1", "A-1"], data.locations, column_of
    ) == ["A-1", "A-1/2", "A-1/10", "B-1", "A-2"]
    parts = {
        "P": PartAnalysis(picks=30, movement_class="fast"),
        "Q": PartAnalysis(picks=30, movement_class="fast"),
        "R": PartAnalysis(picks=40, movement_class="fast"),
        "S": PartAnalysis(picks=99, movement_class="fast"),
    }
    current = {"S": "A-1", "Q": "B-3", "P": "A-3/2", "R": "A-3"}
    # Highest column first, then most picks, then part number.
    assert farthest_column_order(current, parts, column_of) == ["R", "P", "Q", "S"]
    assert analysis.parts == {}


def test_fr24_fast_in_best_stop_at_the_first_location_that_is_no_closer() -> None:
    # Q (column 8) takes column 1 and P (column 5) takes column 4; R (column 4) has only
    # column 6 left, which is no closer to column 1.
    data, analysis = _plan(
        {"A": 8},
        {"P": ("A-5", 60), "Q": ("A-8", 25), "R": ("A-4/2", 30)},
        empty={"A-1", "A-4", "A-6"},
        levels=2,
    )

    moves, no_space = _rule_1(data, analysis, PlanState(best_marks=A))

    assert moves == [("Q", "A-8", "A-1"), ("P", "A-5", "A-4")]
    assert no_space == []


def test_fr24_ad7_run_order_fast_movers_rule_2_rule_3_then_medium_movers() -> None:
    # Recommendations are numbered in run order: rule 1's medium fill comes after rules 2
    # and 3, so rule 1's numbers are not one block.
    data, analysis = _plan(
        {"A": 7, "Z": 5},
        {
            "M": ("Z-1", 23),
            "X": ("Z-2", 24),
            "Q": ("A-6", 90),
            "S": ("A-7", 0),
            "P": ("Z-3", 6),
            "R": ("A-5", 7),
        },
        empty={"A-1", "A-2", "A-3", "A-4"},
    )
    analysis = analysis.model_copy(
        update={"pick_groups": [PickGroup(part_a="P", part_b="R", shared_jobs=9)]}
    )

    run = _latest(run_command(data, analysis, PlanState(best_marks=A)).state)

    assert _outcome(run) == [
        (1, "rule_1", "X", "A-1"),  # fast-moving, from outside the best locations
        (2, "rule_1", "Q", "A-2"),  # fast-moving, closer to column 1
        (3, "rule_2", "S", "Z-4"),
        (4, "rule_3", "P", "A-3"),
        (5, "rule_1", "M", "A-4"),  # medium-moving, fills what is left
    ]
    assert run.no_space == []


# --- What rule 1 never does ---


def test_fr24_medium_in_a_best_location_stays_even_with_fast_movers_behind_it() -> None:
    # No swap and no move into an occupied location: M keeps column 1.
    data, analysis = _plan({"A": 5}, {"M": ("A-1", 10), "P": ("A-5", 80)}, empty={"A-5/2"})
    two_levels, analysis_2 = _plan(
        {"A": 5}, {"M": ("A-1", 10), "P": ("A-5", 80)}, empty={"A-5/2"}, levels=2
    )

    assert _rule_1_and_fill(data, analysis, PlanState(best_marks=A)) == ([], [])
    # An empty best location in P's own column changes nothing either.
    assert _rule_1_and_fill(two_levels, analysis_2, PlanState(best_marks=A)) == ([], [])


def test_fr24_fr27_medium_and_fast_in_best_are_never_no_space() -> None:
    data, analysis = _plan({"A": 3, "Z": 2}, {"M": ("Z-1", 20), "Q": ("A-3", 30)})

    assert _rule_1_and_fill(data, analysis, PlanState(best_marks=A)) == ([], [])
    # Without any best location the medium-moving part still gets nothing.
    assert _rule_1_and_fill(data, analysis, PlanState()) == (
        [],
        [NoSpace(part="Q", rule="rule_1")],
    )


def test_fr24_fr27_kept_parts_and_parts_without_a_location_are_skipped() -> None:
    data, analysis = _plan(
        {"A": 8, "Z": 3},
        {"X": ("Z-1", 40), "M": ("Z-2", 20), "N": ("Z-3", 9), "Q": ("A-8", 30), "P": ("A-7", 30)},
        empty={"A-1", "A-2", "A-3"},
    )
    gone = data.model_copy(
        update={
            "inventory": [
                line.model_copy(update={"quantity": Decimal(0)}) if line.part == "N" else line
                for line in data.inventory
            ]
        }
    )
    state = PlanState(best_marks=A, keep_marks=["X", "Q", "M"])

    # X, Q and M are kept, N has no stock: only P moves, and nobody is "no space".
    assert _rule_1_and_fill(gone, analysis, state) == ([("P", "A-7", "A-1")], [])
    # Without the keep marks and with N in stock all five move, the medium ones last.
    assert _rule_1_and_fill(data, analysis, PlanState(best_marks=A)) == (
        [("X", "Z-1", "A-1"), ("Q", "A-8", "A-2"), ("P", "A-7", "A-3")],
        [],
    )


def test_fr24_fr27_each_part_and_each_location_once_and_never_virtual() -> None:
    data, analysis = _plan(
        {"A": 6, "Z": 3},
        {"X": ("Z-1", 40), "M": ("Z-2", 20), "Q": ("A-6", 30)},
        empty={"A-1", "A-2", "A-3", "A-4"},
    )
    virtual = data.model_copy(update={"virtual_locations": ["A-1"]})

    moves, _ = _rule_1_and_fill(virtual, analysis, PlanState(best_marks=A))

    assert moves == [("X", "Z-1", "A-2"), ("Q", "A-6", "A-3"), ("M", "Z-2", "A-4")]
    assert len({part for part, _, _ in moves}) == len({to for _, _, to in moves}) == 3


def test_fr24_fr27_a_location_a_move_frees_is_offered_in_a_later_run() -> None:
    data, analysis = _plan({"A": 8, "Z": 1}, {"Q": ("A-8", 30), "M": ("Z-1", 20)}, empty={"A-1"})

    state = run_command(data, analysis, PlanState(best_marks=A)).state
    # Q leaves column 8 for column 1; column 8 is not offered to M in the same run.
    assert [(r.part, r.to_location) for r in _latest(state).recommendations] == [("Q", "A-1")]

    state = run_command(data, analysis, _apply_all(state, data, analysis)).state
    assert [(r.part, r.from_location, r.to_location) for r in _latest(state).recommendations] == [
        ("M", "Z-1", "A-8")
    ]


def test_fr24_rule_1_settles_and_a_run_on_the_same_state_gives_no_move() -> None:
    """No part moves back and forth between runs: every rule 1 move goes into a best
    location or to a lower column, so the runs end, and a run on the settled state gives
    nothing."""
    stock = {f"F{n}": (f"Z-{n}", 60 - n) for n in range(1, 4)}
    stock |= {f"M{n}": (f"Z-{n + 3}", 20 - n) for n in range(1, 5)}
    stock |= {"Q1": ("A-9", 30), "Q2": ("B-7", 31), "Q3": ("A-4/2", 32)}
    empty = {"A-1", "A-2/2", "B-3", "B-5", "A-6", "B-8", "B-9/2"}
    data, analysis = _plan({"A": 9, "B": 9, "Z": 7}, stock, empty=empty, fill="AB", levels=2)
    state = PlanState(best_marks=[AisleMark(aisle="A"), AisleMark(aisle="B")])
    column_of = replay(data, []).copy.columns.of
    best = {code for code, location in data.locations.items() if location.aisle in "AB"}

    rounds = 0
    while True:
        state = run_command(data, analysis, state).state
        rule_1_recs = [r for r in _latest(state).recommendations if r.rule == "rule_1"]
        if not rule_1_recs:
            break
        rounds += 1
        assert rounds <= 10, "rule 1 keeps moving parts"
        for rec in rule_1_recs:
            assert rec.to_location in best
            if rec.from_location in best:  # closer to column 1, never sideways or back
                assert column_of(rec.to_location) < column_of(rec.from_location)
        state = _apply_all(state, data, analysis)

    assert rounds >= 2
    again = run_command(data, analysis, state).state
    assert [r for r in _latest(again).recommendations if r.rule == "rule_1"] == []
    assert [n for n in _latest(again).no_space if n.rule == "rule_1"] == []
    # Every fast-moving and every medium-moving part outside the best locations is in now.
    copy = replay(data, state.steps).copy
    for part in [*(f"F{n}" for n in range(1, 4)), *(f"M{n}" for n in range(1, 5))]:
        assert set(copy.stock_of(part)) & best, part


# --- FR-29: the mark test of a rule 1 recommendation ---


def test_fr24_fits_rule_1_from() -> None:
    data, _ = _plan({"A": 3}, {}, fill="")
    copy = replay(data, []).copy

    # From outside the best locations every class fits, whatever the columns.
    assert fits_rule_1_from(copy, "medium", "A-1", "A-3", False)
    assert fits_rule_1_from(copy, None, "A-1", "A-3", False)
    # From a best location only a fast-moving part going to a lower column.
    assert fits_rule_1_from(copy, "fast", "A-3", "A-1", True)
    assert not fits_rule_1_from(copy, "fast", "A-2", "A-2", True)
    assert not fits_rule_1_from(copy, "fast", "A-1", "A-3", True)
    assert not fits_rule_1_from(copy, "medium", "A-3", "A-1", True)
    assert not fits_rule_1_from(copy, None, "A-3", "A-1", True)


def test_fr24_fr29_fast_move_from_a_location_marked_best_holds_only_towards_column_1() -> None:
    data, analysis = _plan(
        {"A": 3, "Z": 3}, {"X": ("Z-3", 40), "Y": ("Z-1", 30)}, empty={"A-1", "A-2"}
    )
    state = run_command(data, analysis, PlanState(best_marks=A)).state
    assert [(r.part, r.to_location) for r in _latest(state).recommendations] == [
        ("X", "A-1"),
        ("Y", "A-2"),
    ]

    marked = _mark(state, AisleMark(aisle="Z"), data, analysis)

    # X goes from column 3 to column 1: still a rule 1 move. Y would go from column 1 to 2.
    x, y = _latest(marked).recommendations
    assert (x.status, x.outdated) == ("open", None)
    assert y.status == "outdated" and y.outdated is not None and y.outdated.cause == "marks"
    # Only the move to a lower column reads "closer to column 1" (FR-28).
    rows = build_recommendations_view(data, analysis, marked, 1).recommendations
    assert [(row.part, row.reason.purpose) for row in rows if row.reason is not None] == [
        ("X", "closer_to_column_1"),
        ("Y", "into_best"),
    ]


def test_fr24_fr29_closer_move_is_outdated_when_its_to_location_is_no_longer_best() -> None:
    data, analysis = _plan({"A": 8}, {"Q": ("A-8", 30)}, empty={"A-1"})
    marks: list[BestMark] = [
        LocationMark(location=code) for code in data.locations if code != "A-1"
    ]
    marks.append(LocationMark(location="A-1"))
    state = run_command(data, analysis, PlanState(best_marks=marks)).state
    [rec] = _latest(state).recommendations
    assert (rec.part, rec.to_location, rec.status) == ("Q", "A-1", "open")

    unmark = RemoveBestMark(command_id=uuid.uuid4(), base_version=1, mark=marks[-1])
    [rec] = _latest(command(state, unmark, data, analysis).state).recommendations

    assert rec.status == "outdated" and rec.outdated is not None and rec.outdated.cause == "marks"


# --- FR-31: other locations follow the same test ---


def test_fr24_fr31_other_locations_of_a_closer_move_are_lower_columns_only() -> None:
    data, analysis = _plan(
        {"A": 9}, {"Q": ("A-6", 30)}, empty={"A-1", "A-3", "A-6/2", "A-8"}, levels=2
    )
    state = run_command(data, analysis, PlanState(best_marks=A)).state
    [rec] = _latest(state).recommendations
    assert (rec.part, rec.from_location, rec.to_location) == ("Q", "A-6", "A-1")

    # Not its own column (A-6/2) and not a higher one (A-8).
    assert other_locations(data, analysis, state, rec.id) == ["A-3"]


def test_fr24_fr31_other_locations_from_outside_best_are_every_empty_best_location() -> None:
    data, analysis = _plan(
        {"A": 9, "Z": 2},
        {"X": ("Z-2", 40), "M": ("Z-1", 20)},
        empty={"A-1", "A-3", "A-8", "A-9"},
    )
    state = run_command(data, analysis, PlanState(best_marks=A)).state
    fast, medium = _latest(state).recommendations
    assert (fast.part, fast.to_location, medium.part, medium.to_location) == (
        "X",
        "A-1",
        "M",
        "A-3",
    )

    assert other_locations(data, analysis, state, fast.id) == ["A-3", "A-8", "A-9"]
    assert other_locations(data, analysis, state, medium.id) == ["A-1", "A-8", "A-9"]


# --- FR-28: the purpose of a rule 1 move ---


def test_fr24_fr28_class_reason_says_what_a_rule_1_move_is_for() -> None:
    data, analysis = _plan(
        {"A": 8, "Z": 4},
        {"X": ("Z-1", 40), "Y": ("Z-2", 30), "M": ("Z-3", 20), "Q": ("A-8", 30), "S": ("A-7", 2)},
        empty={"A-1", "A-2", "A-3", "A-4"},
    )
    state = run_command(data, analysis, PlanState(best_marks=A)).state

    view = build_recommendations_view(data, analysis, state, 1)

    rows = [
        (row.rule, row.part, row.to_location, row.reason.purpose)
        for row in view.recommendations
        if row.reason is not None and row.reason.kind == "class"
    ]
    assert rows == [
        ("rule_1", "X", "A-1", "into_best"),
        ("rule_1", "Y", "A-2", "into_best"),
        ("rule_1", "Q", "A-3", "closer_to_column_1"),
        ("rule_2", "S", "Z-4", None),  # rule 2 reasons carry no purpose
        ("rule_1", "M", "A-4", "fills_empty_best"),
    ]
    assert len(rows) == len(view.recommendations)


def test_fr24_fr28_no_space_under_rule_1_reads_as_into_best() -> None:
    data, analysis = _plan({"A": 2, "Z": 1}, {"X": ("Z-1", 40)})
    state = run_command(data, analysis, PlanState(best_marks=A)).state

    [row] = build_recommendations_view(data, analysis, state, 1).no_space

    assert row.reason is not None and row.reason.kind == "class"
    assert (row.rule, row.reason.purpose) == ("rule_1", "into_best")


def test_fr24_fr28_purpose_follows_the_applied_move() -> None:
    data, analysis = _plan({"A": 8}, {"Q": ("A-8", 30)}, empty={"A-1"})
    state = run_command(data, analysis, PlanState(best_marks=A)).state
    [rec] = _latest(state).recommendations

    state = command(state, apply_command(rec.id), data, analysis).state
    [row] = build_recommendations_view(data, analysis, state, 1).recommendations

    assert row.status == "applied"
    assert row.reason is not None and row.reason.kind == "class"
    assert row.reason.purpose == "closer_to_column_1"


def test_fr28_closer_reason_carries_the_columns_counted_from_1() -> None:
    # The kernel's columns 13 -> 2 are the planner's columns 14 -> 3.
    data, analysis = _plan({"A": 14}, {"Q": ("A-14", 30)}, empty={"A-3"})
    state = run_command(data, analysis, PlanState(best_marks=A)).state
    [rec] = _latest(state).recommendations
    columns = replay(data, state.steps).copy.columns
    assert (columns.of(rec.from_location), columns.of(rec.to_location)) == (13, 2)

    [row] = build_recommendations_view(data, analysis, state, 1).recommendations

    assert row.reason is not None and row.reason.kind == "class"
    assert row.reason.model_dump(include={"purpose", "from_column", "to_column"}) == {
        "purpose": "closer_to_column_1",
        "from_column": 14,
        "to_column": 3,
    }


def test_fr28_into_best_fill_and_rule_2_reasons_carry_no_columns() -> None:
    data, analysis = _plan(
        {"A": 8, "Z": 4},
        {"X": ("Z-1", 40), "M": ("Z-3", 20), "Q": ("A-8", 30), "S": ("A-7", 2)},
        empty={"A-1", "A-2", "A-3"},
    )
    state = run_command(data, analysis, PlanState(best_marks=A)).state

    view = build_recommendations_view(data, analysis, state, 1)

    reasons = {row.part: row.reason for row in view.recommendations}
    columns = {
        part: (reason.purpose, reason.from_column, reason.to_column)
        for part, reason in reasons.items()
        if reason is not None and reason.kind == "class"
    }
    assert columns == {
        "X": ("into_best", None, None),
        "Q": ("closer_to_column_1", 8, 2),
        "S": (None, None, None),  # rule 2, out of the best location A-7
        "M": ("fills_empty_best", None, None),
    }


def test_fr28_no_space_reason_carries_no_columns() -> None:
    data, analysis = _plan({"A": 2, "Z": 1}, {"X": ("Z-1", 40)})
    state = run_command(data, analysis, PlanState(best_marks=A)).state

    [row] = build_recommendations_view(data, analysis, state, 1).no_space

    assert row.reason is not None and row.reason.kind == "class"
    assert (row.reason.from_column, row.reason.to_column) == (None, None)


def test_fr28_fr31_closer_reason_shows_the_column_the_applied_move_went_to() -> None:
    data, analysis = _plan({"A": 9}, {"Q": ("A-9", 30)}, empty={"A-1", "A-4"})
    state = run_command(data, analysis, PlanState(best_marks=A)).state
    [rec] = _latest(state).recommendations
    assert (rec.from_location, rec.to_location) == ("A-9", "A-1")
    other = ApplyOtherLocation(
        command_id=uuid.uuid4(), base_version=1, recommendation_id=rec.id, to_location="A-4"
    )

    state = command(state, other, data, analysis).state
    [row] = build_recommendations_view(data, analysis, state, 1).recommendations

    assert row.status == "applied" and row.applied is not None
    assert row.applied.to_location == "A-4"
    assert row.reason is not None and row.reason.kind == "class"
    assert (row.reason.purpose, row.reason.from_column, row.reason.to_column) == (
        "closer_to_column_1",
        9,
        4,
    )


# --- Cost: the columns are computed once per fold, and only when asked for ---


def test_fr24_nfr8_columns_are_computed_once_per_fold_and_only_when_asked(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls = 0
    real = columns_module.location_columns

    def counted(locations: dict[str, LocationData]) -> dict[str, int]:
        nonlocal calls
        calls += 1
        return real(locations)

    monkeypatch.setattr(columns_module, "location_columns", counted)
    stock = {f"Q{n}": (f"A-{n + 10}", 30 + n) for n in range(1, 9)}
    data, analysis = _plan({"A": 18}, stock, empty={f"A-{n}" for n in range(1, 9)})

    # Replaying and reading a copy asks for no column.
    fold = StepFold(data)
    first, second = fold.replay().copy, fold.replay().copy
    assert calls == 0
    # The copies of one fold share the columns: asked twice, computed once.
    assert first.columns is second.columns
    assert (first.columns.of("A-3"), second.columns.of("A-18")) == (2, 17)
    assert calls == 1

    # A run without an empty best location never asks.
    calls = 0
    run_command(data, analysis, PlanState())
    assert calls == 0

    # Apply all replays after each of its eight steps and revalidates every closer move
    # each time: one fold, so the columns are computed once for the whole command.
    state = run_command(data, analysis, PlanState(best_marks=A)).state
    assert len(_latest(state).recommendations) == 8
    calls = 0
    applied = apply(state, ApplyAll(command_id=uuid.uuid4(), base_version=1), CTX, data, analysis)
    assert len(applied.state.steps) == 8
    assert calls == 1


def test_fr28_fr34_closer_reason_without_columns_after_a_manual_move_away() -> None:
    # Q's closer move (column 9 -> 1) is applied, then Q is moved on by hand to column 10 in
    # the same round, so the effective move ends farther out than it started: no columns.
    data, analysis = _plan({"A": 10}, {"Q": ("A-9", 30)}, empty={"A-1", "A-10"})
    state = run_command(data, analysis, PlanState(best_marks=A)).state
    state = _apply_all(state, data, analysis)
    manual = ManualMove(
        command_id=uuid.uuid4(), base_version=1, part="Q", from_location="A-1", to_location="A-10"
    )
    state = command(state, manual, data, analysis).state

    [row] = build_recommendations_view(data, analysis, state, 1).recommendations

    assert row.status == "applied" and row.applied is not None
    assert row.applied.to_location == "A-10"
    assert row.reason is not None and row.reason.kind == "class"
    assert (row.reason.purpose, row.reason.from_column, row.reason.to_column) == (
        "closer_to_column_1",
        None,
        None,
    )
    # Moved on to a column that is still lower (9 -> 1 -> 8): the columns stay, 9 -> 8.
    data, analysis = _plan({"A": 9}, {"Q": ("A-9", 30)}, empty={"A-1", "A-8"})
    state = _apply_all(run_command(data, analysis, PlanState(best_marks=A)).state, data, analysis)
    nearer = manual.model_copy(update={"command_id": uuid.uuid4(), "to_location": "A-8"})
    state = command(state, nearer, data, analysis).state
    [row] = build_recommendations_view(data, analysis, state, 1).recommendations
    assert row.reason is not None and row.reason.kind == "class"
    assert (row.reason.from_column, row.reason.to_column) == (9, 8)
