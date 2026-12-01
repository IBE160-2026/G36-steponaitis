"""Kernel helper: which parts of the category check move, and where, in one list (FR-52).

A category move fills a location that holds nothing once the list's moves are made: one that
is empty now, or one that another move of the same list empties. So one list reaches what
pressing the button again and again would, and more: parts in full aisles change places.

`plan_moves` finds the largest set of parts that can move at once and gives each a location:

1. Which parts move is a transport problem. Every part needs a place in an aisle: one in an
   aisle meant for its category, or the place it has. An aisle has as many places as it has
   free locations plus locations a moving part would leave. `_movers` solves it exactly
   (a minimum-cost flow over groups of like parts, so thousands of parts cost little).
2. Where each goes: in waves. The first wave takes the locations that are empty now, the next
   the locations the wave before left, and so on. Parts that are left over then sit in full
   aisles and can only change places with each other: pairs swap, the rest go round in a ring.

A location that holds several parts is free only when all of them have left, which the
transport problem cannot say. A round counts such a location as emptied by one of its parts
and is solved again without it when another of them turns out to stay; rounds are repeated on
the result until one moves nothing. With one part per location the plan is the largest there
is; with shared locations it can, rarely, be a part short of it.

Pure: plain values in, plain values out; it knows nothing of plans, stock or categories.
"""

from collections import deque
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class Candidate:
    """A part that may move: its location, that location's aisle, and the aisles meant for
    its category (never its own), the preferred first."""

    part: str
    location: str
    aisle: str
    targets: tuple[str, ...]


@dataclass(frozen=True)
class PlannedMove:
    part: str
    from_location: str
    to_location: str


_GroupKey = tuple[str, tuple[str, ...], bool]
"""Parts that are alike to the transport problem: their aisle, their target aisles, and
whether their leaving frees their location."""


class _Flow:
    """A minimum-cost maximum flow by successive cheapest paths. The graph is small (groups
    and aisles, not parts), so each path is found by plain label correcting."""

    def __init__(self, nodes: int) -> None:
        # An arc is [head, capacity left, cost, index of its reverse arc at the head].
        self.arcs: list[list[list[int]]] = [[] for _ in range(nodes)]

    def add(self, tail: int, head: int, capacity: int, cost: int) -> list[int]:
        """Add an arc and return it; its flow is the capacity of its reverse arc."""
        forward = [head, capacity, cost, len(self.arcs[head])]
        backward = [tail, 0, -cost, len(self.arcs[tail])]
        self.arcs[tail].append(forward)
        self.arcs[head].append(backward)
        return forward

    def flow_on(self, arc: list[int]) -> int:
        return self.arcs[arc[0]][arc[3]][1]

    def run(self, source: int, sink: int) -> None:
        count = len(self.arcs)
        while True:
            cost: list[int | None] = [None] * count
            cost[source] = 0
            came_by: list[tuple[int, int] | None] = [None] * count
            queued = [False] * count
            queue = deque([source])
            while queue:
                node = queue.popleft()
                queued[node] = False
                here = cost[node]
                assert here is not None
                for index, (head, capacity, arc_cost, _) in enumerate(self.arcs[node]):
                    there = cost[head]
                    if capacity > 0 and (there is None or here + arc_cost < there):
                        cost[head] = here + arc_cost
                        came_by[head] = (node, index)
                        if not queued[head]:
                            queued[head] = True
                            queue.append(head)
            if cost[sink] is None:
                return
            path: list[list[int]] = []
            node = sink
            while node != source:
                step = came_by[node]
                assert step is not None
                path.append(self.arcs[step[0]][step[1]])
                node = step[0]
            amount = min(arc[1] for arc in path)
            for arc in path:
                arc[1] -= amount
                self.arcs[arc[0]][arc[3]][1] += amount


def _movers(
    groups: Mapping[_GroupKey, Sequence[Candidate]], free: Mapping[str, int]
) -> dict[_GroupKey, dict[str, int]]:
    """How many parts of each group move to each of its target aisles, so that as many parts
    move as can at once and, among such answers, as few as possible wait for a location to
    be emptied. `free` is each aisle's count of fillable locations that are empty.

    Every part takes a place: in a target aisle, or where it is (a part whose leaving frees
    nothing stays without taking a place). An aisle's places are its free locations and the
    locations its parts would leave; a part that stays takes one of the second kind. Staying
    costs more than every wait together and an arrival beyond the free locations costs 1, so
    the cheapest way to place every part has the fewest parts staying, then the fewest waiting.
    """
    aisles = sorted({aisle for key in groups for aisle in (key[0], *key[1])})
    first_aisle = 2 + len(groups)
    arrive = {aisle: first_aisle + 2 * index for index, aisle in enumerate(aisles)}
    left_behind = {aisle: node + 1 for aisle, node in arrive.items()}
    source, sink = 0, 1
    flow = _Flow(first_aisle + 2 * len(aisles))
    total = sum(len(members) for members in groups.values())
    staying = total + 1
    leaving = dict.fromkeys(aisles, 0)
    moving: dict[_GroupKey, dict[str, list[int]]] = {}
    for index, (key, members) in enumerate(groups.items()):
        aisle, targets, frees_its_location = key
        node = 2 + index
        flow.add(source, node, len(members), 0)
        moving[key] = {
            target: flow.add(node, arrive[target], total, 0)
            for target in targets
            if target != aisle
        }
        if frees_its_location:
            leaving[aisle] += len(members)
            flow.add(node, left_behind[aisle], total, staying)
        else:
            flow.add(node, sink, total, staying)
    for aisle in aisles:
        flow.add(arrive[aisle], sink, free.get(aisle, 0), 0)
        flow.add(arrive[aisle], left_behind[aisle], total, 1)
        flow.add(left_behind[aisle], sink, leaving[aisle], 0)
    flow.run(source, sink)
    return {
        key: {target: flow.flow_on(arc) for target, arc in arcs.items()}
        for key, arcs in moving.items()
    }


