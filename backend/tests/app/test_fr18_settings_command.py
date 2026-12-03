"""FR-18/AD-4/AD-6: `set_analysis_settings` through the command service and over HTTP
(SQLite here, Postgres in CI).

The settings and the analysis are saved with the state in one conditional update; the
analysis is read under the write lock; only the plan the command names changes.
"""

import uuid
from typing import Any

import pytest
from fastapi.testclient import TestClient

from swp.api.app import create_app
from swp.app import plans
from swp.app.commands import run_command
from swp.domain.analysis import Analysis
from swp.domain.commands import (
    CommandResult,
    RunRecommendations,
    SetAnalysisSettings,
    SettingsChanged,
)
from swp.domain.errors import DomainError
from swp.domain.state import PlanState
from swp.store import plans as store_plans
from swp.store.plans import plan_for_update
from tests.app.test_apply_command import _command, _manual_body
from tests.app.test_create_plan import SAME_ORIGIN, _multipart
from tests.app.test_import_readers import _data_files
from tests.app.test_plan_summary import _row

DEFAULTS = {
    "fast_min_picks": 24,
    "medium_min_picks": 6,
    "slow_min_picks": 1,
    "pick_group_min_shared_jobs": 5,
}
LOCKED = "Reset the plan before you change the settings."
DEFAULT_COUNTS = {"fast": 6, "medium": 15, "slow": 3, "dead": 3}
FAST_30_COUNTS = {"fast": 2, "medium": 19, "slow": 3, "dead": 3}


def _answer_key_plan(client: TestClient, name: str = "Settings") -> str:
    created = client.post(
        "/api/plans",
        data={"name": name},
        files=_multipart(_data_files("answer-key", "csv")),
        headers=SAME_ORIGIN,
    )
    assert created.status_code == 201, created.text
    return created.json()["id"]


def _body(base_version: int = 1, command_id: uuid.UUID | None = None, **values: Any) -> dict:
    return {
        "type": "set_analysis_settings",
        "command_id": str(command_id or uuid.uuid4()),
        "base_version": base_version,
        **DEFAULTS,
        **values,
    }


def _simple(type_: str, base_version: int, **fields: Any) -> dict:
    return {
        "type": type_,
        "command_id": str(uuid.uuid4()),
        "base_version": base_version,
        **fields,
    }


def _summary(client: TestClient, plan_id: str) -> dict:
    response = client.get(f"/api/plans/{plan_id}")
    assert response.status_code == 200, response.text
    return response.json()


def _analysis(plan_id: str) -> Analysis:
    return plans.require(uuid.UUID(plan_id)).analysis


def _stored(plan_id: str) -> tuple[Any, ...]:
    """Everything a refused command must leave alone: the row's version and last edit, the
    analysis and the state."""
    plan = plans.require(uuid.UUID(plan_id))
    return (*_row(uuid.UUID(plan_id)), plan.analysis, plan.state)


