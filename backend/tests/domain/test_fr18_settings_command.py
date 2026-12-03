"""FR-18/AD-4/AD-6: the `set_analysis_settings` command (domain only).

The command stores new class limits and a new pick-group minimum on the plan and computes
its classes and pick groups again from the import, through the same composition as plan
creation. It is refused once the plan has a run or a step, and never changes the period.

Answer-key picks used here: 10240 and 2400 have 24, 1200 has 25, 1008614-00 has 26, 1100
has 30 and 5000 has 40; 6100 and 6200 share 4 jobs.
"""

import uuid
from typing import Any

import pytest
from pydantic import TypeAdapter, ValidationError

from swp.domain.analysis import Analysis, AnalysisSettings, build_analysis
from swp.domain.analyze import SETTINGS_LOCKED, analyze, set_analysis_settings
from swp.domain.apply import apply
from swp.domain.commands import (
    MAX_SETTING,
    Applied,
    Command,
    SetAnalysisSettings,
    SettingsChanged,
)
from swp.domain.errors import DomainError
from swp.domain.import_data import ImportData
from swp.domain.planning import has_work
from swp.domain.state import PlanState
from tests.domain.answer_key import (
    CTX,
    MARKS,
    answer_key_import,
    keep_step,
    manual_step,
    reset_step,
    run_command,
    undo_step,
)

DEFAULTS = {
    "fast_min_picks": 24,
    "medium_min_picks": 6,
    "slow_min_picks": 1,
    "pick_group_min_shared_jobs": 5,
}
RAISED_FROM_FAST = ["1008614-00", "10240", "1200", "2400"]
"""The answer-key parts with 24 to 29 picks: fast-moving by default."""


def _command(**values: int) -> SetAnalysisSettings:
    return SetAnalysisSettings(command_id=uuid.uuid4(), base_version=1, **{**DEFAULTS, **values})


def _set(state: PlanState, data: ImportData, analysis: Analysis, **values: int) -> Applied:
    return apply(state, _command(**values), CTX, data, analysis)


def _classes(analysis: Analysis) -> dict[str, str]:
    return {part: row.movement_class for part, row in analysis.parts.items()}


def test_fr18_raising_the_fast_limit_makes_parts_with_24_to_29_picks_medium(
    data: ImportData, analysis: Analysis
) -> None:
    state = PlanState.new()

    applied = _set(state, data, analysis, fast_min_picks=30)

    after = applied.analysis
    assert after is not None
    assert after.settings.fast_min_picks == 30
    assert [after.parts[part].movement_class for part in RAISED_FROM_FAST] == ["medium"] * 4
    assert [p for p, c in _classes(after).items() if c == "fast"] == ["1100", "5000"]
    changed = {p for p in after.parts if _classes(after)[p] != _classes(analysis)[p]}
    assert changed == set(RAISED_FROM_FAST)
    assert applied.events == [SettingsChanged(parts_reclassified=4, pick_groups=10)]
    assert applied.state == state


def test_fr18_lowering_the_pick_group_minimum_adds_the_pairs_with_4_shared_jobs(
    data: ImportData, analysis: Analysis
) -> None:
    applied = _set(PlanState.new(), data, analysis, pick_group_min_shared_jobs=4)

    after = applied.analysis
    assert after is not None
    added = [group for group in after.pick_groups if group not in analysis.pick_groups]
    assert [(g.part_a, g.part_b, g.shared_jobs) for g in added] == [("6100", "6200", 4)]
    assert len(after.pick_groups) == len(analysis.pick_groups) + 1 == 11
    assert after.parts == analysis.parts
    assert applied.events == [SettingsChanged(parts_reclassified=0, pick_groups=11)]


def test_fr18_the_same_values_are_a_noop(data: ImportData, analysis: Analysis) -> None:
    state = PlanState.new()

    applied = _set(state, data, analysis)

    assert applied.events == []
    assert applied.analysis is None
    assert applied.state is state


def test_fr18_the_period_and_the_stored_shape_stay(data: ImportData, analysis: Analysis) -> None:
    applied = _set(
        PlanState.new(),
        data,
        analysis,
        fast_min_picks=30,
        medium_min_picks=10,
        slow_min_picks=2,
        pick_group_min_shared_jobs=6,
    )

    after = applied.analysis
    assert after is not None
    assert after.settings == AnalysisSettings(
        period_months=analysis.settings.period_months,
        fast_min_picks=30,
        medium_min_picks=10,
        slow_min_picks=2,
        pick_group_min_shared_jobs=6,
    )
    assert (after.period_start, after.period_end) == (analysis.period_start, analysis.period_end)
    assert after.schema_version == analysis.schema_version
    assert set(after.model_dump()) == set(analysis.model_dump())
    assert {p: row.picks for p, row in after.parts.items()} == {
        p: row.picks for p, row in analysis.parts.items()
    }


