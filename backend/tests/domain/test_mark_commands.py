"""FR-10/FR-21/AD-6: mark commands through the single `domain.apply`."""

import uuid
from datetime import UTC, datetime
from typing import get_args

import pytest
from pydantic import TypeAdapter, ValidationError

from swp.domain.apply import apply
from swp.domain.commands import (
    MAX_MARKS,
    ClearBestMarks,
    Command,
    CommandContext,
    Event,
    MarkRemoved,
    MarkSet,
    RemoveBestMark,
    RemoveBestMarks,
    SetBestMark,
    SetBestMarks,
)
from swp.domain.errors import DomainError
from swp.domain.state import AisleMark, BestMark, LevelMark, LocationMark, PlanState
from swp.domain.values import CODE_MAX_LENGTH
from tests.domain.answer_key import empty_analysis
from tests.domain.test_best_marks import _best, _small, _small_data

CTX = CommandContext(now=datetime(2026, 11, 22, 12, 0, tzinfo=UTC), user="planner")
DATA = _small_data()  # aisles A and B, levels 1 and 2
ANALYSIS = empty_analysis()


def _set(mark: BestMark) -> SetBestMark:
    return SetBestMark(command_id=uuid.uuid4(), base_version=1, mark=mark)


def _remove(mark: BestMark) -> RemoveBestMark:
    return RemoveBestMark(command_id=uuid.uuid4(), base_version=1, mark=mark)


def _state(*marks: BestMark) -> PlanState:
    return PlanState(best_marks=list(marks))


def test_fr21_set_mark_appends_and_emits_mark_set() -> None:
    state = _state()
    mark = AisleMark(aisle="A")

    applied = apply(state, _set(mark), CTX, DATA, ANALYSIS)

    assert applied.state.best_marks == [mark]
    assert applied.events == [MarkSet(mark=mark)]
    assert state.best_marks == []


def test_fr21_remove_mark_removes_and_emits_mark_removed() -> None:
    mark = AisleMark(aisle="A")
    other = LocationMark(location="B-1-1")
    state = _state(mark, other)

    applied = apply(state, _remove(mark), CTX, DATA, ANALYSIS)

    assert applied.state.best_marks == [other]
    assert applied.events == [MarkRemoved(mark=mark)]
    assert state.best_marks == [mark, other]


def test_fr21_set_existing_mark_is_noop() -> None:
    state = _state(AisleMark(aisle="A"))

    applied = apply(state, _set(AisleMark(aisle="A")), CTX, DATA, ANALYSIS)

    assert applied.events == []
    assert applied.state == state


@pytest.mark.parametrize(
    ("mark", "message"),
    [
        (AisleMark(aisle="ZZ"), "Aisle ZZ has no locations."),
        (LevelMark(level="9", aisle="A"), "Aisle A has no level 9."),
        (LevelMark(level="1", aisle="ZZ"), "Aisle ZZ has no level 1."),
        (LevelMark(level="9"), "No aisle has level 9."),
        (LocationMark(location="X-9-9"), "Location X-9-9 does not exist."),
    ],
)
def test_fr21_issue102_set_mark_covering_no_location_is_rejected(
    mark: BestMark, message: str
) -> None:
    state = _state(AisleMark(aisle="A"))

    with pytest.raises(DomainError) as raised:
        apply(state, _set(mark), CTX, DATA, ANALYSIS)

    assert (raised.value.code, raised.value.message) == ("validation_failed", message)
    assert state.best_marks == [AisleMark(aisle="A")]


@pytest.mark.parametrize(
    "mark",
    [
        AisleMark(aisle="B"),
        LevelMark(level="2", aisle="B"),
        LevelMark(level="2"),
        LocationMark(location="B-2-2"),
    ],
)
def test_fr21_issue102_set_mark_covering_a_location_is_accepted(mark: BestMark) -> None:
    applied = apply(_state(), _set(mark), CTX, DATA, ANALYSIS)

    assert applied.events == [MarkSet(mark=mark)]


def test_fr21_remove_missing_mark_is_noop() -> None:
    state = _state()

    applied = apply(state, _remove(LocationMark(location="X")), CTX, DATA, ANALYSIS)

    assert applied.events == []
    assert applied.state == state


def _set_many(*marks: BestMark) -> SetBestMarks:
    return SetBestMarks(command_id=uuid.uuid4(), base_version=1, marks=list(marks))


def _remove_many(*marks: BestMark) -> RemoveBestMarks:
    return RemoveBestMarks(command_id=uuid.uuid4(), base_version=1, marks=list(marks))


def test_fr21_set_marks_adds_the_new_ones_in_order_as_one_change() -> None:
    have = LocationMark(location="A-1-2")
    state = _state(have)
    first, second = LocationMark(location="B-2-2"), LocationMark(location="A-1-1")

    applied = apply(state, _set_many(first, have, second, first), CTX, DATA, ANALYSIS)

    assert applied.state.best_marks == [have, first, second]
    assert applied.events == [MarkSet(mark=first), MarkSet(mark=second)]
    assert state.best_marks == [have]


