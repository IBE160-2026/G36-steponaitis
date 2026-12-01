"""FR-52: `category_plan.plan_moves`, the plan behind one list of category moves (domain only)."""

import itertools
import random
import time
from collections.abc import Mapping, Sequence

from swp.domain.category_plan import Candidate, PlannedMove, plan_moves

Shelves = dict[str, list[str]]
Occupants = dict[str, set[str]]


def _triples(moves: Sequence[PlannedMove]) -> list[tuple[str, str, str]]:
    return [(move.part, move.from_location, move.to_location) for move in moves]


def _after(occupants: Mapping[str, set[str]], moves: Sequence[PlannedMove]) -> Occupants:
    held = {code: set(parts) for code, parts in occupants.items()}
    for move in moves:
        held[move.from_location].discard(move.part)
    for move in moves:
        held.setdefault(move.to_location, set()).add(move.part)
    return held


def _check_plan(
    candidates: Sequence[Candidate],
    shelves: Shelves,
    occupants: Occupants,
    moves: Sequence[PlannedMove],
) -> Occupants:
    """Assert the rules of a plan and return the stock after it: a part moves once, from its
    location to a fillable location of one of its target aisles, and every to-location holds
    only the part moved in."""
    by_part = {candidate.part: candidate for candidate in candidates}
    aisle_of = {code: aisle for aisle, codes in shelves.items() for code in codes}
    assert len({move.part for move in moves}) == len(moves)
    for move in moves:
        candidate = by_part[move.part]
        assert move.from_location == candidate.location
        assert aisle_of[move.to_location] in candidate.targets
    held = _after(occupants, moves)
    for move in moves:
        assert held[move.to_location] == {move.part}
    return held


def _most(candidates: Sequence[Candidate], shelves: Shelves, occupants: Occupants) -> int:
    """The largest number of parts any plan can move, by trying every choice."""
    aisle_of = {code: aisle for aisle, codes in shelves.items() for code in codes}
    options = [
        [None, *(code for code, aisle in aisle_of.items() if aisle in candidate.targets)]
        for candidate in candidates
    ]
    best = 0
    for choice in itertools.product(*options):
        targets = [code for code in choice if code is not None]
        if len(targets) <= best or len(set(targets)) != len(targets):
            continue
        leaving: dict[str, set[str]] = {}
        for candidate, code in zip(candidates, choice, strict=True):
            if code is not None:
                leaving.setdefault(candidate.location, set()).add(candidate.part)
        if all(occupants.get(code, set()) <= leaving.get(code, set()) for code in targets):
            best = len(targets)
    return best


def _warehouse(rng: random.Random, *, shared: bool) -> tuple[list[Candidate], Shelves, Occupants]:
    """A small, crowded warehouse: two to four aisles of one to three locations."""
    aisles = [chr(ord("A") + index) for index in range(rng.randint(2, 4))]
    shelves: Shelves = {}
    occupants: Occupants = {}
    candidates: list[Candidate] = []
    number = 0
    for aisle in aisles:
        for index in range(rng.randint(1, 3)):
            code = f"{aisle}{index}"
            fillable = rng.random() < 0.85
            if fillable:
                shelves.setdefault(aisle, []).append(code)
            roll = rng.random()
            count = 0 if roll < 0.25 else 2 if shared and roll > 0.9 else 1
            for _ in range(count):
                part = f"p{number}"
                number += 1
                occupants.setdefault(code, set()).add(part)
                if rng.random() < (0.8 if fillable else 0.1):
                    others = [other for other in aisles if other != aisle]
                    wanted = rng.sample(others, rng.randint(1, min(2, len(others))))
                    candidates.append(Candidate(part, code, aisle, tuple(sorted(wanted))))
    rng.shuffle(candidates)
    return candidates[:7], shelves, occupants