def _rings(
    left: Mapping[str, Sequence[tuple[int, Candidate]]], position: Mapping[str, int]
) -> list[PlannedMove]:
    """The moves of the parts no wave reached: `left` is, per target aisle, those parts with
    their place in the list's order. Each sits in a full aisle and takes the location another
    of them leaves. Two parts that want each other's aisle swap; the others take the leftover
    locations of their target aisle in location order, which closes them into rings.

    A ring is listed so that only its first move enters a location that still holds a part:
    the first part moves in beside the second, then each move fills the location the move
    before it emptied, and the second part leaves last. Nothing is planned when the parts
    cannot all be placed (a state the waves never leave behind).
    """
    waiting = {aisle: list(queue) for aisle, queue in left.items() if queue}
    routes: dict[tuple[str, str], list[Candidate]] = {}
    for target, queue in waiting.items():
        for _, candidate in queue:
            routes.setdefault((candidate.aisle, target), []).append(candidate)
    to_location: dict[str, str] = {}
    for (home, target), going in sorted(routes.items()):
        if home < target:
            for there, back in zip(going, routes.get((target, home), ()), strict=False):
                to_location[there.part] = back.location
                to_location[back.part] = there.location
    leaving: dict[str, list[str]] = {}
    for queue in waiting.values():
        for _, candidate in queue:
            if candidate.part not in to_location:
                leaving.setdefault(candidate.aisle, []).append(candidate.location)
    for aisle, queue in waiting.items():
        arriving = [candidate for _, candidate in queue if candidate.part not in to_location]
        vacated = sorted(leaving.get(aisle, ()), key=position.__getitem__)
        if len(arriving) != len(vacated):
            return []
        for candidate, location in zip(arriving, vacated, strict=True):
            to_location[candidate.part] = location
    by_part = {c.part: (index, c) for queue in waiting.values() for index, c in queue}
    at = {candidate.location: candidate.part for _, candidate in by_part.values()}
    if not len(to_location) == len(by_part) == len(at) or set(to_location.values()) != set(at):
        return []
    moves: list[PlannedMove] = []
    seen: set[str] = set()
    for part in sorted(by_part, key=lambda part: by_part[part][0]):
        if part in seen:
            continue
        ring = [part]
        seen.add(part)
        while (following := at[to_location[ring[-1]]]) != part:
            ring.append(following)
            seen.add(following)
        for member in (ring[0], *reversed(ring[1:])):
            candidate = by_part[member][1]
            moves.append(PlannedMove(member, candidate.location, to_location[member]))
    return moves


_TRIES = 20
"""How many times a round is solved again after a shared location turned out not to empty."""