def test_fr18_the_command_and_plan_creation_give_one_analysis(
    data: ImportData, analysis: Analysis
) -> None:
    # A plan changed to these settings has the analysis a plan created with them would get.
    settings = analysis.settings.model_copy(
        update={"fast_min_picks": 30, "pick_group_min_shared_jobs": 4}
    )
    created = analyze(data, build_analysis(answer_key_import().data_as_of, settings))

    applied = _set(PlanState.new(), data, analysis, fast_min_picks=30, pick_group_min_shared_jobs=4)

    assert applied.analysis == created


@pytest.mark.parametrize(
    ("values", "fields"),
    [
        ({"fast_min_picks": 6}, ["medium_min_picks"]),
        ({"fast_min_picks": 5}, ["medium_min_picks"]),
        ({"medium_min_picks": 1}, ["slow_min_picks"]),
        ({"slow_min_picks": 7}, ["slow_min_picks"]),
        ({"fast_min_picks": 3, "medium_min_picks": 3, "slow_min_picks": 3}, None),
    ],
)
def test_fr18_limits_out_of_order_are_refused_with_the_field(
    data: ImportData, analysis: Analysis, values: dict[str, int], fields: list[str] | None
) -> None:
    with pytest.raises(DomainError) as refused:
        _set(PlanState.new(), data, analysis, **values)

    assert refused.value.code == "validation_failed"
    details = refused.value.details
    assert [detail["field"] for detail in details] == (
        fields if fields is not None else ["medium_min_picks", "slow_min_picks"]
    )
    assert refused.value.message == details[0]["message"]
    messages = {
        "medium_min_picks": "The medium-moving limit must be lower than the fast-moving limit.",
        "slow_min_picks": "The slow-moving limit must be lower than the medium-moving limit.",
    }
    assert all(detail["message"] == messages[str(detail["field"])] for detail in details)


@pytest.mark.parametrize("field", sorted(DEFAULTS))
@pytest.mark.parametrize("value", [None, "", 0, -1, 2.5, 30.0, "30", "many", True, MAX_SETTING + 1])
def test_fr18_a_value_that_is_not_a_whole_number_in_range_is_no_command(
    field: str, value: Any
) -> None:
    body = {
        "type": "set_analysis_settings",
        "command_id": str(uuid.uuid4()),
        "base_version": 1,
        **DEFAULTS,
        field: value,
    }

    with pytest.raises(ValidationError) as refused:
        TypeAdapter(Command).validate_python(body)

    assert [error["loc"][-1] for error in refused.value.errors()] == [field]


def test_fr18_a_missing_value_is_no_command() -> None:
    body = {"type": "set_analysis_settings", "command_id": str(uuid.uuid4()), "base_version": 1}

    with pytest.raises(ValidationError) as refused:
        TypeAdapter(Command).validate_python({**body, "fast_min_picks": 30})

    assert sorted(error["loc"][-1] for error in refused.value.errors()) == sorted(
        set(DEFAULTS) - {"fast_min_picks"}
    )


def test_fr18_the_highest_and_lowest_allowed_values_are_saved(
    data: ImportData, analysis: Analysis
) -> None:
    applied = _set(
        PlanState.new(),
        data,
        analysis,
        fast_min_picks=MAX_SETTING,
        medium_min_picks=2,
        slow_min_picks=1,
        pick_group_min_shared_jobs=MAX_SETTING,
    )

    after = applied.analysis
    assert after is not None
    assert MAX_SETTING == 1_000_000
    assert after.settings.fast_min_picks == after.settings.pick_group_min_shared_jobs == 1_000_000
    assert "fast" not in _classes(after).values()
    assert after.pick_groups == []


def test_fr18_a_plan_with_a_run_is_refused(data: ImportData, analysis: Analysis) -> None:
    state = run_command(data, analysis, PlanState(best_marks=MARKS)).state
    assert state.runs and not state.steps

    with pytest.raises(DomainError) as refused:
        _set(state, data, analysis, fast_min_picks=30)

    assert refused.value.code == "command_rejected"
    assert refused.value.message == SETTINGS_LOCKED
    assert SETTINGS_LOCKED == "Reset the plan before you change the settings."


