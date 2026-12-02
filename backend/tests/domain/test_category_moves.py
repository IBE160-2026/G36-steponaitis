"""FR-52 category moves: the suggested moves and the two commands that make and take them back
(domain only)."""

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

import pytest
from pydantic import TypeAdapter, ValidationError

from swp.domain.analysis import Analysis, PartAnalysis
from swp.domain.apply import apply
from swp.domain.categories import (
    CategoryMovesView,
    KeywordRule,
    build_category_moves_view,
    check,
)
from swp.domain.commands import (
    MAX_CATEGORY_MOVES,
    Applied,
    CategoryMovesCancelled,
    CategoryMovesDone,
    CategoryTables,
    Command,
    CommandContext,
)
from swp.domain.errors import DomainError
from swp.domain.import_data import ImportData, InventoryLine, LocationData
from swp.domain.planning import planning_copy, replay, stock_at
from swp.domain.state import AisleMark, LevelMark, LocationMark, PlanState, Run, Step

NOW = datetime(2026, 11, 30, 12, 0, tzinfo=UTC)
COMMANDS: TypeAdapter[Command] = TypeAdapter(Command)

RULES = [("oil", "Oils"), ("filter", "Filters"), ("wiper", "Wipers")]
# Aisle C has Oils under another spelling; D has no categories; Z is not in the import.
AISLES = {"A": ["Filters"], "B": ["Oils"], "C": ["Belts", " oils"], "Z": ["Wipers"]}
CTX = CommandContext(
    now=NOW, user="planner", categories=CategoryTables(rules=RULES, aisle_categories=AISLES)
)


def _location(walk_path: int, aisle: str, level: str) -> LocationData:
    return LocationData(
        walk_path=Decimal(walk_path), aisle=aisle, level=level, section=None, position=None
    )


LOCATIONS = {
    "A-01": _location(1, "A", "1"),
    "A-02": _location(2, "A", "2"),
    "A-03": _location(3, "A", "3"),
    "B-01": _location(4, "B", "1"),
    "B-02": _location(5, "B", "2"),
    "B-03": _location(6, "B", "3"),
    "C-01": _location(7, "C", "1"),
    "C-02": _location(8, "C", "2"),
    "D-01": _location(9, "D", "1"),
}
PARTS = {
    "P1": "Gear oil",
    "P2": "Engine oil",
    "P3": "Air filter",
    "P4": "Brake oil",
    "P5": "Bolt M8",
    "P6": "Wiper blade",
}
STOCK = [
    ("P1", "A-01", 3),  # Oils in the Filters aisle
    ("P2", "A-02", 2),  # Oils in the Filters aisle
    ("P4", "A-03", 1),  # Oils in the Filters aisle
    ("P3", "B-01", 4),  # Filters in the Oils aisle
    ("P5", "B-02", 9),  # no category: only takes up B-02
    ("P6", "C-01", 1),  # Wipers: no aisle of the import has it
]


def _data() -> ImportData:
    return ImportData(
        locations=LOCATIONS,
        inventory=[
            InventoryLine(part=part, location=code, quantity=Decimal(quantity))
            for part, code, quantity in STOCK
        ],
        parts=PARTS,
        transactions=[],
        virtual_locations=["FLSKRS"],
    )


@pytest.fixture
def facts(analysis: Analysis) -> Analysis:
    parts = {part: PartAnalysis(picks=1, movement_class="slow") for part in PARTS}
    return analysis.model_copy(update={"parts": parts, "pick_groups": []})


FULL = PlanState(
    best_marks=[LevelMark(level="3"), LocationMark(location="C-02")], keep_marks=["P2"]
)
"""B-03 and C-02 are best and P2 is kept: no location a part may fill is empty."""


def _view(facts: Analysis, state: PlanState, version: int = 1) -> CategoryMovesView:
    rules = [KeywordRule(keyword=keyword, category=category) for keyword, category in RULES]
    return build_category_moves_view(_data(), facts, state, version, rules, AISLES)


def _moves(view: CategoryMovesView) -> list[tuple[str, str, str]]:
    return [(row.part, row.from_location.code, row.to_location.code) for row in view.moves]


def _stays(view: CategoryMovesView) -> list[tuple[str, str]]:
    return [(row.part, row.cause) for row in view.stays]