def _round(
    pending: Sequence[Candidate],
    shelves: Mapping[str, Sequence[str]],
    position: Mapping[str, int],
    held: Mapping[str, Collection[str]],
) -> list[PlannedMove]:
    """One round of the plan on the stock as `held` has it: as many of `pending` as can move
    at once, in the order their moves can be made.

    A fillable location empties when every part it holds moves. The transport problem counts
    one part per such location as the one that frees it (the last in order). Where a location
    holds several parts, that is a hope: when the freeing part moves and another stays, the
    location is taken as kept and the round is solved again.
    """
    order = {candidate.part: index for index, candidate in enumerate(pending)}
    residents: dict[str, list[Candidate]] = {}
    for candidate in pending:
        residents.setdefault(candidate.location, []).append(candidate)
    freeing = {
        code: members[-1].part
        for code, members in residents.items()
        if code in position and len(members) == len(held.get(code, ()))
    }
    free = {
        aisle: deque(code for code in codes if not held.get(code))
        for aisle, codes in shelves.items()
    }
    free_count = {aisle: len(codes) for aisle, codes in free.items()}

    def solve(
        kept: Collection[str],
    ) -> tuple[dict[str, _GroupKey], dict[_GroupKey, dict[str, int]]]:
        """The moving parts, each with its group, and per group how many go to each target
        aisle, when the locations in `kept` do not empty."""
        frees = {part for code, part in freeing.items() if code not in kept}
        groups: dict[_GroupKey, list[Candidate]] = {}
        for candidate in pending:
            key = (candidate.aisle, candidate.targets, candidate.part in frees)
            groups.setdefault(key, []).append(candidate)
        counts = _movers(groups, free_count)
        moving: dict[str, _GroupKey] = {}

        def choice(candidate: Candidate) -> tuple[bool, int]:
            """Which parts of a group move when not all can: a part that frees a location it
            has alone before one that shares it, and a part beside a freeing part that moves
            before the others; then the earlier part."""
            code = candidate.location
            if candidate.part in frees:
                return (len(residents[code]) > 1, order[candidate.part])
            return (freeing.get(code) not in moving, order[candidate.part])

        # The freeing groups first: the others' choice reads which freeing parts move.
        for key in sorted(groups, key=lambda key: not key[2]):
            chosen = sorted(groups[key], key=choice)[: sum(counts[key].values())]
            moving.update((candidate.part, key) for candidate in chosen)
        return moving, counts

    def stays_taken(moving: Collection[str], kept: Collection[str]) -> set[str]:
        """The locations counted as emptied whose freeing part moves while another stays."""
        return {
            code
            for code, part in freeing.items()
            if code not in kept
            and part in moving
            and any(member.part not in moving for member in residents[code])
        }

    kept: set[str] = set()
    moving, counts = solve(kept)
    for _ in range(_TRIES):
        wrong = stays_taken(moving, kept)
        if not wrong:
            break
        kept |= wrong
        moving, counts = solve(kept)
    else:
        kept |= {code for code, members in residents.items() if len(members) > 1}
        moving, counts = solve(kept)

    # Each moving part's target aisle. An earlier part chooses first: it takes the first of
    # its group's aisles that still has an empty location; the parts that find none take
    # what is left of their group's aisles and wait for a location to be emptied.
    movers = [candidate for candidate in pending if candidate.part in moving]
    unclaimed = dict(free_count)
    target_of: dict[str, str] = {}
    for wait in (False, True):
        for candidate in movers:
            if candidate.part in target_of:
                continue
            left = counts[moving[candidate.part]]
            for target in candidate.targets:
                if left.get(target, 0) > 0 and (wait or unclaimed.get(target, 0) > 0):
                    left[target] -= 1
                    unclaimed[target] = unclaimed.get(target, 0) - 1
                    target_of[candidate.part] = target
                    break
    waiting: dict[str, deque[tuple[int, Candidate]]] = {}
    for candidate in movers:
        if candidate.part in target_of:
            waiting.setdefault(target_of[candidate.part], deque()).append(
                (order[candidate.part], candidate)
            )
    parts_left = {code: len(parts) for code, parts in held.items()}
    moves: list[PlannedMove] = []
    while True:
        wave: list[tuple[int, Candidate, str]] = []
        for aisle in sorted(waiting):
            queue, slots = waiting[aisle], free.setdefault(aisle, deque())
            while queue and slots:
                index, candidate = queue.popleft()
                wave.append((index, candidate, slots.popleft()))
        if not wave:
            break
        wave.sort(key=lambda item: item[0])
        freed: dict[str, list[str]] = {}
        for _, candidate, target in wave:
            moves.append(PlannedMove(candidate.part, candidate.location, target))
            parts_left[candidate.location] = parts_left.get(candidate.location, 1) - 1
            if parts_left[candidate.location] == 0 and candidate.location in position:
                freed.setdefault(candidate.aisle, []).append(candidate.location)
        for aisle, codes in freed.items():
            free[aisle] = deque(sorted([*free.get(aisle, ()), *codes], key=position.__getitem__))
    return [*moves, *_rings(waiting, position)]


def plan_moves(
    candidates: Sequence[Candidate],
    shelves: Mapping[str, Sequence[str]],
    occupants: Mapping[str, Collection[str]],
) -> list[PlannedMove]:
    """The moves of one list: for as many of `candidates` as can move at once, a location in
    one of the part's target aisles that holds nothing once all the moves are made.

    `candidates` are in the list's order (earlier parts choose first). `shelves` has, per
    aisle, the locations a move may fill, in the order they are chosen. `occupants` has the
    parts with stock at each location now. Every candidate moves at most once.

    The moves come in an order they can be made in: a move comes after the moves that empty
    its to-location, except in a ring of parts that change places, whose first move enters a
    location the ring's last move empties.
    """
    position = {code: index for codes in shelves.values() for index, code in enumerate(codes)}
    held = {code: set(parts) for code, parts in occupants.items() if parts}
    pending = list(candidates)
    planned: list[PlannedMove] = []
    while pending:
        moves = _round(pending, shelves, position, held)
        if not moves:
            break
        for move in moves:
            held.get(move.from_location, set()).discard(move.part)
        for move in moves:
            held.setdefault(move.to_location, set()).add(move.part)
        moved = {move.part for move in moves}
        pending = [candidate for candidate in pending if candidate.part not in moved]
        planned.extend(moves)
    return planned
