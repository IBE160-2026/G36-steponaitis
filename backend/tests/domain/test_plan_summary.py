"""FR-7/FR-18: the plan summary view (fields, check rules, counts, current round)."""

import uuid
from datetime import UTC, date, datetime

from swp.domain.analysis import (
    AnalysisSettings,
    PartAnalysis,
    PickGroup,
    build_analysis,
)
from swp.domain.commands import ApplyAll
from swp.domain.planning import replay
from swp.domain.state import AisleMark, LevelMark, Outdated, PlanState, Recommendation, Run, Step
from swp.domain.views.summary import STEP_KEYS, PlanSummary, build_summary
from tests.domain.answer_key import (
    MARKS,
    answer_key_analysis,
    answer_key_import,
    apply_recommendation,
    command,
    run_command,
    undo_step,
)

SETTINGS = AnalysisSettings(
    period_months=12,
    fast_min_picks=24,
    medium_min_picks=6,
    slow_min_picks=1,
    pick_group_min_shared_jobs=5,
)
NOW = datetime(2026, 11, 21, 12, 30, tzinfo=UTC)
DATA_AS_OF = date(2026, 9, 30)


def _summary(state: PlanState | None = None, **analysis_fields: object) -> PlanSummary:
    analysis = build_analysis(DATA_AS_OF, SETTINGS).model_copy(update=analysis_fields)
    state = state if state is not None else PlanState.new()
    return build_summary(
        id=uuid.UUID(int=1),
        name="Demo",
        import_id=uuid.UUID(int=2),
        data_as_of=DATA_AS_OF,
        uploaded_at=NOW,
        created_by="planner",
        created_at=NOW,
        last_edited_by="planner",
        last_edited_at=NOW,
        version=1,
        analysis=analysis,
        state=state,
        copy=(replayed := replay(answer_key_import().data, state.steps)).copy,
        last_step=replayed.last,
        move_count=len(replayed.moves),
        location_count=2_000,
        part_count=350,
    )


def test_fr7_summary_fields_of_new_plan() -> None:
    summary = _summary()
    body = summary.model_dump(mode="json")

    assert body["data_as_of"] == "2026-09-30"
    assert body["uploaded_at"] == "2026-11-21T12:30:00Z"
    assert body["period_start"] == "2025-10-01"
    assert body["period_end"] == "2026-09-30"
    assert body["current_round"] == 0
    assert body["version"] == 1
    assert body["class_counts"] == {"fast": 0, "medium": 0, "slow": 0, "dead": 0}
    assert body["best_locations"] == 0
    assert body["empty_best_locations"] == 0
    assert body["apply_all_count"] == 0
    assert body["kept_in_place"] == 0
    assert body["move_count"] == 0
    assert body["undo_preview"] is None
    assert set(body) == {
        "id",
        "name",
        "import_id",
        "data_as_of",
        "uploaded_at",
        "created_by",
        "created_at",
        "last_edited_by",
        "last_edited_at",
        "version",
        "current_round",
        "settings",
        "settings_editable",
        "period_start",
        "period_end",
        "class_counts",
        "best_locations",
        "empty_best_locations",
        "apply_all_count",
        "kept_in_place",
        "move_count",
        "undo_preview",
        "steps",
    }


def test_fr18_summary_carries_settings_snapshot() -> None:
    assert _summary().settings == SETTINGS


def test_fr18_summary_says_the_settings_are_editable_until_the_plan_has_a_run_or_a_step() -> None:
    step = Step(
        move_number=1,
        part="0100",
        from_location="A-01-01-01",
        to_location="C-01-03-02",
        rule="manual",
        round=0,
    )
    back = step.model_copy(
        update={"move_number": 2, "from_location": "C-01-03-02", "to_location": "A-01-01-01"}
    )
    run = Run(id="r1", round=1, created_at=NOW, created_by="planner")

    assert _summary().settings_editable is True
    marked = PlanState(best_marks=[AisleMark(aisle="A")], keep_marks=["0500"])
    assert _summary(marked).settings_editable is True
    # Every move undone on a plan without a run: no step is left, the numbering goes on.
    assert _summary(PlanState(next_move_number=3)).settings_editable is True
    assert _summary(PlanState(steps=[step], next_move_number=2)).settings_editable is False
    # Two steps that cancel out are still work: no effective move, but two steps.
    cancelled = _summary(PlanState(steps=[step, back], next_move_number=3))
    assert (cancelled.move_count, cancelled.settings_editable) == (0, False)
    assert _summary(PlanState(runs=[run])).settings_editable is False