def _with_what_it_waits_for(view: CategoryMovesView, part: str) -> list[tuple[str, str, str]]:
    """The move of `part` and, before it, the moves it waits for, in list order."""
    rows = {row.part: row for row in view.moves}
    needed: set[str] = set()
    todo = [part]
    while todo:
        current = todo.pop()
        if current not in needed:
            needed.add(current)
            todo.extend(rows[current].waits_for)
    return [move for move in _moves(view) if move[0] in needed]


def _command(type_: str, moves: list[tuple[str, str, str]], **extra: Any) -> Command:
    body = {
        "type": type_,
        "command_id": str(extra.pop("command_id", uuid.uuid4())),
        "base_version": 1,
        "moves": [{"part": part, "from": frm, "to": to} for part, frm, to in moves],
        **extra,
    }
    return COMMANDS.validate_python(body)


def _do(facts: Analysis, state: PlanState, command: Command) -> Applied:
    return apply(state, command, CTX, _data(), facts)


def _rejected(facts: Analysis, state: PlanState, command: Command) -> str:
    before = state.model_copy(deep=True)
    with pytest.raises(DomainError) as caught:
        _do(facts, state, command)
    assert caught.value.code == "command_rejected"
    assert state == before
    return caught.value.message


def test_fr52_one_list_moves_every_part_that_can_move(facts: Analysis) -> None:
    view = _view(facts, PlanState.new(), version=7)

    assert view.version == 7
    # Check order (A-01, A-02, A-03, B-01, C-01). Oils: aisle B first (B-03), then C (C-02).
    # Then the filter takes the location the first oil left, and the last oil the filter's.
    assert _moves(view) == [
        ("P1", "A-01", "B-03"),
        ("P2", "A-02", "C-02"),
        ("P3", "B-01", "A-01"),
        ("P4", "A-03", "B-01"),
    ]
    assert [row.waits_for for row in view.moves] == [[], [], ["P1"], ["P3"]]
    first, second = view.moves[:2]
    assert first.description == "Gear oil"
    assert first.category == "Oils"
    assert first.from_location.aisle == "A"
    assert first.to_location.aisle == "B"
    assert first.to_location.is_best is False
    assert first.to_aisle_categories == ["Oils"]
    assert second.to_aisle_categories == ["Belts", " oils"]
    # No aisle has Wipers.
    assert _stays(view) == [("P6", "no_aisle")]
    assert view.stays[0].aisles == []
    assert view.stays[0].current_location.code == "C-01"


def test_fr52_the_first_moves_are_the_ones_into_locations_that_are_empty_now(
    facts: Analysis,
) -> None:
    view = _view(facts, PlanState.new())

    empty_now = [not row.waits_for for row in view.moves]
    assert empty_now == sorted(empty_now, reverse=True)
    listed = [row.part for row in view.moves]
    for row in view.moves:
        if set(row.waits_for) & set(listed[: listed.index(row.part)]) != set(row.waits_for):
            # Only parts that change places wait for a later row.
            assert row.part in {w for other in view.moves for w in other.waits_for}


def test_fr52_a_second_list_after_all_moves_are_made_has_no_moves(facts: Analysis) -> None:
    for state in (
        PlanState.new(),
        PlanState(best_marks=[LevelMark(level="3")], keep_marks=["P2"]),
        FULL,
        PlanState(best_marks=[LocationMark(location="B-03")]),
        PlanState(keep_marks=["P1"]),
    ):
        first = _view(facts, state)
        assert first.moves

        after = _do(facts, state, _command("move_to_categories", _moves(first))).state

        second = _view(facts, after)
        assert _moves(second) == []
        assert _stays(second) == _stays(first)


def test_fr52_parts_in_full_aisles_change_places(facts: Analysis) -> None:
    # P2 is kept and no location an oil may fill is empty: the filter has none in A either.
    state = FULL

    view = _view(facts, state)

    assert _moves(view) == [("P1", "A-01", "B-01"), ("P3", "B-01", "A-01")]
    assert [row.waits_for for row in view.moves] == [["P3"], ["P1"]]
    applied = _do(facts, state, _command("move_to_categories", _moves(view)))
    copy = planning_copy(_data(), applied.state)
    assert stock_at(copy, "P1", "B-01") == 3
    assert stock_at(copy, "P3", "A-01") == 4
    assert stock_at(copy, "P3", "B-01") == 0
    assert stock_at(copy, "P1", "A-01") == 0


