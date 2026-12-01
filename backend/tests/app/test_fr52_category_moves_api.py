"""FR-52 category moves over the API on SQLite and (CI) Postgres: the read-only list and the two
commands that make the moves and take them back."""

import uuid
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from swp.api.app import create_app
from swp.app import categories, plans
from swp.app.imports import UploadedFile, read_import
from swp.config import get_settings
from swp.store.plans import get_plan
from tests.app.test_apply_command import _answer_key_after_run, _command
from tests.app.test_create_plan import NOW, SAME_ORIGIN
from tests.app.test_import_readers import TX_CSV
from tests.app.test_plan_summary import _row
from tests.app.test_undo_api import _undo_body

LOC_CSV = (
    b"Location,Walk Path,Aisle,Level\n"
    b"A-01,0,A,1\nA-02,1,A,2\nB-01,2,B,1\nB-02,3,B,2\nB-03,4,B,3\nC-01,5,C,1\n"
)
INV_CSV = (
    b"Part,Part Description,Quantity,Location\n"
    b"P1,Gear oil,3,A-01\nP2,Engine oil,2,A-02\nP3,Bolt,1,B-01\n"
)
MOVES = [("P1", "A-01", "B-02"), ("P2", "A-02", "B-03")]


@pytest.fixture
def client(without_starter_categories: str) -> Iterator[TestClient]:
    with TestClient(create_app()) as test_client:
        yield test_client


def _plan() -> str:
    """Oils (P1, P2) stand in the Filters aisle A; aisle B is for Oils and has two free
    locations."""
    files = {
        "locations": UploadedFile("Locations.csv", LOC_CSV),
        "inventory": UploadedFile("Inventory.csv", INV_CSV),
        "transactions": UploadedFile("transactions.csv", TX_CSV),
    }
    plan_id = str(plans.create("Plan", read_import(files), now=NOW).id)
    categories.create_rule("oil", "Oils", now=NOW)
    categories.set_aisle_categories("A", ["Filters"])
    categories.set_aisle_categories("B", ["Oils"])
    return plan_id


def _get(client: TestClient, plan_id: str, view: str) -> dict[str, Any]:
    response = client.get(f"/api/plans/{plan_id}/{view}")
    assert response.status_code == 200, response.text
    return response.json()


def _move_count(client: TestClient, plan_id: str) -> int:
    response = client.get(f"/api/plans/{plan_id}")
    assert response.status_code == 200, response.text
    return response.json()["move_count"]


def _listed(view: dict[str, Any]) -> list[tuple[str, str, str]]:
    return [
        (row["part"], row["from_location"]["code"], row["to_location"]["code"])
        for row in view["moves"]
    ]


def _body(type_: str, moves: list[tuple[str, str, str]], base_version: int) -> dict[str, Any]:
    return {
        "type": type_,
        "command_id": str(uuid.uuid4()),
        "base_version": base_version,
        "moves": [{"part": part, "from": frm, "to": to} for part, frm, to in moves],
    }


def _error(response: Any) -> dict[str, Any]:
    body = response.json()
    assert set(body) == {"error"}
    return body["error"]


def test_fr52_category_moves_lists_a_move_per_part_of_the_check(client: TestClient) -> None:
    plan_id = _plan()
    before = _row(uuid.UUID(plan_id))

    first = _get(client, plan_id, "category-moves")
    second = _get(client, plan_id, "category-moves")

    assert first == {
        "version": 1,
        "moves": [
            {
                "part": "P1",
                "description": "Gear oil",
                "category": "Oils",
                "from_location": {
                    "code": "A-01",
                    "aisle": "A",
                    "level": "1",
                    "section": None,
                    "position": None,
                    "is_best": False,
                },
                "to_location": {
                    "code": "B-02",
                    "aisle": "B",
                    "level": "2",
                    "section": None,
                    "position": None,
                    "is_best": False,
                },
                "to_aisle_categories": ["Oils"],
                "waits_for": [],
            },
            {
                "part": "P2",
                "description": "Engine oil",
                "category": "Oils",
                "from_location": {
                    "code": "A-02",
                    "aisle": "A",
                    "level": "2",
                    "section": None,
                    "position": None,
                    "is_best": False,
                },
                "to_location": {
                    "code": "B-03",
                    "aisle": "B",
                    "level": "3",
                    "section": None,
                    "position": None,
                    "is_best": False,
                },
                "to_aisle_categories": ["Oils"],
                "waits_for": [],
            },
        ],
        "stays": [],
    }
    assert second == first
    # Read-only: the plan's version and last edit are unchanged.
    assert _row(uuid.UUID(plan_id)) == before