def test_fr7_steps_in_flow_order_with_m1_check_rules_and_counts() -> None:
    steps = [(s.key, s.checked, s.count) for s in _summary().steps]

    assert [key for key, _, _ in steps] == list(STEP_KEYS)
    assert steps == [
        ("locations", True, 2_000),
        ("best-locations", False, None),
        ("recommendations", False, None),
        ("categories", False, None),
        ("pick-groups", True, 0),
        ("parts", True, 350),
        ("move-list", False, None),
    ]


def test_fr7_best_locations_checked_once_marked() -> None:
    state = PlanState(best_marks=[AisleMark(aisle="A")])
    checked = {s.key: s.checked for s in _summary(state).steps}

    assert checked["best-locations"] is True
    assert checked["recommendations"] is False


def test_fr21_issue102_best_locations_unchecked_when_marks_cover_nothing() -> None:
    state = PlanState(best_marks=[AisleMark(aisle="ZZ"), LevelMark(level="9", aisle="A")])
    summary = _summary(state)
    checked = {s.key: s.checked for s in summary.steps}

    assert summary.best_locations == 0
    assert checked["best-locations"] is False


def test_fr7_class_counts_and_pick_groups_from_analysis() -> None:
    summary = _summary(
        parts={
            "P1": PartAnalysis(picks=30, movement_class="fast"),
            "P2": PartAnalysis(picks=10, movement_class="medium"),
            "P3": PartAnalysis(picks=12, movement_class="medium"),
            "P4": PartAnalysis(picks=0, movement_class="dead"),
        },
        pick_groups=[PickGroup(part_a="P1", part_b="P2", shared_jobs=6)],
    )

    assert summary.class_counts.model_dump() == {"fast": 1, "medium": 2, "slow": 0, "dead": 1}
    assert {s.key: s.count for s in summary.steps}["pick-groups"] == 1


def test_fr7_current_round_is_highest_run_round() -> None:
    runs = [Run(id=f"run-{n}", round=n, created_at=NOW, created_by="planner") for n in (1, 3, 2)]

    assert _summary(PlanState(runs=runs)).current_round == 3
    assert _summary(PlanState()).current_round == 0


def test_fr22_summary_carries_best_and_empty_best_counts() -> None:
    body = _summary(PlanState(best_marks=[AisleMark(aisle="A")])).model_dump(mode="json")

    assert body["best_locations"] == 9
    assert body["empty_best_locations"] == 1


def _run_with(*statuses: str, round: int = 1) -> Run:
    """A run whose recommendation n (1-based) has part `P<n>` and the given stored status."""
    return Run(
        id=f"run-{round}",
        round=round,
        created_at=NOW,
        created_by="planner",
        recommendations=[
            Recommendation(
                id=f"run-{round}:{n}",
                number=n,
                rule="rule_1",
                part=f"P{n}",
                from_location="B-01-01-01",
                to_location="A-01-01-01",
                status=status,  # type: ignore[arg-type]
                outdated=Outdated(cause="moved") if status == "outdated" else None,
            )
            for n, status in enumerate(statuses, start=1)
        ],
    )


def _applied(rec_id: str, move_number: int) -> Step:
    return Step(
        move_number=move_number,
        part="X",
        from_location="B-01-01-01",
        to_location="A-01-01-01",
        rule="rule_1",
        round=1,
        recommendation_id=rec_id,
    )


def _recommendations_step(summary: PlanSummary) -> tuple[bool, int | None]:
    [step] = [s for s in summary.steps if s.key == "recommendations"]
    return step.checked, step.count


def test_ad3_apply_all_count_is_open_minus_kept() -> None:
    state = PlanState(
        runs=[_run_with("open", "open", "outdated", "open", "open")],
        steps=[_applied("run-1:1", 1)],
        next_move_number=2,
        keep_marks=["P2"],
    )

    assert _summary(state).apply_all_count == 2  # #4 and #5; #1 applied, #2 kept, #3 outdated


def test_ad3_apply_all_count_reads_only_the_latest_run() -> None:
    earlier = _run_with("open", "open", round=1)
    latest = _run_with("open", round=2)

    assert _summary(PlanState(runs=[latest, earlier])).apply_all_count == 1
    assert _summary(PlanState()).apply_all_count == 0


def test_fr7_recommendations_unchecked_without_run() -> None:
    assert _recommendations_step(_summary(PlanState(best_marks=[AisleMark(aisle="A")]))) == (
        False,
        None,
    )


def test_fr7_recommendations_unchecked_while_open_left() -> None:
    state = PlanState(runs=[_run_with("open", "outdated")])

    assert _recommendations_step(_summary(state)) == (False, None)


def test_fr7_recommendations_unchecked_while_kept_open_left() -> None:
    """A kept recommendation is still open: the round is not done (UX-DR6)."""
    state = PlanState(runs=[_run_with("open")], keep_marks=["P1"])
    summary = _summary(state)

    assert summary.apply_all_count == 0
    assert _recommendations_step(summary) == (False, None)