def test_fr52_a_location_that_holds_several_parts_is_left_alone(facts: Analysis) -> None:
    # A-01 holds two oils, P1 and P7; A-02 holds the oil P2 and some of the bolt P5, whose
    # current location is B-02.
    data = _data()
    shared = data.model_copy(
        update={
            "inventory": [
                *data.inventory,
                InventoryLine(part="P7", location="A-01", quantity=Decimal(1)),
                InventoryLine(part="P5", location="A-02", quantity=Decimal(1)),
            ],
            "parts": {**PARTS, "P7": "Motor oil"},
        }
    )
    parts = {part: PartAnalysis(picks=1, movement_class="slow") for part in shared.parts}
    analysis = facts.model_copy(update={"parts": parts})
    rules = [KeywordRule(keyword=keyword, category=category) for keyword, category in RULES]
    state = PlanState.new()

    view = build_category_moves_view(shared, analysis, state, 1, rules, AISLES)

    # Only P4 and the filter are alone in their locations: P4 takes the first empty Oils
    # location and the filter the location P4 leaves. B-03 and C-02 are empty, yet the oils
    # in the shared locations stay, and nothing moves into A-01 or A-02.
    assert _moves(view) == [("P4", "A-03", "B-03"), ("P3", "B-01", "A-03")]
    assert _stays(view) == [
        ("P1", "shared_location"),
        ("P7", "shared_location"),
        ("P2", "shared_location"),
        ("P6", "no_aisle"),
    ]
    made = apply(state, _command("move_to_categories", _moves(view)), CTX, shared, analysis)
    again = build_category_moves_view(shared, analysis, made.state, 1, rules, AISLES)
    assert _moves(again) == []
    assert _stays(again) == _stays(view)
    for moves, message in (
        ([("P1", "A-01", "C-02")], "P1 shares A-01 with another part and stays there."),
        ([("P2", "A-02", "C-02")], "P2 shares A-02 with another part and stays there."),
        (
            [("P4", "A-03", "B-03"), ("P3", "B-01", "A-01")],
            "A-01 is no longer empty. Make the list again.",
        ),
    ):
        with pytest.raises(DomainError) as caught:
            apply(state, _command("move_to_categories", moves), CTX, shared, analysis)
        assert caught.value.code == "command_rejected"
        assert caught.value.message == message


def test_fr52_fr46_every_part_of_the_check_moves_or_stays(facts: Analysis) -> None:
    state = PlanState(best_marks=[LevelMark(level="1")], keep_marks=["P2"])
    rules = [KeywordRule(keyword=keyword, category=category) for keyword, category in RULES]
    checked = check(_data(), facts, state, 1, rules, AISLES)

    view = _view(facts, state)

    listed = [*(row.part for row in view.moves), *(row.part for row in view.stays)]
    assert sorted(listed) == sorted(row.part for row in checked.rows)
    assert len(listed) == len(set(listed))


def test_fr52_fr21_a_best_location_is_never_a_target(facts: Analysis) -> None:
    state = PlanState(best_marks=[LocationMark(location="B-03")])

    view = _view(facts, state)

    assert _moves(view) == [
        ("P1", "A-01", "C-02"),
        ("P3", "B-01", "A-01"),
        ("P2", "A-02", "B-01"),
    ]
    # Oils have one location less: the last oil finds none in B or C.
    assert _stays(view) == [("P4", "no_space"), ("P6", "no_aisle")]
    assert view.stays[0].aisles == ["B", "C"]
    assert all(not row.to_location.is_best for row in view.moves)


def test_fr52_fr21_a_part_in_a_best_location_stays(facts: Analysis) -> None:
    state = PlanState(best_marks=[AisleMark(aisle="A")])

    view = _view(facts, state)

    assert _moves(view) == []
    assert _stays(view) == [
        ("P1", "best_location"),
        ("P2", "best_location"),
        ("P4", "best_location"),
        ("P3", "no_space"),
        ("P6", "no_aisle"),
    ]
    assert view.stays[0].current_location.is_best is True


def test_fr52_fr32_a_kept_part_stays_and_leaves_its_target_to_the_next_part(
    facts: Analysis,
) -> None:
    view = _view(facts, PlanState(keep_marks=["P1"]))

    assert _moves(view) == [
        ("P2", "A-02", "B-03"),
        ("P4", "A-03", "C-02"),
        ("P3", "B-01", "A-02"),
    ]
    assert _stays(view)[0] == ("P1", "kept")