def test_fr18_a_plan_with_a_step_is_refused_also_when_the_steps_cancel_out(
    data: ImportData, analysis: Analysis
) -> None:
    moved = manual_step(PlanState.new(), "0100", "A-01-01-01", "C-01-03-02", data, analysis)
    back = manual_step(moved, "0100", "C-01-03-02", "A-01-01-01", data, analysis)
    assert len(back.steps) == 2 and not back.runs

    for state in (moved, back):
        with pytest.raises(DomainError) as refused:
            _set(state, data, analysis, fast_min_picks=30)
        assert refused.value.code == "command_rejected"
        assert refused.value.message == SETTINGS_LOCKED


def test_fr18_the_same_values_on_a_plan_with_work_are_refused_too(
    data: ImportData, analysis: Analysis
) -> None:
    state = manual_step(PlanState.new(), "0100", "A-01-01-01", "C-01-03-02", data, analysis)

    with pytest.raises(DomainError) as refused:
        _set(state, data, analysis)

    assert refused.value.code == "command_rejected"


def test_fr18_reset_makes_the_settings_changeable_again(
    data: ImportData, analysis: Analysis
) -> None:
    state = run_command(data, analysis, PlanState(best_marks=MARKS)).state
    state = manual_step(state, "9300", "B-01-03-02", "C-01-01-01", data, analysis)
    assert has_work(state)

    state = reset_step(state, data, analysis).state
    applied = _set(state, data, analysis, fast_min_picks=30)

    assert not has_work(state)
    assert applied.events == [SettingsChanged(parts_reclassified=4, pick_groups=10)]
    assert applied.state.best_marks == MARKS


def test_fr18_undoing_every_move_of_a_plan_without_a_run_makes_them_changeable_again(
    data: ImportData, analysis: Analysis
) -> None:
    state = manual_step(PlanState.new(), "0100", "A-01-01-01", "C-01-03-02", data, analysis)
    state = manual_step(state, "9300", "B-01-03-02", "C-01-01-01", data, analysis)
    state = undo_step(state, data, analysis).state
    assert has_work(state)
    state = undo_step(state, data, analysis).state
    assert (state.steps, state.runs, state.next_move_number) == ([], [], 3)

    applied = _set(state, data, analysis, fast_min_picks=30)

    assert not has_work(state)
    assert applied.analysis is not None
    assert applied.state.next_move_number == 3


def test_fr18_undoing_every_move_after_a_run_keeps_them_locked(
    data: ImportData, analysis: Analysis
) -> None:
    state = run_command(data, analysis, PlanState(best_marks=MARKS)).state
    state = manual_step(state, "9300", "B-01-03-02", "C-01-01-01", data, analysis)
    state = undo_step(state, data, analysis).state
    assert not state.steps and state.runs

    with pytest.raises(DomainError) as refused:
        _set(state, data, analysis, fast_min_picks=30)

    assert refused.value.code == "command_rejected"


def test_fr18_best_location_and_keep_marks_do_not_lock_the_settings(
    data: ImportData, analysis: Analysis
) -> None:
    state = keep_step(PlanState(best_marks=MARKS), "0500", data, analysis)

    applied = _set(state, data, analysis, fast_min_picks=30)

    assert not has_work(state)
    assert applied.analysis is not None
    assert applied.state.best_marks == MARKS
    assert applied.state.keep_marks == ["0500"]


def test_fr18_a_run_after_the_change_follows_the_new_classes(
    data: ImportData, analysis: Analysis
) -> None:
    # Rule 1 moves fast-moving parts to best locations: after the change only 1100 and 5000.
    changed = _set(PlanState(best_marks=MARKS), data, analysis, fast_min_picks=30).analysis
    assert changed is not None

    before = run_command(data, analysis, PlanState(best_marks=MARKS)).state.runs[-1]
    after = run_command(data, changed, PlanState(best_marks=MARKS)).state.runs[-1]

    def rule_1(run: Any) -> set[str]:
        return {rec.part for rec in run.recommendations if rec.rule == "rule_1"} | {
            entry.part for entry in run.no_space if entry.rule == "rule_1"
        }

    assert rule_1(after) <= {"1100", "5000"}
    assert rule_1(before) - rule_1(after)
    assert not rule_1(before) - {"1100", "5000", *RAISED_FROM_FAST}


def test_fr18_the_handler_never_changes_its_inputs(data: ImportData, analysis: Analysis) -> None:
    state = PlanState(best_marks=MARKS)
    stored = analysis.model_copy(deep=True)

    set_analysis_settings(state, _command(fast_min_picks=30), CTX, data, analysis)

    assert analysis == stored
    assert state == PlanState(best_marks=MARKS)