def test_fr21_set_marks_all_existing_is_noop() -> None:
    state = _state(LocationMark(location="A-1-1"), AisleMark(aisle="B"))

    applied = apply(
        state, _set_many(AisleMark(aisle="B"), LocationMark(location="A-1-1")), CTX, DATA, ANALYSIS
    )

    assert applied.events == []
    assert applied.state == state


def test_fr21_set_marks_one_covering_nothing_rejects_them_all() -> None:
    state = _state()

    with pytest.raises(DomainError) as raised:
        apply(
            state,
            _set_many(LocationMark(location="A-1-1"), LocationMark(location="X-9-9")),
            CTX,
            DATA,
            ANALYSIS,
        )

    assert (raised.value.code, raised.value.message) == (
        "validation_failed",
        "Location X-9-9 does not exist.",
    )
    assert state.best_marks == []


def test_fr21_remove_marks_removes_the_existing_ones_as_one_change() -> None:
    kept = AisleMark(aisle="A")
    first, second = LocationMark(location="B-1-1"), LocationMark(location="B-2-2")
    state = _state(first, kept, second)

    applied = apply(
        state, _remove_many(second, LocationMark(location="X"), first), CTX, DATA, ANALYSIS
    )

    assert applied.state.best_marks == [kept]
    assert applied.events == [MarkRemoved(mark=first), MarkRemoved(mark=second)]
    assert state.best_marks == [first, kept, second]


def test_fr21_remove_marks_none_existing_is_noop() -> None:
    state = _state(AisleMark(aisle="A"))

    applied = apply(state, _remove_many(LocationMark(location="A-1-1")), CTX, DATA, ANALYSIS)

    assert applied.events == []
    assert applied.state == state


@pytest.mark.parametrize("model", [SetBestMarks, RemoveBestMarks])
def test_fr21_marks_commands_need_one_to_max_marks(
    model: type[SetBestMarks | RemoveBestMarks],
) -> None:
    mark = {"kind": "location", "location": "A-1-1"}
    base = {"command_id": str(uuid.uuid4()), "base_version": 1}

    assert len(model.model_validate({**base, "marks": [mark] * MAX_MARKS}).marks) == MAX_MARKS
    with pytest.raises(ValidationError):
        model.model_validate({**base, "marks": []})
    with pytest.raises(ValidationError):
        model.model_validate({**base, "marks": [mark] * (MAX_MARKS + 1)})


def test_fr21_set_marks_limits_code_length_and_remove_marks_does_not() -> None:
    long = {"kind": "location", "location": "L" * (CODE_MAX_LENGTH + 1)}
    base = {"command_id": str(uuid.uuid4()), "base_version": 1, "marks": [long]}

    with pytest.raises(ValidationError):
        SetBestMarks.model_validate(base)
    assert RemoveBestMarks.model_validate(base).marks == [
        LocationMark(location="L" * (CODE_MAX_LENGTH + 1))
    ]


def _clear(aisle: str | None = None) -> ClearBestMarks:
    return ClearBestMarks(command_id=uuid.uuid4(), base_version=1, aisle=aisle)


def test_fr21_clear_marks_removes_every_mark_as_one_change() -> None:
    marks = [AisleMark(aisle="A"), LevelMark(level="1"), LocationMark(location="B-2-2")]
    state = _state(*marks)

    applied = apply(state, _clear(), CTX, DATA, ANALYSIS)

    assert applied.state.best_marks == []
    assert applied.events == [MarkRemoved(mark=mark) for mark in marks]
    assert state.best_marks == marks


def test_fr21_clear_marks_of_an_aisle_keeps_the_other_aisles_marks() -> None:
    kept = [AisleMark(aisle="B"), LevelMark(level="2", aisle="B"), LocationMark(location="B-1-1")]
    gone = [AisleMark(aisle="A"), LevelMark(level="2", aisle="A"), LocationMark(location="A-1-2")]
    state = _state(kept[0], gone[0], kept[1], gone[1], kept[2], gone[2])

    applied = apply(state, _clear("A"), CTX, DATA, ANALYSIS)

    assert applied.state.best_marks == kept
    assert applied.events == [MarkRemoved(mark=mark) for mark in gone]
    assert not {code for code in _best(_small(), applied.state.best_marks) if code[0] == "A"}


def test_fr21_clear_marks_of_an_aisle_splits_a_level_mark_in_all_aisles() -> None:
    everywhere = LevelMark(level="1")
    first, last = LocationMark(location="B-2-1"), LocationMark(location="B-2-2")
    state = _state(first, everywhere, last)
    before = _best(_small(), state.best_marks)

    applied = apply(state, _clear("A"), CTX, DATA, ANALYSIS)

    in_b = LevelMark(level="1", aisle="B")
    assert applied.state.best_marks == [first, in_b, last]
    assert applied.events == [MarkRemoved(mark=everywhere), MarkSet(mark=in_b)]
    after = _best(_small(), applied.state.best_marks)
    assert after == {code for code in before if code[0] == "B"}
    assert after == {"B-1-1", "B-1-2", "B-2-1", "B-2-2"}