def test_fr7_recommendations_checked_when_none_open() -> None:
    state = PlanState(
        runs=[_run_with("open", "outdated")],
        steps=[_applied("run-1:1", 1)],
        next_move_number=2,
    )

    assert _recommendations_step(_summary(state)) == (True, None)
    assert _recommendations_step(_summary(PlanState(runs=[_run_with()]))) == (True, None)


def test_fr7_fr21_recommendations_unchecked_after_marks_outdate_the_run() -> None:
    """A best-location marks change that outdates the latest run leaves the step unchecked
    until the next run (decision 2026-12-08), as an undo does; other causes settle a row."""
    run = _run_with("open", "open")
    by_marks = run.recommendations[1].model_copy(
        update={"status": "outdated", "outdated": Outdated(cause="marks")}
    )
    run = run.model_copy(update={"recommendations": [run.recommendations[0], by_marks]})
    state = PlanState(runs=[run], steps=[_applied("run-1:1", 1)], next_move_number=2)

    assert _recommendations_step(_summary(state)) == (False, None)
    # Only the latest run counts: a new round without a marks-outdated row is done.
    later = PlanState(runs=[run, _run_with(round=2)], steps=state.steps, next_move_number=2)
    assert _recommendations_step(_summary(later)) == (True, None)
    # The causes that settle a recommendation still do.
    for cause in ("moved", "filled", "partner_aisle"):
        settled = by_marks.model_copy(update={"outdated": Outdated(cause=cause)})
        other = run.model_copy(update={"recommendations": [run.recommendations[0], settled]})
        assert _recommendations_step(_summary(state.model_copy(update={"runs": [other]}))) == (
            True,
            None,
        )


def test_fr7_fr35_recommendations_unchecked_after_undo_outdates_the_run() -> None:
    """Epic-7 retro item 59: an undo that outdates the latest run asks for a new run, so the
    step is not done, even when every other recommendation is applied."""
    run = _run_with("open", "open")
    undone = run.recommendations[1].model_copy(
        update={"status": "outdated", "outdated": Outdated(cause="undo")}
    )
    run = run.model_copy(update={"recommendations": [run.recommendations[0], undone]})
    state = PlanState(runs=[run], steps=[_applied("run-1:1", 1)], next_move_number=2)

    assert _recommendations_step(_summary(state)) == (False, None)
    # Only the latest run counts: a new round without an undo-outdated row is done.
    later = PlanState(runs=[run, _run_with(round=2)], steps=state.steps, next_move_number=2)
    assert _recommendations_step(_summary(later)) == (True, None)


def test_fr7_fr35_answer_key_undo_then_run_and_apply_all() -> None:
    data, analysis = answer_key_import().data, answer_key_analysis()
    state = run_command(data, analysis, PlanState(best_marks=MARKS)).state
    state = apply_recommendation(state, "1100", data, analysis)  # move 1, round 1
    state = run_command(data, analysis, state).state  # round 2
    applied = command(state, ApplyAll(command_id=uuid.uuid4(), base_version=1), data, analysis)
    assert len(applied.state.steps) > 1  # round 2 applied moves after move 1
    assert _recommendations_step(_summary(applied.state)) == (True, None)

    # Undoing round 2's moves (made after its run) reopens their recommendations; undoing
    # move 1, made before round 2's run, outdates every open one of that run.
    state = applied.state
    while len(state.steps) > 1:
        state = undo_step(state, data, analysis).state
    assert _recommendations_step(_summary(state)) == (False, None)
    undone = undo_step(state, data, analysis)
    state = undone.state
    assert [e for e in undone.events if e.type == "recommendations_outdated"]  # the toast's
    assert all(r.outdated == Outdated(cause="undo") for r in state.runs[-1].recommendations)
    assert _recommendations_step(_summary(state)) == (False, None)

    state = run_command(data, analysis, state).state  # round 3 clears it
    applied = command(state, ApplyAll(command_id=uuid.uuid4(), base_version=1), data, analysis)
    assert _recommendations_step(_summary(applied.state)) == (True, None)


def test_ad5_undo_preview_in_summary_from_last_step() -> None:
    step = Step(
        move_number=2,
        part="0100",
        from_location="A-01-01-01",
        to_location="C-01-03-02",
        rule="manual",
        round=0,
    )
    state = PlanState(steps=[step], next_move_number=3)

    preview = _summary(state).undo_preview

    assert preview is not None
    assert preview.model_dump(mode="json") == {
        "move_number": 2,
        "part": "0100",
        "from_location": "A-01-01-01",
        "to_location": "C-01-03-02",
        "effect": {"kind": "reverts_move", "move_number": 2},
    }