def test_fr52_the_moves_follow_the_planning_copy(facts: Analysis) -> None:
    freed = Step(
        move_number=1, part="P5", from_location="B-02", to_location="D-01", rule="manual", round=0
    )

    view = _view(facts, PlanState(steps=[freed], next_move_number=2))

    assert _moves(view) == [
        ("P1", "A-01", "B-02"),
        ("P2", "A-02", "B-03"),
        ("P4", "A-03", "C-02"),
        ("P3", "B-01", "A-01"),
    ]


def test_fr52_the_view_is_deterministic(facts: Analysis) -> None:
    state = PlanState(best_marks=[LocationMark(location="B-03")])

    assert _view(facts, state).model_dump_json() == _view(facts, state).model_dump_json()


def test_fr52_move_to_categories_appends_one_manual_step_per_move(facts: Analysis) -> None:
    state = PlanState.new()
    suggested = _moves(_view(facts, state))

    applied = _do(facts, state, _command("move_to_categories", suggested))

    assert [
        (s.move_number, s.part, s.from_location, s.to_location, s.rule, s.round)
        for s in applied.state.steps
    ] == [
        (1, "P1", "A-01", "B-03", "manual", 0),
        (2, "P2", "A-02", "C-02", "manual", 0),
        (3, "P3", "B-01", "A-01", "manual", 0),
        (4, "P4", "A-03", "B-01", "manual", 0),
    ]
    assert applied.state.next_move_number == 5
    assert applied.events == [CategoryMovesDone(count=4, last_move_number=4, round=0)]
    copy = planning_copy(_data(), applied.state)
    assert stock_at(copy, "P1", "B-03") == 3
    assert stock_at(copy, "P1", "A-01") == 0
    assert stock_at(copy, "P3", "A-01") == 4
    assert stock_at(copy, "P4", "B-01") == 1
    # Every part that could move has moved: the check has only the wiper left.
    after = _view(facts, applied.state)
    assert _moves(after) == []
    assert _stays(after) == [("P6", "no_aisle")]


def test_fr52_move_to_categories_can_make_one_of_the_suggested_moves(facts: Analysis) -> None:
    state = PlanState.new()

    applied = _do(facts, state, _command("move_to_categories", [("P2", "A-02", "C-02")]))

    assert [(s.part, s.to_location) for s in applied.state.steps] == [("P2", "C-02")]
    assert applied.events == [CategoryMovesDone(count=1, last_move_number=1, round=0)]


def test_fr52_move_to_categories_accepts_another_free_location_of_a_category_aisle(
    facts: Analysis,
) -> None:
    # The list suggests B-03 for P1; C-02 is also free, not best and in an Oils aisle.
    applied = _do(facts, PlanState.new(), _command("move_to_categories", [("P1", "A-01", "C-02")]))

    assert [(s.part, s.to_location) for s in applied.state.steps] == [("P1", "C-02")]


@pytest.mark.parametrize(
    ("moves", "message"),
    [
        # Not the part's current location.
        ([("P1", "A-02", "B-03")], "P1 is no longer at A-02. Make the list again."),
        # A part outside the check (no category).
        (
            [("P5", "B-02", "B-03")],
            "P5 is no longer outside its aisle's categories. Make the list again.",
        ),
        # An aisle without the part's category, and a part whose category no aisle has.
        ([("P4", "A-03", "D-01")], "Aisle D is not meant for Oils. Make the list again."),
        ([("P6", "C-01", "B-03")], "Aisle B is not meant for Wipers. Make the list again."),
        ([("P1", "A-01", "B-02")], "B-02 is no longer empty. Make the list again."),
        ([("P1", "A-01", "X-99")], "X-99 is not in the Locations file."),
        ([("P1", "A-01", "FLSKRS")], "FLSKRS is a virtual location, not a shelf."),
        ([("P1", "A-01", "B-03"), ("P1", "A-01", "C-02")], "P1 is chosen twice."),
        ([("P1", "A-01", "B-03"), ("P2", "A-02", "B-03")], "B-03 is chosen twice."),
        # A location that holds a part the command does not move away is not a target.
        ([("P3", "B-01", "A-01")], "A-01 is no longer empty. Make the list again."),
        (
            [("P2", "A-02", "B-03"), ("P3", "B-01", "A-01")],
            "A-01 is no longer empty. Make the list again.",
        ),
    ],
)
def test_fr52_move_to_categories_rejects_a_move_that_breaks_a_rule(
    facts: Analysis, moves: list[tuple[str, str, str]], message: str
) -> None:
    command = _command("move_to_categories", moves)

    assert _rejected(facts, PlanState.new(), command) == message