def test_fr21_clear_marks_of_an_aisle_does_not_repeat_a_mark_the_plan_has() -> None:
    in_b = LevelMark(level="1", aisle="B")
    state = _state(in_b, LevelMark(level="1"))

    applied = apply(state, _clear("A"), CTX, DATA, ANALYSIS)

    assert applied.state.best_marks == [in_b]
    assert applied.events == [MarkRemoved(mark=LevelMark(level="1"))]


@pytest.mark.parametrize("aisle", [None, "A", "ZZ"])
def test_fr21_clear_marks_with_nothing_to_remove_is_noop(aisle: str | None) -> None:
    state = (
        _state() if aisle is None else _state(AisleMark(aisle="B"), LocationMark(location="B-1-1"))
    )

    applied = apply(state, _clear(aisle), CTX, DATA, ANALYSIS)

    assert applied.events == []
    assert applied.state == state


def test_fr21_level_mark_with_and_without_aisle_are_different_values() -> None:
    state = _state(LevelMark(level="1", aisle=None))

    applied = apply(state, _set(LevelMark(level="1", aisle="A")), CTX, DATA, ANALYSIS)

    assert len(applied.events) == 1
    assert applied.state.best_marks == [LevelMark(level="1"), LevelMark(level="1", aisle="A")]


def test_fr21_overlapping_marks_remove_one_keeps_other() -> None:
    copy = _small()
    state = _state(AisleMark(aisle="A"), LevelMark(level="1", aisle=None))

    applied = apply(state, _remove(AisleMark(aisle="A")), CTX, DATA, ANALYSIS)

    best = _best(copy, applied.state.best_marks)
    assert "A-1-1" in best
    assert "A-2-1" not in best


def test_fr10_command_union_is_closed() -> None:
    command_types = {model.model_fields["type"].default for model in get_args(get_args(Command)[0])}
    event_types = {model.model_fields["type"].default for model in get_args(get_args(Event)[0])}

    assert command_types == {
        "set_best_mark",
        "remove_best_mark",
        "set_best_marks",
        "remove_best_marks",
        "clear_best_marks",
        "manual_move",
        "move_parts",
        "put_together",
        "swap",
        "move_to_categories",
        "cancel_category_moves",
        "run",
        "apply",
        "apply_all",
        "apply_other_location",
        "set_keep",
        "remove_keep",
        "undo",
        "reset",
        "set_analysis_settings",
    }
    assert event_types == {
        "mark_set",
        "mark_removed",
        "move_made",
        "moves_combined",
        "move_removed",
        "swap_made",
        "category_moves_done",
        "category_moves_cancelled",
        "run_done",
        "recommendations_outdated",
        "apply_all_done",
        "keep_set",
        "keep_removed",
        "step_undone",
        "plan_reset",
        "settings_changed",
    }
    with pytest.raises(ValidationError):
        TypeAdapter(Command).validate_python(
            {
                "type": "keep_in_place",
                "command_id": str(uuid.uuid4()),
                "base_version": 1,
                "mark": {"kind": "aisle", "aisle": "A"},
            }
        )


def test_fr10_command_parses_from_json_by_type() -> None:
    command_id = uuid.uuid4()
    parsed = TypeAdapter(Command).validate_python(
        {
            "type": "remove_best_mark",
            "command_id": str(command_id),
            "base_version": 3,
            "mark": {"kind": "level", "level": "1", "aisle": None},
        }
    )

    assert parsed == RemoveBestMark(
        command_id=command_id, base_version=3, mark=LevelMark(level="1", aisle=None)
    )


@pytest.mark.parametrize(
    "mark",
    [
        {"kind": "aisle", "aisle": "A" * (CODE_MAX_LENGTH + 1)},
        {"kind": "level", "level": "1" * (CODE_MAX_LENGTH + 1)},
        {"kind": "level", "level": "1", "aisle": "A" * (CODE_MAX_LENGTH + 1)},
        {"kind": "location", "location": "L" * (CODE_MAX_LENGTH + 1)},
    ],
)
def test_fr21_set_best_mark_rejects_codes_longer_than_code_max_length(mark: dict) -> None:
    body = {"type": "set_best_mark", "command_id": str(uuid.uuid4()), "base_version": 1}

    with pytest.raises(ValidationError):
        TypeAdapter(Command).validate_python({**body, "mark": mark})
    longest = {k: (v[:CODE_MAX_LENGTH] if k != "kind" else v) for k, v in mark.items()}
    assert TypeAdapter(Command).validate_python({**body, "mark": longest}).mark.kind == mark["kind"]
    remove = {**body, "type": "remove_best_mark", "mark": mark}
    assert TypeAdapter(Command).validate_python(remove).type == "remove_best_mark"