def test_fr52_a_part_that_cannot_move_is_listed_with_its_cause(client: TestClient) -> None:
    plan_id = _plan()
    marked = _command(
        client,
        plan_id,
        {
            "type": "set_best_mark",
            "command_id": str(uuid.uuid4()),
            "base_version": 1,
            "mark": {"kind": "location", "location": "B-02"},
        },
    )
    assert marked.status_code == 200, marked.text

    view = _get(client, plan_id, "category-moves")

    # The best location B-02 is passed over, so only B-03 is left: for P1, first in the check.
    assert _listed(view) == [("P1", "A-01", "B-03")]
    assert [(row["part"], row["cause"], row["aisles"]) for row in view["stays"]] == [
        ("P2", "no_space", ["B"])
    ]
    assert view["stays"][0]["current_location"]["code"] == "A-02"


def test_fr52_move_to_categories_over_http_is_one_version(client: TestClient) -> None:
    plan_id = _plan()
    assert _listed(_get(client, plan_id, "category-moves")) == MOVES

    moved = _command(client, plan_id, _body("move_to_categories", MOVES, 1))

    assert moved.status_code == 200, moved.text
    assert moved.json() == {
        "version": 2,
        "events": [{"type": "category_moves_done", "count": 2, "last_move_number": 2, "round": 0}],
    }
    stored = get_plan(uuid.UUID(plan_id))
    assert stored is not None
    assert stored.version == 2
    assert [(s.part, s.from_location, s.to_location, s.rule) for s in stored.state.steps] == [
        ("P1", "A-01", "B-02", "manual"),
        ("P2", "A-02", "B-03", "manual"),
    ]
    assert _get(client, plan_id, "category-check")["rows"] == []
    assert _get(client, plan_id, "category-moves") == {"version": 2, "moves": [], "stays": []}
    assert _move_count(client, plan_id) == 2


def _full_plan() -> str:
    """Two oils stand in the Filters aisle A and a filter in the Oils aisle B; no location is
    empty."""
    files = {
        "locations": UploadedFile(
            "Locations.csv", b"Location,Walk Path,Aisle,Level\nA-01,0,A,1\nA-02,1,A,2\nB-01,2,B,1\n"
        ),
        "inventory": UploadedFile(
            "Inventory.csv",
            b"Part,Part Description,Quantity,Location\n"
            b"P1,Gear oil,3,A-01\nP2,Engine oil,2,A-02\nP3,Air filter,1,B-01\n",
        ),
        "transactions": UploadedFile("transactions.csv", TX_CSV),
    }
    plan_id = str(plans.create("Full", read_import(files), now=NOW).id)
    categories.create_rule("oil", "Oils", now=NOW)
    categories.create_rule("filter", "Filters", now=NOW)
    categories.set_aisle_categories("A", ["Filters"])
    categories.set_aisle_categories("B", ["Oils"])
    return plan_id


def test_fr52_parts_in_full_aisles_change_places_over_http(client: TestClient) -> None:
    plan_id = _full_plan()

    view = _get(client, plan_id, "category-moves")

    swap = [("P1", "A-01", "B-01"), ("P3", "B-01", "A-01")]
    assert _listed(view) == swap
    assert [row["waits_for"] for row in view["moves"]] == [["P3"], ["P1"]]
    assert [(row["part"], row["cause"]) for row in view["stays"]] == [("P2", "no_space")]
    # One of the two alone would leave two parts in one location.
    alone = _command(client, plan_id, _body("move_to_categories", swap[:1], 1))
    assert alone.status_code == 409
    assert _error(alone)["message"] == "B-01 is no longer empty. Make the list again."

    moved = _command(client, plan_id, _body("move_to_categories", swap, 1))

    assert moved.status_code == 200, moved.text
    assert moved.json() == {
        "version": 2,
        "events": [{"type": "category_moves_done", "count": 2, "last_move_number": 2, "round": 0}],
    }
    assert [row["part"] for row in _get(client, plan_id, "category-check")["rows"]] == ["P2"]
    again = _get(client, plan_id, "category-moves")
    assert again["moves"] == []
    assert [(row["part"], row["cause"]) for row in again["stays"]] == [("P2", "no_space")]
    locations = {
        row["location"]["code"]: [part["part"] for part in row["contents"]]
        for row in _get(client, plan_id, "locations")["locations"]
    }
    assert locations == {"A-01": ["P3"], "A-02": ["P2"], "B-01": ["P1"]}

    back = _command(client, plan_id, _body("cancel_category_moves", swap, 2))

    assert back.status_code == 200, back.text
    assert _move_count(client, plan_id) == 0
    assert _listed(_get(client, plan_id, "category-moves")) == swap


def test_fr52_a_repeated_command_id_returns_the_stored_result(client: TestClient) -> None:
    plan_id = _plan()
    body = _body("move_to_categories", MOVES[:1], 1)

    first = _command(client, plan_id, body)
    again = _command(client, plan_id, body)

    assert first.status_code == 200, first.text
    assert again.status_code == 200, again.text
    assert again.json() == first.json()
    stored = get_plan(uuid.UUID(plan_id))
    assert stored is not None
    assert len(stored.state.steps) == 1