def test_fr52_plan_moves_as_many_parts_as_any_plan_can() -> None:
    rng = random.Random(52)
    for _ in range(1_500):
        candidates, shelves, occupants = _warehouse(rng, shared=False)

        moves = plan_moves(candidates, shelves, occupants)

        _check_plan(candidates, shelves, occupants, moves)
        assert len(moves) == _most(candidates, shelves, occupants), (candidates, shelves)


def test_fr52_plan_with_shared_locations_keeps_the_rules_and_is_rarely_short() -> None:
    rng = random.Random(53)
    short = 0
    for _ in range(1_500):
        candidates, shelves, occupants = _warehouse(rng, shared=True)

        moves = plan_moves(candidates, shelves, occupants)

        _check_plan(candidates, shelves, occupants, moves)
        most = _most(candidates, shelves, occupants)
        assert len(moves) <= most
        short += len(moves) < most
    # A location with several parts is free only when all of them leave; the plan handles
    # that by trying, not exactly. Measured 11 of 1,500 on these crowded warehouses, of which
    # 702 have a shared location.
    assert short <= 15


def test_fr52_a_second_plan_on_the_result_moves_nothing() -> None:
    rng = random.Random(54)
    for _ in range(1_500):
        candidates, shelves, occupants = _warehouse(rng, shared=True)
        moves = plan_moves(candidates, shelves, occupants)
        held = _check_plan(candidates, shelves, occupants, moves)
        moved = {move.part for move in moves}
        rest = [candidate for candidate in candidates if candidate.part not in moved]

        assert plan_moves(rest, shelves, held) == []


def test_fr52_plan_lists_a_move_after_the_moves_that_empty_its_location() -> None:
    rng = random.Random(55)
    rings = 0
    for _ in range(1_500):
        candidates, shelves, occupants = _warehouse(rng, shared=True)
        moves = plan_moves(candidates, shelves, occupants)

        # Made in listed order, a move enters a location that holds a part only as the first
        # move of a ring, and that part is the last of the ring to leave.
        held = {code: set(parts) for code, parts in occupants.items()}
        waiting: dict[str, str] = {}
        for move in moves:
            held[move.from_location].discard(move.part)
            waiting.pop(move.from_location, None)
            if held.get(move.to_location):
                assert not waiting, "a ring is listed whole before the next one starts"
                waiting[move.to_location] = move.part
                rings += 1
            held.setdefault(move.to_location, set()).add(move.part)
        assert not waiting
    assert rings > 100


def test_fr52_plan_fills_empty_locations_first_then_the_locations_those_moves_leave() -> None:
    shelves = {"A": ["A1", "A2"], "B": ["B1", "B2"]}
    occupants = {"A1": {"oil"}, "B1": {"filter"}, "B2": {"belt"}}
    candidates = [
        Candidate("filter", "B1", "B", ("A",)),
        Candidate("belt", "B2", "B", ("A",)),
        Candidate("oil", "A1", "A", ("B",)),
    ]

    moves = plan_moves(candidates, shelves, occupants)

    # The filter takes the empty A2, the oil the location the filter left, the belt the oil's.
    assert _triples(moves) == [("filter", "B1", "A2"), ("oil", "A1", "B1"), ("belt", "B2", "A1")]


def test_fr52_plan_takes_an_empty_location_rather_than_wait_for_one() -> None:
    shelves = {"A": ["A1"], "B": ["B1"], "C": ["C1"]}
    occupants = {"A1": {"oil"}, "B1": {"filter"}}
    candidates = [
        Candidate("oil", "A1", "A", ("B", "C")),
        Candidate("filter", "B1", "B", ("A",)),
    ]

    moves = plan_moves(candidates, shelves, occupants)

    # The oil could change places with the filter in B; C1 is empty, so nothing has to wait
    # for more than one move.
    assert _triples(moves) == [("oil", "A1", "C1"), ("filter", "B1", "A1")]


