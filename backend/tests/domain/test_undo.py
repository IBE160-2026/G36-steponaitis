"""FR-35/AD-5/AD-7: the `undo` command (domain only).

Undo drops the last step and replays the rest. Runs, best marks, keep marks and
`next_move_number` never change. Undoing a step made after the latest run leaves that run's
recommendations as they were before the step; undoing an older step stores `outdated(undo)`
on every open recommendation of the latest run and on the undone step's recommendation.
"""

import uuid

import pytest

from swp.domain.analysis import Analysis
from swp.domain.apply import apply
from swp.domain.commands import RecommendationsOutdated, RemoveBestMark, StepUndone, Swap
from swp.domain.errors import DomainError
from swp.domain.import_data import ImportData
from swp.domain.planning import UndoEffect, UndoPreview, current_round, replay
from swp.domain.recommendations import build_recommendations_view, revalidate
from swp.domain.state import AisleMark, Outdated, PlanState, Recommendation, Step
from tests.domain.answer_key import (
    CTX,
    MARKS,
    after_run_1,
    apply_recommendation,
    command,
    keep_step,
    manual_step,
    play_steps,
    run_command,
    undo_command,
    undo_step,
)

UNDONE = Outdated(cause="undo")


def _rejected(state: PlanState, number: int, data: ImportData, analysis: Analysis) -> DomainError:
    with pytest.raises(DomainError) as raised:
        apply(state, undo_command(number), CTX, data, analysis)
    assert raised.value.code == "command_rejected"
    return raised.value


def test_fr35_undo_plain_answer_key_step_15(data: ImportData, analysis: Analysis) -> None:
    state, _ = play_steps(data, analysis, 14)
    last = state.steps[-1]

    applied = undo_step(state, data, analysis)

    assert applied.state.steps == state.steps[:-1]
    assert applied.events == [
        StepUndone(
            undone=UndoPreview(
                move_number=11,
                part="1200",
                from_location=last.from_location,
                to_location=last.to_location,
                effect=UndoEffect(kind="reverts_move", move_number=11),
            )
        ),
    ]
    assert replay(data, applied.state.steps).current_locations["1200"] == "B-01-01-02"
    # Move 11 was made after run 2: its four recommendations are open again, 1200's included.
    assert {(r.status, r.outdated) for r in applied.state.runs[-1].recommendations} == {
        ("open", None)
    }


def test_fr35_undo_older_round_step(data: ImportData, analysis: Analysis) -> None:
    state, _ = play_steps(data, analysis, 15)  # last step: 0100's round 1 apply (move 10)
    assert (state.steps[-1].round, current_round(state)) == (1, 2)

    applied = undo_step(state, data, analysis)

    [rec] = [r for r in applied.state.runs[0].recommendations if r.part == "0100"]
    assert (rec.status, rec.outdated) == ("outdated", UNDONE)
    # Run 2 was made on a planning copy with move 10 in it: all four of its recommendations
    # are outdated. Run 1's own recommendation is not counted.
    assert applied.events[1:] == [RecommendationsOutdated(count=4, cause="undo", round=2)]
    assert {(r.status, r.outdated) for r in applied.state.runs[-1].recommendations} == {
        ("outdated", UNDONE)
    }
    assert current_round(applied.state) == 2


