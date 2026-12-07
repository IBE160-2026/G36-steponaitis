"""FR-30/AD-3/AD-6/NFR-8: the `apply_all` command over HTTP (SQLite here, Postgres in CI)."""

import time
import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi.testclient import TestClient

from swp.api.app import create_app
from tests.app.test_apply_command import (
    _answer_key_after_run,
    _command,
    _manual_body,
    _state,
)
from tests.app.test_parts_api import _sample_plan
from tests.app.test_plan_summary import _create, _row
from tests.app.test_reopen import _raw_state, _write_state

CREATED = datetime(2026, 11, 22, 9, 0, tzinfo=UTC)


def _apply_all_body(base_version: int, command_id: uuid.UUID | None = None) -> dict[str, Any]:
    return {
        "type": "apply_all",
        "command_id": str(command_id or uuid.uuid4()),
        "base_version": base_version,
    }


def test_fr30_apply_all_over_http(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id, _ = _answer_key_after_run(client)
        base = f"/api/plans/{plan_id}"
        summary_before = client.get(base).json()

        response = _command(client, plan_id, _apply_all_body(3))

        summary = client.get(base).json()
        view = client.get(f"{base}/recommendations").json()

    assert response.status_code == 200, response.text
    assert response.json() == {
        "version": 4,
        "events": [{"type": "apply_all_done", "applied": [1, 2, 3, 4, 5, 6, 7, 8], "skipped": []}],
    }
    assert _row(uuid.UUID(plan_id))[0] == summary["version"] == view["version"] == 4
    assert summary_before["apply_all_count"] == 8
    assert summary["apply_all_count"] == 0
    checked = {s["key"]: s["checked"] for s in summary["steps"]}
    assert (
        {s["key"]: s["checked"] for s in summary_before["steps"]}["recommendations"],
        checked["recommendations"],
    ) == (False, True)
    rows = view["recommendations"]
    assert [r["status"] for r in rows] == ["applied"] * 8
    assert [r["applied"] for r in rows] == [
        {"move_number": n, "round": 1, "to_location": r["to_location"], "to_best": r["to_best"]}
        for n, r in enumerate(rows, start=1)
    ]
    state = _state(plan_id)
    assert [s.recommendation_id for s in state.steps] == [r["id"] for r in rows]
    assert {s.round for s in state.steps} == {1}


def test_fr30_corrupt_outdated_row_loads_open_and_applies(empty_tables: str) -> None:
    """Retro item 42 (L4): a stored row with `status="outdated"` and `outdated=None` opens
    (no 500), shows open, and Apply all applies it."""
    with TestClient(create_app()) as client:
        plan_id, rec_1 = _answer_key_after_run(client)
        doc = _raw_state(plan_id)
        doc["runs"][0]["recommendations"][0].update(status="outdated", outdated=None)
        _write_state(plan_id, doc)

        view = client.get(f"/api/plans/{plan_id}/recommendations")
        summary = client.get(f"/api/plans/{plan_id}")
        response = _command(client, plan_id, _apply_all_body(3))

    assert view.status_code == 200, view.text
    assert summary.status_code == 200, summary.text
    assert view.json()["recommendations"][0]["status"] == "open"
    assert summary.json()["apply_all_count"] == 8
    assert response.status_code == 200, response.text
    assert response.json()["events"] == [
        {"type": "apply_all_done", "applied": [1, 2, 3, 4, 5, 6, 7, 8], "skipped": []}
    ]
    assert rec_1 in {s.recommendation_id for s in _state(plan_id).steps}


def test_fr30_apply_all_saves_its_revalidate_when_nothing_applies(empty_tables: str) -> None:
    """Retro item 42: a repaired corrupt row (stored open, its cause holds) is the only
    counted row. Apply all applies nothing, but saves it outdated, so the next press is a
    no-op and the page no longer lists it as Open."""
    with TestClient(create_app()) as client:
        plan_id, _ = _answer_key_after_run(client)
        moved = _command(client, plan_id, _manual_body("9100", "D-01-02-02", "A-01-01-03", 3))
        assert moved.status_code == 200, moved.text
        doc = _raw_state(plan_id)
        recs = doc["runs"][0]["recommendations"]
        assert recs[0]["status"] == "outdated"
        recs[0].update(outdated=None)  # corrupt: loads open
        doc["keep_marks"] = [rec["part"] for rec in recs[1:]]
        _write_state(plan_id, doc)

        response = _command(client, plan_id, _apply_all_body(4))
        again = _command(client, plan_id, _apply_all_body(5))
        view = client.get(f"/api/plans/{plan_id}/recommendations").json()

    assert response.status_code == 200, response.text
    assert response.json() == {
        "version": 5,
        "events": [{"type": "recommendations_outdated", "count": 1, "cause": "filled", "round": 1}],
    }
    assert again.json() == {"version": 5, "events": []}
    assert view["recommendations"][0]["status"] == "outdated"
    assert not _state(plan_id).steps[1:]  # only the manual move


def test_ad6_repeated_apply_all_returns_stored_result(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id, _ = _answer_key_after_run(client)
        body = _apply_all_body(3)
        first = _command(client, plan_id, body)
        second = _command(client, plan_id, body)

    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text
    assert second.json() == first.json()
    assert _row(uuid.UUID(plan_id))[0] == 4
    assert len(_state(plan_id).steps) == 8


def test_fr30_apply_all_without_run_is_noop_over_http(empty_tables: str) -> None:
    plan_id = _create("No run", CREATED)
    before = _row(plan_id)
    with TestClient(create_app()) as client:
        response = _command(client, str(plan_id), _apply_all_body(1))
        summary = client.get(f"/api/plans/{plan_id}").json()

    assert response.status_code == 200, response.text
    assert response.json() == {"version": 1, "events": []}
    assert _row(plan_id) == before
    assert summary["apply_all_count"] == 0
    assert {s["key"]: s["checked"] for s in summary["steps"]}["recommendations"] is False


def test_fr30_apply_all_twice_second_is_noop_over_http(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id, _ = _answer_key_after_run(client)
        assert _command(client, plan_id, _apply_all_body(3)).status_code == 200
        before = _row(uuid.UUID(plan_id))
        again = _command(client, plan_id, _apply_all_body(4))

    assert again.status_code == 200, again.text
    assert again.json() == {"version": 4, "events": []}
    assert _row(uuid.UUID(plan_id)) == before


def test_nfr8_apply_all_on_sample_within_budget(empty_tables: str) -> None:
    with TestClient(create_app()) as client:
        plan_id = _sample_plan(client)
        marked = _command(
            client,
            plan_id,
            {
                "type": "set_best_mark",
                "command_id": str(uuid.uuid4()),
                "base_version": 1,
                "mark": {"kind": "aisle", "aisle": "A"},
            },
        )
        assert marked.status_code == 200, marked.text
        ran = _command(
            client, plan_id, {"type": "run", "command_id": str(uuid.uuid4()), "base_version": 2}
        )
        assert ran.status_code == 200, ran.text
        count = client.get(f"/api/plans/{plan_id}").json()["apply_all_count"]
        start = time.perf_counter()
        response = _command(client, plan_id, _apply_all_body(3))
        elapsed = time.perf_counter() - start
        summary = client.get(f"/api/plans/{plan_id}").json()

    assert response.status_code == 200, response.text
    event = response.json()["events"][0]
    assert event["type"] == "apply_all_done"
    assert count > 1
    assert len(event["applied"]) == count
    assert response.json()["version"] == 4
    assert summary["apply_all_count"] == 0
    assert elapsed < 1.0, f"{elapsed:.2f} s"