def test_fr52_plan_gives_a_free_location_to_the_part_whose_move_lets_another_follow() -> None:
    # One location is empty, in A. "first" and "second" both want it. Only "second" leaves a
    # fillable location behind (first shares its location with a part that stays), and
    # "third" is waiting for that location.
    shelves = {"A": ["A1"], "B": ["B1"], "C": ["C1"]}
    occupants = {"C1": {"first", "stays"}, "B1": {"second"}, "D1": {"third"}}
    candidates = [
        Candidate("first", "C1", "C", ("A",)),
        Candidate("second", "B1", "B", ("A",)),
        Candidate("third", "D1", "D", ("B",)),
    ]

    moves = plan_moves(candidates, shelves, occupants)

    assert _triples(moves) == [("second", "B1", "A1"), ("third", "D1", "B1")]


def test_fr52_plan_swaps_two_parts_and_turns_a_ring_of_three() -> None:
    shelves = {"A": ["A1", "A2"], "B": ["B1", "B2"], "C": ["C1"]}
    occupants = {"A1": {"a1"}, "A2": {"a2"}, "B1": {"b1"}, "B2": {"b2"}, "C1": {"c1"}}
    candidates = [
        Candidate("a1", "A1", "A", ("B",)),
        Candidate("a2", "A2", "A", ("B",)),
        Candidate("b1", "B1", "B", ("A",)),
        Candidate("b2", "B2", "B", ("C",)),
        Candidate("c1", "C1", "C", ("A",)),
    ]

    moves = plan_moves(candidates, shelves, occupants)

    # a1 and b1 want each other's aisle and swap. a2 -> B, b2 -> C and c1 -> A go round: a2
    # moves in beside b2, c1 fills the location a2 left, and b2 leaves last.
    assert _triples(moves) == [
        ("a1", "A1", "B1"),
        ("b1", "B1", "A1"),
        ("a2", "A2", "B2"),
        ("c1", "C1", "A2"),
        ("b2", "B2", "C1"),
    ]


def test_fr52_plan_never_fills_a_location_outside_the_shelves() -> None:
    # B1 is not fillable (a best location): the part in it may leave, but nothing moves in.
    shelves = {"A": ["A1"], "B": ["B2"]}
    occupants = {"A1": {"oil"}, "B1": {"filter"}, "B2": {"stays"}}
    candidates = [
        Candidate("oil", "A1", "A", ("B",)),
        Candidate("filter", "B1", "B", ("A",)),
    ]

    assert plan_moves(candidates, shelves, occupants) == []


def test_fr52_plan_is_the_same_every_time() -> None:
    rng = random.Random(56)
    for _ in range(200):
        candidates, shelves, occupants = _warehouse(rng, shared=True)

        assert plan_moves(candidates, shelves, occupants) == plan_moves(
            candidates, shelves, occupants
        )


def test_nfr8_fr52_plan_of_a_full_size_warehouse_takes_about_a_second() -> None:
    # 25,000 parts (the row limit of an import) in 40 aisles, nine in ten in the wrong aisle,
    # one location in twenty-five empty.
    rng = random.Random(57)
    aisles = [f"{index:02d}" for index in range(40)]
    shelves = {aisle: [f"{aisle}-{index:04d}" for index in range(650)] for aisle in aisles}
    occupants: Occupants = {}
    candidates: list[Candidate] = []
    codes = [code for aisle in aisles for code in shelves[aisle]]
    rng.shuffle(codes)
    for number, code in enumerate(codes[:25_000]):
        part = f"p{number:05d}"
        occupants[code] = {part}
        aisle = code[:2]
        target = rng.choice(aisles)
        if target != aisle:
            candidates.append(Candidate(part, code, aisle, (target,)))
    candidates.sort(key=lambda candidate: candidate.location)

    start = time.perf_counter()
    moves = plan_moves(candidates, shelves, occupants)
    elapsed = time.perf_counter() - start

    _check_plan(candidates, shelves, occupants, moves)
    assert len(moves) > 20_000
    assert elapsed < 5.0, f"{elapsed:.2f} s"