def test_fr35_issue138_undo_outdates_the_latest_run_round(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = after_run_1(data, analysis)
    state = apply_recommendation(state, "1100", data, analysis)  # move 1 in round 1
    state = run_command(data, analysis, state).state  # round 2; move 1 is still the last step
    assert (state.steps[-1].round, current_round(state)) == (1, 2)

    applied = undo_step(state, data, analysis)

    [outdated] = [e for e in applied.events if isinstance(e, RecommendationsOutdated)]
    assert (outdated.cause, outdated.round) == ("undo", 2)
    assert outdated.count > 0


def test_fr35_undo_splits_combined_move(data: ImportData, analysis: Analysis) -> None:
    state, _ = play_steps(data, analysis, 18)  # 0100: move 12 A -> C, step 13 C -> B combined
    assert [m.steps for m in replay(data, state.steps).moves if m.part == "0100"] == [(12, 13)]

    applied = undo_step(state, data, analysis)

    [event] = applied.events
    assert isinstance(event, StepUndone)
    assert event.undone.effect == UndoEffect(kind="splits_combined_move", move_number=12)
    moves = [m for m in replay(data, applied.state.steps).moves if m.part == "0100"]
    assert [(m.move_number, m.from_location, m.to_location) for m in moves] == [
        (12, "A-01-01-01", "C-01-03-02")
    ]


def test_fr35_undo_restores_removed_move(data: ImportData, analysis: Analysis) -> None:
    state, rec_id = after_run_1(data, analysis)
    state = apply_recommendation(state, "1100", data, analysis)  # move 1: C-01-01-01 -> A-01-01-03
    state = manual_step(state, "1100", "A-01-01-03", "C-01-01-01", data, analysis)  # move back
    assert replay(data, state.steps).moves == ()

    applied = undo_step(state, data, analysis)

    [event, *_] = applied.events
    assert isinstance(event, StepUndone)
    assert event.undone.effect == UndoEffect(kind="restores_removed_move", move_number=1)
    assert [m.move_number for m in replay(data, applied.state.steps).moves] == [1]
    view = build_recommendations_view(data, analysis, applied.state, 1)
    [row] = [row for row in view.recommendations if row.id == rec_id]
    assert row.status == "applied"
    assert row.applied is not None and row.applied.move_number == 1


def test_fr35_undo_swap_pair_one_step_at_a_time(data: ImportData, analysis: Analysis) -> None:
    swap = [
        Step(
            move_number=7,
            part="9100",
            from_location="D-01-02-02",
            to_location="D-01-02-03",
            rule="manual",
            round=0,
            swap_id="swap-1",
        ),
        Step(
            move_number=8,
            part="9200",
            from_location="D-01-02-03",
            to_location="D-01-02-02",
            rule="manual",
            round=0,
            swap_id="swap-1",
        ),
    ]
    state = PlanState(best_marks=MARKS, steps=swap, next_move_number=9)

    assert _rejected(state, 7, data, analysis).details == [{"last_move_number": 8}]
    once = apply(state, undo_command(8), CTX, data, analysis).state
    assert once.steps == swap[:1]
    twice = apply(once, undo_command(7), CTX, data, analysis).state
    assert twice.steps == []
    assert twice.next_move_number == 9


def test_fr35_undo_without_run(data: ImportData, analysis: Analysis) -> None:
    state = manual_step(PlanState(), "9100", "D-01-02-02", "D-01-02-03", data, analysis)

    applied = undo_step(state, data, analysis)

    assert applied.state.steps == []
    assert [e.type for e in applied.events] == ["step_undone"]


def test_fr35_undo_of_an_older_step_outdates_kept_part_recommendation(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = after_run_1(data, analysis)
    state = apply_recommendation(state, "1100", data, analysis)  # move 1 in round 1
    state = run_command(data, analysis, state).state  # round 2
    kept = state.runs[-1].recommendations[0].part
    state = keep_step(state, kept, data, analysis)

    applied = undo_step(state, data, analysis)

    [rec] = [r for r in applied.state.runs[-1].recommendations if r.part == kept]
    assert (rec.status, rec.outdated) == ("outdated", UNDONE)
    view = build_recommendations_view(data, analysis, applied.state, 1)
    [row] = [row for row in view.recommendations if row.part == kept]
    assert row.status == "outdated" and row.outdated is not None
    assert row.outdated.cause == "undo"


def test_fr35_undo_after_the_run_leaves_a_kept_part_recommendation_kept(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = after_run_1(data, analysis)
    state = keep_step(state, "0500", data, analysis)
    state = apply_recommendation(state, "1100", data, analysis)

    applied = undo_step(state, data, analysis)

    [rec] = [r for r in applied.state.runs[-1].recommendations if r.part == "0500"]
    assert (rec.status, rec.outdated) == ("open", None)
    view = build_recommendations_view(data, analysis, applied.state, 1)
    [row] = [row for row in view.recommendations if row.part == "0500"]
    assert row.status == "kept"


def test_fr35_undo_keeps_marks_runs_and_next_move_number(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = play_steps(data, analysis, 14)

    after = undo_step(state, data, analysis).state

    assert after.best_marks == state.best_marks
    assert after.keep_marks == state.keep_marks == ["0500"]
    assert [run.id for run in after.runs] == [run.id for run in state.runs]
    assert [run.no_space for run in after.runs] == [run.no_space for run in state.runs]
    assert after.next_move_number == state.next_move_number == 12  # never decreases (AD-5)


def test_fr35_undo_never_reuses_move_numbers(data: ImportData, analysis: Analysis) -> None:
    state = manual_step(PlanState(), "9100", "D-01-02-02", "D-01-02-03", data, analysis)
    state = undo_step(state, data, analysis).state

    state = manual_step(state, "9100", "D-01-02-02", "D-01-02-03", data, analysis)

    assert [s.move_number for s in state.steps] == [2]


def test_fr35_undo_wrong_number_rejected(data: ImportData, analysis: Analysis) -> None:
    state, _ = play_steps(data, analysis, 14)

    error = _rejected(state, 10, data, analysis)

    assert error.message == "Move 10 is no longer the last move. Undo the last move again."
    assert error.details == [{"last_move_number": 11}]
    assert state.steps[-1].move_number == 11  # pure: the input is untouched


def test_fr35_undo_nothing_to_undo_rejected(data: ImportData, analysis: Analysis) -> None:
    error = _rejected(PlanState(best_marks=MARKS), 1, data, analysis)

    assert error.message == "There is no move to undo."


def test_fr35_undo_outdated_is_sticky_through_revalidate(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = play_steps(data, analysis, 15)

    after = command(state, undo_command(10), data, analysis)

    assert {(r.status, r.outdated) for r in after.state.runs[-1].recommendations} == {
        ("outdated", UNDONE)
    }
    assert [e.type for e in after.events] == ["step_undone", "recommendations_outdated"]
    assert revalidate(data, analysis, after.state).events == []
    # A move made and undone after that leaves them outdated: only the next run replaces them.
    moved = manual_step(after.state, "0100", "A-01-01-01", "C-01-03-02", data, analysis)
    again = undo_step(moved, data, analysis)
    assert {(r.status, r.outdated) for r in again.state.runs[-1].recommendations} == {
        ("outdated", UNDONE)
    }
    assert [e.type for e in again.events] == ["step_undone"]


# --- Undoing a move made after the latest run: the list is as it was before the move ---


def _rec(state: PlanState, number: int) -> Recommendation:
    [rec] = [r for r in state.runs[-1].recommendations if r.number == number]
    return rec


def _statuses(state: PlanState) -> list[tuple[int, str, Outdated | None]]:
    return [(r.number, r.status, r.outdated) for r in state.runs[-1].recommendations]


def test_fr35_undo_of_an_applied_recommendation_reopens_it(
    data: ImportData, analysis: Analysis
) -> None:
    state, rec_id = after_run_1(data, analysis)
    applied_state = apply_recommendation(state, "1100", data, analysis)

    undone = undo_step(applied_state, data, analysis)

    assert [e.type for e in undone.events] == ["step_undone"]
    assert undone.state.runs == state.runs
    view = build_recommendations_view(data, analysis, undone.state, 1)
    assert {row.status for row in view.recommendations} == {"open"}
    # No new run is needed: the same recommendation applies again, as move 2.
    again = apply_recommendation(undone.state, "1100", data, analysis)
    assert (again.steps[-1].move_number, again.steps[-1].recommendation_id) == (2, rec_id)


def test_fr35_undo_reopens_a_recommendation_its_step_filled(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = after_run_1(data, analysis)
    filled = manual_step(state, "1200", "B-01-01-02", "A-01-01-03", data, analysis)
    assert _rec(filled, 1).outdated == Outdated(
        cause="filled", location="A-01-01-03", move_number=1, step=1
    )

    undone = undo_step(filled, data, analysis)

    assert [e.type for e in undone.events] == ["step_undone"]
    assert undone.state.runs == state.runs


def test_fr35_undo_reopens_a_recommendation_whose_part_its_step_moved(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = after_run_1(data, analysis)
    moved = manual_step(state, "1100", "C-01-01-01", "C-01-03-02", data, analysis)
    assert _rec(moved, 1).outdated == Outdated(cause="moved", step=1)

    undone = undo_step(moved, data, analysis)

    assert undone.state.runs == state.runs


def test_fr35_undo_reopens_only_what_the_undone_step_outdated(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = after_run_1(data, analysis)
    # Move 1 fills #1's target, step 2 moves the part back (the target is empty again, #1
    # stays outdated), move 3 has nothing to do with #1.
    state_1 = manual_step(state, "1200", "B-01-01-02", "A-01-01-03", data, analysis)
    state_2 = manual_step(state_1, "1200", "A-01-01-03", "B-01-01-02", data, analysis)
    state_3 = manual_step(state_2, "9100", "D-01-02-02", "D-01-02-03", data, analysis)
    assert _statuses(state_3) == _statuses(state_1)
    assert _rec(state_3, 1).status == "outdated"

    after_3 = undo_step(state_3, data, analysis).state
    after_2 = undo_step(after_3, data, analysis).state
    after_1 = undo_step(after_2, data, analysis).state

    assert _statuses(after_3) == _statuses(after_2) == _statuses(state_1)  # sticky (FR-29)
    assert after_1.runs == state.runs  # move 1 outdated #1: undoing it reopens #1


def test_fr35_fr51_undo_of_a_swap_reopens_step_by_step(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = after_run_1(data, analysis)
    # One command, two steps: 1100 leaves C-01-01-01 (move 1), 9300 takes its place (move 2).
    swap = Swap.model_validate(
        {
            "command_id": uuid.uuid4(),
            "base_version": 1,
            "from": "C-01-01-01",
            "to": "B-01-03-02",
            "parts": ["1100"],
            "back_parts": ["9300"],
        }
    )
    swapped = command(state, swap, data, analysis).state
    assert [s.move_number for s in swapped.steps] == [1, 2]
    assert _rec(swapped, 1).outdated == Outdated(cause="moved", step=2)

    once = undo_step(swapped, data, analysis)
    twice = undo_step(once.state, data, analysis)

    # 1100 is still moved by move 1, so #1 is outdated again, now by that step.
    assert _rec(once.state, 1).outdated == Outdated(cause="moved", step=1)
    assert [e.type for e in twice.events] == ["step_undone"]
    assert twice.state.runs == state.runs


def test_fr35_undo_checks_the_reopened_recommendation_against_the_marks_now(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = after_run_1(data, analysis)
    state = apply_recommendation(state, "1100", data, analysis)  # #1, rule 1, into aisle A
    unmark = RemoveBestMark(command_id=uuid.uuid4(), base_version=1, mark=AisleMark(aisle="A"))
    state = command(state, unmark, data, analysis).state
    assert (_rec(state, 1).status, _rec(state, 1).outdated) == ("open", None)  # applied

    undone = undo_step(state, data, analysis)

    assert undone.events[1:] == [RecommendationsOutdated(count=1, cause="marks", round=1)]
    assert _rec(undone.state, 1).outdated == Outdated(cause="marks")


def test_fr35_undo_does_not_reopen_a_cause_stored_without_its_step(
    data: ImportData, analysis: Analysis
) -> None:
    state, _ = after_run_1(data, analysis)
    filled = manual_step(state, "1200", "B-01-01-02", "A-01-01-03", data, analysis)
    legacy = Outdated(cause="filled", location="A-01-01-03", move_number=1)  # no `step`
    run = filled.runs[-1]
    recs = [
        r.model_copy(update={"outdated": legacy}) if r.number == 1 else r
        for r in run.recommendations
    ]
    stored = filled.model_copy(update={"runs": [run.model_copy(update={"recommendations": recs})]})

    undone = undo_step(stored, data, analysis)

    assert (_rec(undone.state, 1).status, _rec(undone.state, 1).outdated) == ("outdated", legacy)