def test_fr52_move_to_categories_fills_a_location_the_same_command_empties(
    facts: Analysis,
) -> None:
    # In either order: the rule is that A-01 holds only the filter once both moves are made.
    for moves in (
        [("P1", "A-01", "B-03"), ("P3", "B-01", "A-01")],
        [("P3", "B-01", "A-01"), ("P1", "A-01", "B-03")],
    ):
        applied = _do(facts, PlanState.new(), _command("move_to_categories", moves))

        copy = planning_copy(_data(), applied.state)
        assert stock_at(copy, "P3", "A-01") == 4
        assert stock_at(copy, "P1", "A-01") == 0
        assert [(s.part, s.from_location, s.to_location) for s in applied.state.steps] == moves


def test_fr52_fr34_cancel_category_moves_takes_back_parts_that_changed_places(
    facts: Analysis,
) -> None:
    state = FULL
    swap = [("P1", "A-01", "B-01"), ("P3", "B-01", "A-01")]
    made = _do(facts, state, _command("move_to_categories", swap)).state

    cancelled = _do(facts, made, _command("cancel_category_moves", swap))

    replayed = replay(_data(), cancelled.state.steps)
    assert replayed.moves == ()
    assert stock_at(replayed.copy, "P1", "A-01") == 3
    assert stock_at(replayed.copy, "P3", "B-01") == 4
    assert _moves(_view(facts, cancelled.state)) == swap


def test_fr52_move_to_categories_is_all_or_nothing(facts: Analysis) -> None:
    command = _command("move_to_categories", [("P1", "A-01", "B-03"), ("P2", "A-02", "B-02")])

    message = _rejected(facts, PlanState.new(), command)

    assert message == "B-02 is no longer empty. Make the list again."


def test_fr52_fr21_move_to_categories_never_fills_a_best_location(facts: Analysis) -> None:
    state = PlanState(best_marks=[LocationMark(location="B-03")])

    message = _rejected(facts, state, _command("move_to_categories", [("P1", "A-01", "B-03")]))

    assert message == "B-03 is a best location."


def test_fr52_fr21_move_to_categories_never_empties_a_best_location(facts: Analysis) -> None:
    state = PlanState(best_marks=[LocationMark(location="A-01")])

    message = _rejected(facts, state, _command("move_to_categories", [("P1", "A-01", "B-03")]))

    assert message == "P1 is in a best location and stays there."


def test_fr52_fr32_move_to_categories_rejects_a_kept_part(facts: Analysis) -> None:
    state = PlanState(keep_marks=["P1"])

    message = _rejected(facts, state, _command("move_to_categories", [("P1", "A-01", "B-03")]))

    assert message == "P1 is kept in place."


def test_fr52_every_suggested_move_passes_the_command_with_what_it_waits_for_and_together(
    facts: Analysis,
) -> None:
    for state in (
        PlanState.new(),
        PlanState(best_marks=[LevelMark(level="3")], keep_marks=["P2"]),
        FULL,
        PlanState(best_marks=[LocationMark(location="B-03")]),
    ):
        view = _view(facts, state)
        suggested = _moves(view)
        assert suggested
        together = _do(facts, state, _command("move_to_categories", suggested))
        assert len(together.state.steps) == len(suggested)
        for row in view.moves:
            needed = _with_what_it_waits_for(view, row.part)
            made = _do(facts, state, _command("move_to_categories", needed))
            assert len(made.state.steps) == len(needed)
            if row.waits_for:
                alone = [move for move in suggested if move[0] == row.part]
                message = _rejected(facts, state, _command("move_to_categories", alone))
                assert message == f"{alone[0][2]} is no longer empty. Make the list again."


def test_fr52_move_to_categories_needs_the_category_tables(facts: Analysis) -> None:
    command = _command("move_to_categories", [("P1", "A-01", "B-03")])
    without = CommandContext(now=NOW, user="planner")

    with pytest.raises(AssertionError):
        apply(PlanState.new(), command, without, _data(), facts)


