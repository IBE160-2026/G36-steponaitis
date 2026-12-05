"""NFR-8 on `data/sample/` in one place: import < 10 s, a run < 5 s, one command plus the plan
views < 1 s in total.

Measured over HTTP with the TestClient (SQLite here, Postgres in CI). The scattered NFR-8
checks next to each endpoint stay; this file is the milestone 1 gate's single timing check.

The command-plus-views check has the least room (about 0.35 s on SQLite and 0.5 s on Postgres on
a laptop), so it measures the action up to ACTION_ATTEMPTS times and the fastest counts: other
work on the machine only ever adds time, while a real slowdown is slow every time.

NFR-8 is stated for a typical laptop, and there the budget is 1 s. A shared CI machine is not
one: it runs the same action two to three times slower, and it can be that slow for a whole test
(2026-12-02: all five attempts took 1.14-1.39 s on Postgres in CI, on a commit that changed no
backend code, while a laptop took 0.35 s). So where the `CI` environment variable is set, the
action budget is CI_ACTION_FACTOR times as long. It still fails a real slowdown: an action that
takes 1 s on a laptop takes well over 2 s there.
"""

import os
import time
import uuid
from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from swp.api.app import create_app
from swp.app import plans
from tests.app.max_size import NOW, full_max_size_import
from tests.app.test_create_plan import SAME_ORIGIN, _multipart
from tests.app.test_import_readers import _data_files

IMPORT_BUDGET_S = 10.0
RUN_BUDGET_S = 5.0
ACTION_BUDGET_S = 1.0
ACTION_ATTEMPTS = 5
CI_ACTION_FACTOR = 2.0
MAX_SIZE_APPLY_ALL_BUDGET_S = 3.0
VIEWS = ["", "/parts", "/locations", "/pick-groups", "/recommendations", "/before-after"]
VIEW_LIMIT_BYTES = 4_000_000


@pytest.fixture
def client(empty_tables: str) -> Iterator[TestClient]:
    with TestClient(create_app()) as test_client:
        yield test_client


def _timed(call: Callable[[], Any]) -> tuple[Any, float]:
    start = time.perf_counter()
    response = call()
    return response, time.perf_counter() - start


def _create(client: TestClient) -> Any:
    return client.post(
        "/api/plans",
        data={"name": "NFR-8"},
        files=_multipart(_data_files("sample", "xlsx")),
        headers=SAME_ORIGIN,
    )


def _command(client: TestClient, plan_id: str, body: dict[str, Any]) -> Any:
    response = client.post(
        f"/api/plans/{plan_id}/commands",
        json={"command_id": str(uuid.uuid4()), **body},
        headers=SAME_ORIGIN,
    )
    assert response.status_code == 200, response.text
    return response


def _sample_plan_with_marks(client: TestClient) -> str:
    """The sample plan with aisle A and level 1 marked best (the README demo)."""
    created = _create(client)
    assert created.status_code == 201, created.text
    plan_id: str = created.json()["id"]
    marks = [{"kind": "aisle", "aisle": "A"}, {"kind": "level", "level": "1"}]
    for version, mark in enumerate(marks, start=1):
        _command(client, plan_id, {"type": "set_best_mark", "base_version": version, "mark": mark})
    return plan_id


def test_nfr8_import_under_10_s(client: TestClient) -> None:
    response, elapsed = _timed(lambda: _create(client))

    assert response.status_code == 201, response.text
    assert elapsed < IMPORT_BUDGET_S, f"import plus analysis took {elapsed:.2f} s"


def test_nfr8_run_under_5_s(client: TestClient) -> None:
    plan_id = _sample_plan_with_marks(client)

    response, elapsed = _timed(
        lambda: _command(client, plan_id, {"type": "run", "base_version": 3})
    )

    assert response.json()["events"][0]["type"] == "run_done"
    assert elapsed < RUN_BUDGET_S, f"run took {elapsed:.2f} s"


def _first_open(client: TestClient, plan_id: str) -> dict[str, Any]:
    recs = client.get(f"/api/plans/{plan_id}/recommendations").json()["recommendations"]
    rec = next((r for r in recs if r["status"] == "open"), None)
    assert rec is not None, "the sample run left no open recommendation to apply"
    return dict(rec)


def _timed_action(client: TestClient, plan_id: str, base_version: int) -> dict[str, float]:
    """One action as the planner makes it: apply the first open recommendation, then read every
    plan view. Returns the seconds of each request."""
    rec = _first_open(client, plan_id)
    body = {"type": "apply", "base_version": base_version, "recommendation_id": rec["id"]}
    timings: dict[str, float] = {}
    response, timings["apply"] = _timed(lambda: _command(client, plan_id, body))
    assert response.json()["version"] == base_version + 1
    for view in VIEWS:
        url = f"/api/plans/{plan_id}{view}"
        response, timings[view or "/"] = _timed(lambda url=url: client.get(url))
        assert response.status_code == 200, f"{url}: {response.text}"
    return timings


def _action_budget() -> float:
    """The action's budget in seconds: NFR-8's 1 s, and CI_ACTION_FACTOR times that on a CI
    machine (see the module docstring)."""
    on_ci = os.environ.get("CI", "").lower() not in ("", "0", "false")
    return ACTION_BUDGET_S * (CI_ACTION_FACTOR if on_ci else 1.0)