def test_fr18_raising_the_fast_limit_is_saved_and_every_view_follows(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        before = _summary(client, plan_id)
        response = _command(client, plan_id, _body(fast_min_picks=30))
        summary = _summary(client, plan_id)
        parts = client.get(f"/api/plans/{plan_id}/parts").json()
        detail = client.get(f"/api/plans/{plan_id}/parts/2400").json()
        wall = client.get(f"/api/plans/{plan_id}/wall", params={"aisle": "A"}).json()
        groups = client.get(f"/api/plans/{plan_id}/pick-groups").json()

    assert (before["version"], before["settings_editable"]) == (1, True)
    assert before["class_counts"] == DEFAULT_COUNTS
    assert response.status_code == 200, response.text
    assert response.json() == {
        "version": 2,
        "events": [{"type": "settings_changed", "parts_reclassified": 4, "pick_groups": 10}],
    }
    assert summary["version"] == 2
    assert summary["settings"] == {"period_months": 12, **DEFAULTS, "fast_min_picks": 30}
    assert summary["settings_editable"] is True
    assert summary["class_counts"] == FAST_30_COUNTS
    assert (summary["period_start"], summary["period_end"]) == (
        before["period_start"],
        before["period_end"],
    )
    classes = {row["part"]: (row["picks"], row["movement_class"]) for row in parts["parts"]}
    assert parts["version"] == 2
    assert {part: value for part, value in classes.items() if 24 <= value[0] <= 29} == {
        "10240": (24, "medium"),
        "2400": (24, "medium"),
        "1200": (25, "medium"),
        "1008614-00": (26, "medium"),
    }
    assert classes["1100"] == (30, "fast")
    assert (detail["version"], detail["movement_class"]) == (2, "medium")
    assert detail["class_threshold"] == {"min_picks": 6, "max_picks": 29}
    assert wall["version"] == 2
    assert groups["version"] == 2
    assert _analysis(plan_id).settings.fast_min_picks == 30


def test_fr18_lowering_the_pick_group_minimum_makes_pairs_with_4_shared_jobs_pick_groups(
    empty_tables: str,
) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        before = client.get(f"/api/plans/{plan_id}/pick-groups").json()
        response = _command(client, plan_id, _body(pick_group_min_shared_jobs=4))
        after = client.get(f"/api/plans/{plan_id}/pick-groups").json()
        summary = _summary(client, plan_id)

    def pairs(view: dict) -> set[tuple[str, str, int]]:
        return {
            (row["part_a"]["part"], row["part_b"]["part"], row["shared_jobs"])
            for row in view["pick_groups"]
        }

    assert response.status_code == 200, response.text
    assert response.json()["events"] == [
        {"type": "settings_changed", "parts_reclassified": 0, "pick_groups": 11}
    ]
    assert (before["min_shared_jobs"], after["min_shared_jobs"]) == (5, 4)
    assert pairs(after) - pairs(before) == {("6100", "6200", 4)}
    assert pairs(before) <= pairs(after)
    steps = {step["key"]: step["count"] for step in summary["steps"]}
    assert steps["pick-groups"] == 11
    assert summary["class_counts"] == DEFAULT_COUNTS


def test_fr18_the_same_values_are_a_noop_without_a_new_version(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        before = _stored(plan_id)
        response = _command(client, plan_id, _body())

    assert response.status_code == 200, response.text
    assert response.json() == {"version": 1, "events": []}
    assert _stored(plan_id) == before
    assert plans.require(uuid.UUID(plan_id)).state.recent_commands == []


@pytest.mark.parametrize(
    ("values", "field", "message"),
    [
        (
            {"fast_min_picks": 6},
            "medium_min_picks",
            "The medium-moving limit must be lower than the fast-moving limit.",
        ),
        (
            {"medium_min_picks": 40},
            "medium_min_picks",
            "The medium-moving limit must be lower than the fast-moving limit.",
        ),
        (
            {"slow_min_picks": 6},
            "slow_min_picks",
            "The slow-moving limit must be lower than the medium-moving limit.",
        ),
    ],
)
def test_fr18_limits_out_of_order_are_refused_and_nothing_is_saved(
    empty_tables: str, values: dict[str, int], field: str, message: str
) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        before = _stored(plan_id)
        response = _command(client, plan_id, _body(**values))

    assert response.status_code == 422, response.text
    error = response.json()["error"]
    assert error["code"] == "validation_failed"
    assert error["message"] == message
    assert error["details"] == [{"field": field, "message": message}]
    assert _stored(plan_id) == before


@pytest.mark.parametrize("field", sorted(DEFAULTS))
@pytest.mark.parametrize("value", [None, "", 0, 2.5, "thirty", 1_000_001])
def test_fr18_a_value_that_is_not_a_whole_number_from_1_to_1_000_000_is_refused(
    empty_tables: str, field: str, value: Any
) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        before = _stored(plan_id)
        response = _command(client, plan_id, _body(**{field: value}))

    assert response.status_code == 422, response.text
    error = response.json()["error"]
    assert error["code"] == "validation_failed"
    assert [detail["field"] for detail in error["details"]] == [field]
    assert error["details"][0]["message"] == error["message"] != ""
    assert _stored(plan_id) == before


def test_fr18_one_million_is_saved(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        response = _command(client, plan_id, _body(fast_min_picks=1_000_000))
        summary = _summary(client, plan_id)

    assert response.status_code == 200, response.text
    assert summary["settings"]["fast_min_picks"] == 1_000_000
    assert summary["class_counts"] == {"fast": 0, "medium": 21, "slow": 3, "dead": 3}


def test_fr18_a_plan_with_a_run_is_refused_and_says_it_is_not_editable(
    empty_tables: str,
) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        mark = {"kind": "aisle", "aisle": "A"}
        assert _command(client, plan_id, _simple("set_best_mark", 1, mark=mark)).status_code == 200
        marked = _summary(client, plan_id)
        assert _command(client, plan_id, _simple("run", 2)).status_code == 200
        before = _stored(plan_id)
        response = _command(client, plan_id, _body(base_version=3, fast_min_picks=30))
        summary = _summary(client, plan_id)

    # A best-location mark is no work: the settings stay editable until the run.
    assert marked["settings_editable"] is True
    assert response.status_code == 409, response.text
    assert response.json()["error"] == {
        "code": "command_rejected",
        "message": LOCKED,
        "details": [],
    }
    assert summary["settings_editable"] is False
    assert summary["version"] == 3
    assert _stored(plan_id) == before


def test_fr18_steps_that_cancel_out_still_lock_the_settings(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        there = _manual_body("0100", "A-01-01-01", "C-01-03-02", 1)
        back = _manual_body("0100", "C-01-03-02", "A-01-01-01", 2)
        assert _command(client, plan_id, there).status_code == 200
        assert _command(client, plan_id, back).status_code == 200
        before = _stored(plan_id)
        response = _command(client, plan_id, _body(base_version=3, fast_min_picks=30))
        summary = _summary(client, plan_id)

    assert summary["move_count"] == 0
    assert len(plans.require(uuid.UUID(plan_id)).state.steps) == 2
    assert response.status_code == 409, response.text
    assert response.json()["error"]["code"] == "command_rejected"
    assert response.json()["error"]["message"] == LOCKED
    assert summary["settings_editable"] is False
    assert _stored(plan_id) == before


def test_fr18_reset_makes_the_settings_editable_again(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        mark = {"kind": "aisle", "aisle": "A"}
        for body in (
            _simple("set_best_mark", 1, mark=mark),
            _simple("run", 2),
            _manual_body("9300", "B-01-03-02", "C-01-01-01", 3),
        ):
            assert _command(client, plan_id, body).status_code == 200
        locked = _summary(client, plan_id)
        assert _command(client, plan_id, _simple("reset", 4)).status_code == 200
        reset = _summary(client, plan_id)
        response = _command(client, plan_id, _body(base_version=5, fast_min_picks=30))
        summary = _summary(client, plan_id)

    assert locked["settings_editable"] is False
    assert reset["settings_editable"] is True
    assert response.status_code == 200, response.text
    assert response.json()["version"] == 6
    assert summary["class_counts"] == FAST_30_COUNTS
    assert summary["best_locations"] == reset["best_locations"] > 0


def test_fr18_undoing_the_last_step_of_a_plan_without_a_run_makes_them_editable_again(
    empty_tables: str,
) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        moved = _command(client, plan_id, _manual_body("0100", "A-01-01-01", "C-01-03-02", 1))
        assert moved.status_code == 200, moved.text
        locked = _summary(client, plan_id)
        undone = _command(client, plan_id, _simple("undo", 2, expected_move_number=1))
        assert undone.status_code == 200, undone.text
        unlocked = _summary(client, plan_id)
        response = _command(client, plan_id, _body(base_version=3, fast_min_picks=30))

    assert locked["settings_editable"] is False
    assert unlocked["settings_editable"] is True
    assert response.status_code == 200, response.text
    assert response.json()["version"] == 4
    assert plans.require(uuid.UUID(plan_id)).state.next_move_number == 2


def test_fr18_another_plan_on_the_same_import_keeps_its_settings_and_analysis(
    empty_tables: str,
) -> None:
    with TestClient(create_app()) as client:
        plan_a = _answer_key_plan(client, "A")
        import_id = _summary(client, plan_a)["import_id"]
        reused = client.post(
            "/api/plans", data={"name": "B", "import_id": import_id}, headers=SAME_ORIGIN
        )
        assert reused.status_code == 201, reused.text
        plan_b = reused.json()["id"]
        before_b = _stored(plan_b)
        response = _command(client, plan_a, _body(fast_min_picks=30, pick_group_min_shared_jobs=4))
        summary_b = _summary(client, plan_b)
        # A plan made on this import afterwards starts from analysis.toml, not from plan A.
        later = client.post(
            "/api/plans", data={"name": "C", "import_id": import_id}, headers=SAME_ORIGIN
        )
        summary_c = _summary(client, later.json()["id"])

    assert response.status_code == 200, response.text
    assert _stored(plan_b) == before_b
    assert summary_b["settings"] == {"period_months": 12, **DEFAULTS}
    assert summary_b["class_counts"] == DEFAULT_COUNTS
    assert summary_c["settings"] == {"period_months": 12, **DEFAULTS}
    assert summary_c["class_counts"] == DEFAULT_COUNTS
    assert _analysis(plan_a).settings.fast_min_picks == 30
    assert plans.load_analysis_settings().model_dump() == {"period_months": 12, **DEFAULTS}


def test_fr18_the_same_command_id_twice_returns_the_stored_result_and_one_new_version(
    empty_tables: str,
) -> None:
    command_id = uuid.uuid4()
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        body = _body(command_id=command_id, fast_min_picks=30)
        first = _command(client, plan_id, body)
        after_first = _stored(plan_id)
        second = _command(client, plan_id, body)
        # A retry that the client rebuilt on the new version is still the same command.
        third = _command(client, plan_id, {**body, "base_version": 2})

    assert first.status_code == second.status_code == third.status_code == 200
    assert first.json() == second.json() == third.json()
    assert first.json()["version"] == 2
    assert _stored(plan_id) == after_first
    recent = plans.require(uuid.UUID(plan_id)).state.recent_commands
    assert [entry["command_id"] for entry in recent] == [str(command_id)]
    assert recent[0]["result"] == first.json()


def test_fr18_fr41_an_old_base_version_is_refused_with_plan_changed(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        mark = {"kind": "aisle", "aisle": "A"}
        assert _command(client, plan_id, _simple("set_best_mark", 1, mark=mark)).status_code == 200
        before = _stored(plan_id)
        response = _command(client, plan_id, _body(base_version=1, fast_min_picks=30))

    assert response.status_code == 409, response.text
    error = response.json()["error"]
    assert error["code"] == "plan_changed"
    assert error["details"][0]["current_version"] == 2
    assert _stored(plan_id) == before


def test_fr18_fr11_the_change_is_one_version_with_who_and_when(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
    created = _row(uuid.UUID(plan_id))
    later = created[2].replace(year=created[2].year + 1)
    command = SetAnalysisSettings(
        command_id=uuid.uuid4(), base_version=1, **{**DEFAULTS, "fast_min_picks": 30}
    )

    result = run_command(uuid.UUID(plan_id), command, now=later, user="Kari")

    assert result == CommandResult(
        version=2, events=[SettingsChanged(parts_reclassified=4, pick_groups=10)]
    )
    assert _row(uuid.UUID(plan_id)) == (2, "Kari", later)


def test_fr18_settings_and_analysis_are_saved_in_one_conditional_update(
    empty_tables: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
    before = _stored(plan_id)
    original = store_plans.PlanWriter.save_state
    saves: list[dict[str, Any]] = []

    def lose_once(self: store_plans.PlanWriter, *args: Any, **kwargs: Any) -> bool:
        saves.append(kwargs)
        if len(saves) == 1:
            return False
        return original(self, *args, **kwargs)

    monkeypatch.setattr(store_plans.PlanWriter, "save_state", lose_once)
    command = SetAnalysisSettings(
        command_id=uuid.uuid4(), base_version=1, **{**DEFAULTS, "fast_min_picks": 30}
    )

    result = run_command(uuid.UUID(plan_id), command)

    # The lost save wrote nothing; the retry saved the analysis with the state, once.
    assert len(saves) == 2
    assert all(isinstance(save["analysis"], Analysis) for save in saves)
    assert result.version == 2
    assert _row(uuid.UUID(plan_id))[0] == 2
    assert _analysis(plan_id) == saves[1]["analysis"] != before[3]
    assert len(plans.require(uuid.UUID(plan_id)).state.recent_commands) == 1


def test_fr18_a_save_on_a_changed_version_writes_no_analysis(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
    before = _stored(plan_id)
    changed = before[3].model_copy(
        update={"settings": before[3].settings.model_copy(update={"fast_min_picks": 30})}
    )

    with plan_for_update(uuid.UUID(plan_id)) as writer:
        assert writer is not None
        assert writer.plan.analysis == before[3]
        stale = store_plans.LockedPlan(
            id=writer.plan.id,
            version=writer.plan.version - 1,
            state=writer.plan.state,
            analysis=writer.plan.analysis,
            last_edited_by=writer.plan.last_edited_by,
            last_edited_at=writer.plan.last_edited_at,
        )
        writer.plan = stale
        saved = writer.save_state(
            PlanState.new(), analysis=changed, last_edited_by="x", last_edited_at=before[2]
        )

    assert saved is False
    assert _stored(plan_id) == before


def test_fr18_a_command_after_the_change_runs_on_the_new_analysis(empty_tables: str) -> None:
    # The analysis is read under the write lock: the run that follows the change sees the
    # classes the change saved, never the ones the plan was created with (rule 1 moves
    # fast-moving parts; with the limit at 30 only 1100 and 5000 are fast-moving).
    with TestClient(create_app()) as client:
        plan_id = _answer_key_plan(client)
        mark = {"kind": "aisle", "aisle": "A"}
        assert _command(client, plan_id, _simple("set_best_mark", 1, mark=mark)).status_code == 200
        assert (
            _command(client, plan_id, _body(base_version=2, fast_min_picks=30)).status_code == 200
        )
    run = RunRecommendations(command_id=uuid.uuid4(), base_version=3)

    result = run_command(uuid.UUID(plan_id), run)

    latest = plans.require(uuid.UUID(plan_id)).state.runs[-1]
    rule_1 = {rec.part for rec in latest.recommendations if rec.rule == "rule_1"} | {
        entry.part for entry in latest.no_space if entry.rule == "rule_1"
    }
    assert result.version == 4
    assert rule_1 <= {"1100", "5000"}
    with pytest.raises(DomainError) as refused:
        run_command(
            uuid.UUID(plan_id),
            SetAnalysisSettings(command_id=uuid.uuid4(), base_version=4, **DEFAULTS),
        )
    assert refused.value.code == "command_rejected"