def test_fr52_fr34_cancel_category_moves_over_http_takes_them_back(client: TestClient) -> None:
    plan_id = _plan()
    moved = _command(client, plan_id, _body("move_to_categories", MOVES, 1))
    assert moved.status_code == 200, moved.text

    cancelled = _command(client, plan_id, _body("cancel_category_moves", MOVES, 2))

    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json() == {
        "version": 3,
        "events": [
            {"type": "category_moves_cancelled", "count": 2, "last_move_number": 4, "round": 0}
        ],
    }
    assert _move_count(client, plan_id) == 0
    assert _listed(_get(client, plan_id, "category-moves")) == MOVES
    assert [row["part"] for row in _get(client, plan_id, "category-check")["rows"]] == ["P1", "P2"]


def test_fr52_fr35_undo_takes_back_the_last_category_move(client: TestClient) -> None:
    plan_id = _plan()
    moved = _command(client, plan_id, _body("move_to_categories", MOVES, 1))
    assert moved.status_code == 200, moved.text

    undone = _command(client, plan_id, _undo_body(2, 2))

    assert undone.status_code == 200, undone.text
    # P1 stays moved; P2 is back in A-02 and gets B-03 suggested again.
    assert _listed(_get(client, plan_id, "category-moves")) == [("P2", "A-02", "B-03")]


def test_fr52_a_move_that_breaks_a_rule_is_rejected(client: TestClient) -> None:
    plan_id = _plan()
    # Aisle B stops being an Oils aisle after the list was read.
    categories.set_aisle_categories("B", ["Filters"])
    before = _row(uuid.UUID(plan_id))

    response = _command(client, plan_id, _body("move_to_categories", MOVES, 1))

    assert response.status_code == 409
    error = _error(response)
    assert error["code"] == "command_rejected"
    assert error["message"] == "Aisle B is not meant for Oils. Make the list again."
    assert _row(uuid.UUID(plan_id)) == before


def test_fr52_cancel_of_a_move_not_in_the_plan_is_rejected(client: TestClient) -> None:
    plan_id = _plan()
    before = _row(uuid.UUID(plan_id))

    response = _command(client, plan_id, _body("cancel_category_moves", MOVES[:1], 1))

    assert response.status_code == 409
    error = _error(response)
    assert error["code"] == "command_rejected"
    assert error["message"] == "The move of P1 from A-01 to B-02 is no longer in the plan."
    assert _row(uuid.UUID(plan_id)) == before


def test_fr52_fr29_a_category_move_outdates_the_parts_open_recommendation(
    client: TestClient,
) -> None:
    plan_id, _rec_id = _answer_key_after_run(client)  # aisle A best, run 1 done (version 3)
    stored = get_plan(uuid.UUID(plan_id))
    assert stored is not None
    recommendation = stored.state.runs[-1].recommendations[0]
    locations = stored.imported.data.locations
    from_aisle = locations[recommendation.from_location].aisle
    rows = _get(client, plan_id, "locations")["locations"]
    free = next(
        row["location"]
        for row in rows
        if not row["occupied"] and row["location"]["aisle"] not in ("A", from_aisle)
    )
    categories.create_rule(stored.imported.data.parts[recommendation.part], "Checked", now=NOW)
    categories.set_aisle_categories(from_aisle, ["Other"])
    categories.set_aisle_categories(free["aisle"], ["Checked"])
    [move] = [
        row
        for row in _get(client, plan_id, "category-moves")["moves"]
        if row["part"] == recommendation.part
    ]
    assert move["from_location"]["code"] == recommendation.from_location
    assert move["to_location"]["aisle"] == free["aisle"]
    assert move["to_location"]["is_best"] is False

    moved = _command(
        client,
        plan_id,
        _body(
            "move_to_categories",
            [(move["part"], move["from_location"]["code"], move["to_location"]["code"])],
            3,
        ),
    )

    assert moved.status_code == 200, moved.text
    events = moved.json()["events"]
    assert events[0] == {
        "type": "category_moves_done",
        "count": 1,
        "last_move_number": 1,
        "round": 1,
    }
    assert {"type": "recommendations_outdated", "count": 1, "cause": "moved", "round": 1} in events
    view = _get(client, plan_id, "recommendations")
    [row] = [r for r in view["recommendations"] if r["id"] == recommendation.id]
    assert row["status"] == "outdated"


@pytest.mark.parametrize("plan_id", [str(uuid.uuid4()), "abc"], ids=["unknown", "malformed"])
def test_fr52_unknown_plan(client: TestClient, plan_id: str) -> None:
    response = client.get(f"/api/plans/{plan_id}/category-moves")

    assert response.status_code == 404
    assert _error(response)["code"] == "plan_not_found"


def test_fr52_login_required_when_auth_on(
    without_starter_categories: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    plan_id = _plan()
    monkeypatch.setenv("FEATURE_AUTH", "true")
    get_settings.cache_clear()

    with TestClient(create_app()) as client:
        response = client.get(f"/api/plans/{plan_id}/category-moves", headers=SAME_ORIGIN)

    assert response.status_code == 401
    assert _error(response)["code"] == "unauthenticated"