def test_nfr8_action_budget_is_1_s_and_doubled_only_on_ci(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("CI", raising=False)
    assert _action_budget() == 1.0
    for unset in ("", "0", "false"):
        monkeypatch.setenv("CI", unset)
        assert _action_budget() == 1.0
    for ci in ("true", "1"):
        monkeypatch.setenv("CI", ci)
        assert _action_budget() == 2.0


def test_nfr8_command_plus_views_under_1_s(client: TestClient) -> None:
    budget = _action_budget()
    plan_id = _sample_plan_with_marks(client)
    _command(client, plan_id, {"type": "run", "base_version": 3})

    # The fastest of up to ACTION_ATTEMPTS actions counts (see the module docstring); each
    # attempt is a new apply on the version the one before left, and the first one within the
    # budget ends the measuring.
    attempts: list[dict[str, float]] = []
    for attempt in range(ACTION_ATTEMPTS):
        attempts.append(_timed_action(client, plan_id, base_version=4 + attempt))
        if sum(attempts[-1].values()) < budget:
            break

    fastest = min(attempts, key=lambda timings: sum(timings.values()))
    slow = {name: f"{seconds:.2f} s" for name, seconds in fastest.items()}
    totals = [f"{sum(timings.values()):.2f} s" for timings in attempts]
    assert sum(fastest.values()) < budget, (
        f"every one of {len(attempts)} attempts took {budget:.0f} s or more "
        f"({', '.join(totals)}); the fastest: {slow}"
    )


def test_nfr8_fr24_apply_all_with_closer_and_fill_moves_within_budget(client: TestClient) -> None:
    """Apply all of rounds 1 and 2 on the README demo marks: runs that hold every kind of
    rule 1 move (into best, closer to column 1, fill). Apply all revalidates every open
    recommendation after each step, so its time grows with the run's recommendations."""
    budget = _action_budget()
    plan_id = _sample_plan_with_marks(client)
    version = 3
    for round_ in (1, 2):
        _command(client, plan_id, {"type": "run", "base_version": version})
        rows = client.get(f"/api/plans/{plan_id}/recommendations").json()["recommendations"]
        purposes = {row["reason"]["purpose"] for row in rows if row["rule"] == "rule_1"}
        assert {"closer_to_column_1", "fills_empty_best"} <= purposes, (round_, purposes)

        response, elapsed = _timed(
            lambda version=version: _command(
                client, plan_id, {"type": "apply_all", "base_version": version + 1}
            )
        )

        applied = response.json()["events"][0]["applied"]
        assert len(applied) > 200, f"round {round_}: {len(applied)} applied"
        assert elapsed < budget, f"round {round_}: apply all of {len(applied)} took {elapsed:.2f} s"
        version += 2


def test_nfr8_fr30_apply_all_on_the_largest_import_under_3_s(client: TestClient) -> None:
    """Apply all of a 400-recommendation run on an import of the largest size (25,000
    locations, aisle F best) takes under MAX_SIZE_APPLY_ALL_BUDGET_S on a laptop. NFR-8's 1 s
    is stated for the demo data and is not promised here; this holds the fold to following
    the stock step by step (7.5 s when every step read the whole inventory again)."""
    budget = MAX_SIZE_APPLY_ALL_BUDGET_S * _action_budget() / ACTION_BUDGET_S
    created = plans.create("Max", full_max_size_import(), now=NOW)
    plan_id = str(created.id)
    mark = {"kind": "aisle", "aisle": "F"}
    _command(client, plan_id, {"type": "set_best_mark", "base_version": 1, "mark": mark})
    run = _command(client, plan_id, {"type": "run", "base_version": 2})
    assert run.json()["events"][0]["recommendations"] == 400

    response, elapsed = _timed(
        lambda: _command(client, plan_id, {"type": "apply_all", "base_version": 3})
    )

    done = response.json()["events"][0]
    assert (len(done["applied"]), done["skipped"]) == (400, [])
    assert elapsed < budget, f"apply all of 400 on 25,000 locations took {elapsed:.2f} s"


def test_ad18_nfr8_max_size_plan_views_under_4_mb(client: TestClient) -> None:
    """Every file at MAX_ROWS_PER_FILE rows, best marks, a run and one apply: each plan view
    response body stays under 4 MB as sent (AD-18). The API gzips its responses; plain JSON,
    the parts and locations views of this import are 6-8 MB."""
    imported = full_max_size_import()
    created = plans.create("Max", imported, now=NOW)
    plan_id = str(created.id)
    marks = [{"kind": "aisle", "aisle": "A"}, {"kind": "level", "level": "1"}]
    for version, mark in enumerate(marks, start=1):
        _command(client, plan_id, {"type": "set_best_mark", "base_version": version, "mark": mark})
    run = _command(client, plan_id, {"type": "run", "base_version": len(marks) + 1})
    assert run.json()["events"][0]["type"] == "run_done"
    # One applied recommendation, so the move list and before/after are not empty.
    recs = client.get(f"/api/plans/{plan_id}/recommendations").json()["recommendations"]
    rec = next((r for r in recs if r["status"] == "open"), None)
    assert rec is not None, "the max-size run gave no open recommendation to apply"
    apply = {"type": "apply", "base_version": len(marks) + 2, "recommendation_id": rec["id"]}
    _command(client, plan_id, apply)

    aisles = sorted({location.aisle for location in imported.data.locations.values()})
    urls = [
        f"/api/plans/{plan_id}{view}" for view in [*VIEWS, "/move-list", "/warehouse", "/labels"]
    ]
    urls += [f"/api/plans/{plan_id}/wall?aisle={aisle}" for aisle in aisles]
    urls.append(f"/api/imports/{created.import_id}/layout")
    sizes: dict[str, int] = {}
    for url in urls:
        response = client.get(url, headers={"Accept-Encoding": "gzip"})
        assert response.status_code == 200, f"{url}: {response.text}"
        sizes[url] = response.num_bytes_downloaded

    too_big = {url: size for url, size in sizes.items() if size >= VIEW_LIMIT_BYTES}
    assert not too_big, f"views at or over 4 MB (bytes): {too_big}"