def test_fr52_fr34_cancel_category_moves_takes_the_moves_back(facts: Analysis) -> None:
    made = _do(
        facts,
        PlanState.new(),
        _command("move_to_categories", [("P1", "A-01", "B-03"), ("P2", "A-02", "C-02")]),
    ).state

    cancelled = _do(
        facts,
        made,
        _command("cancel_category_moves", [("P1", "A-01", "B-03"), ("P2", "A-02", "C-02")]),
    )

    # The last listed move goes back first; each step back removes its move (FR-34).
    assert [(s.move_number, s.part, s.from_location, s.to_location) for s in cancelled.state.steps][
        2:
    ] == [(3, "P2", "C-02", "A-02"), (4, "P1", "B-03", "A-01")]
    assert cancelled.events == [CategoryMovesCancelled(count=2, last_move_number=4, round=0)]
    replayed = replay(_data(), cancelled.state.steps)
    assert replayed.moves == ()
    assert stock_at(replayed.copy, "P1", "A-01") == 3
    assert stock_at(replayed.copy, "P2", "A-02") == 2
    assert _moves(_view(facts, cancelled.state)) == _moves(_view(facts, PlanState.new()))


def test_fr52_cancel_category_moves_can_take_back_one_move(facts: Analysis) -> None:
    made = _do(
        facts,
        PlanState.new(),
        _command("move_to_categories", [("P1", "A-01", "B-03"), ("P2", "A-02", "C-02")]),
    ).state

    cancelled = _do(facts, made, _command("cancel_category_moves", [("P1", "A-01", "B-03")]))

    replayed = replay(_data(), cancelled.state.steps)
    assert [(m.part, m.from_location, m.to_location) for m in replayed.moves] == [
        ("P2", "A-02", "C-02")
    ]
    assert cancelled.events == [CategoryMovesCancelled(count=1, last_move_number=3, round=0)]


def test_fr52_cancel_category_moves_after_a_later_run_is_a_new_move_back(facts: Analysis) -> None:
    made = _do(
        facts, PlanState.new(), _command("move_to_categories", [("P1", "A-01", "B-03")])
    ).state
    later = made.model_copy(
        update={"runs": [Run(id="run-1", round=1, created_at=NOW, created_by="planner")]}
    )

    cancelled = _do(facts, later, _command("cancel_category_moves", [("P1", "A-01", "B-03")]))

    replayed = replay(_data(), cancelled.state.steps)
    assert [(m.part, m.from_location, m.to_location, m.round) for m in replayed.moves] == [
        ("P1", "A-01", "B-03", 0),
        ("P1", "B-03", "A-01", 1),
    ]
    assert cancelled.events == [CategoryMovesCancelled(count=1, last_move_number=2, round=1)]


def test_fr52_cancel_category_moves_rejects_a_move_that_is_not_in_the_plan(
    facts: Analysis,
) -> None:
    made = _do(
        facts, PlanState.new(), _command("move_to_categories", [("P1", "A-01", "B-03")])
    ).state
    p1 = ("P1", "A-01", "B-03")
    p2 = ("P2", "A-02", "C-02")
    gone = "The move of P2 from A-02 to C-02 is no longer in the plan."

    # Never made, alone or after a move that was made; listed twice; made in no plan at all.
    assert _rejected(facts, made, _command("cancel_category_moves", [p2])) == gone
    assert _rejected(facts, made, _command("cancel_category_moves", [p1, p2])) == gone
    twice = _rejected(facts, made, _command("cancel_category_moves", [p1, p1]))
    assert twice == "P1 is chosen twice."
    never = _rejected(facts, PlanState.new(), _command("cancel_category_moves", [p1]))
    assert never == "The move of P1 from A-01 to B-03 is no longer in the plan."


def test_fr52_cancel_category_moves_rejects_a_move_already_taken_back(facts: Analysis) -> None:
    made = _do(
        facts, PlanState.new(), _command("move_to_categories", [("P1", "A-01", "B-03")])
    ).state
    back = _do(facts, made, _command("cancel_category_moves", [("P1", "A-01", "B-03")])).state

    message = _rejected(facts, back, _command("cancel_category_moves", [("P1", "A-01", "B-03")]))

    assert message == "The move of P1 from A-01 to B-03 is no longer in the plan."


@pytest.mark.parametrize("type_", ["move_to_categories", "cancel_category_moves"])
def test_fr52_a_category_command_needs_one_to_max_moves(type_: str) -> None:
    with pytest.raises(ValidationError):
        _command(type_, [])
    with pytest.raises(ValidationError):
        _command(type_, [("P1", "A-01", "B-03")] * (MAX_CATEGORY_MOVES + 1))
    with pytest.raises(ValidationError):
        _command(type_, [("", "A-01", "B-03")])
    parsed = _command(type_, [("P1", "A-01", "B-03")])
    assert parsed.type == type_
