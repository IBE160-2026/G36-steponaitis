"""Slice: the recommendation rules and the `run` command (FR-23, FR-24, FR-25, FR-26, FR-27,
AD-5, AD-14).

A run computes the rules, in order, on the planning copy, the best marks and the keep marks of the
state, and stores the result as a new round in `state.runs`. Pure: the time, user and id
come from the command and its context; nothing reads a clock, a file or `uuid4`.
"""

import uuid
from collections.abc import Iterator, Mapping, Sequence

from pydantic import BaseModel, ConfigDict

from swp.domain.analysis import SLOW_MOVING_CLASSES, Analysis, PartAnalysis, PickGroup
from swp.domain.commands import Applied, CommandContext, RunDone, RunRecommendations
from swp.domain.import_data import ImportData
from swp.domain.ordering import (
    column_order,
    farthest_column_order,
    fewest_picks_order,
    location_code_order,
    part_order,
    pick_group_order,
)
from swp.domain.planning import (
    PlanningCopy,
    aisle_of,
    best_counts,
    current_aisle,
    current_location,
    current_round,
    fits_rule_1_from,
    is_best,
    is_empty,
    listed_parts,
    run_baseline,
)
from swp.domain.state import NoSpace, PlanState, Recommendation, RecommendationRule, Run


class RuleMove(BaseModel):
    """A move a rule recommends, before it is numbered into a run."""

    model_config = ConfigDict(frozen=True)

    rule: RecommendationRule
    part: str
    from_location: str
    to_location: str
    partner: str | None = None
    """Rule 3 only: the partner of the pick group the move serves."""


def _empty_codes(
    data: ImportData,
    copy: PlanningCopy,
    state: PlanState,
    *,
    best: bool | None,
    aisle: str | None = None,
) -> Iterator[str]:
    """Empty, non-virtual locations of the planning copy that are best (`best=True`), not
    best (`best=False`) or either (`best=None`), in `aisle` when given, in no order."""
    virtual = set(data.virtual_locations)
    return (
        code
        for code in copy.locations
        if code not in virtual
        and (aisle is None or aisle_of(copy, code) == aisle)
        and (best is None or is_best(copy, code, state.best_marks) == best)
        and is_empty(copy, code)
    )


def _empty_pool(
    data: ImportData,
    copy: PlanningCopy,
    state: PlanState,
    *,
    best: bool | None,
    aisle: str | None = None,
) -> list[str]:
    """`_empty_codes` in location-code order: the pool of rules 2 and 3."""
    return location_code_order(_empty_codes(data, copy, state, best=best, aisle=aisle))


def _partners(analysis: Analysis) -> dict[str, set[str]]:
    """Every part that is in a pick group, with its partners."""
    partners: dict[str, set[str]] = {}
    for group in analysis.pick_groups:
        partners.setdefault(group.part_a, set()).add(group.part_b)
        partners.setdefault(group.part_b, set()).add(group.part_a)
    return partners


def rule_1(
    data: ImportData, copy: PlanningCopy, analysis: Analysis, state: PlanState
) -> tuple[list[RuleMove], list[NoSpace]]:
    """Rule 1 for the fast-moving parts (FR-24, FR-27): fill the empty best locations
    starting from column 1.

    The empty best locations are offered by column, lowest first, over all aisles (column 1
    of every aisle before column 2 of any aisle), within a column by aisle, then level
    (`column_order`). They go, in this order, to:

    1. the fast-moving parts outside the best locations, most picks first (ties in
       part-number order); one without a location left is "no space";
    2. the fast-moving parts in a best location, the one in the highest column first, each
       only into a lower column than its own (`fits_rule_1_from`); never "no space". A part
       that shares its aisle with a pick-group partner stays: moving it closer would take
       it away from that partner.

    Parts with no current location and kept parts are skipped. No location is offered
    twice, and none that a move of this run frees. The medium-moving parts get what rules
    2 and 3 leave of the best locations, last in the run (`rule_1_fill`).

    Rule 1 does not apply while the planning copy has no best location (FR-27, epic-5
    retro item 39): no move and no "no space", so rule 3 still considers the fast-moving
    parts ("Rule 3 runs without them" on the Recommendations page)."""
    if best_counts(copy, state.best_marks).best == 0:
        return [], []
    keep = set(state.keep_marks)
    listed = listed_parts(data, analysis)
    outside: dict[str, PartAnalysis] = {}
    source_of: dict[str, str] = {}
    in_best: dict[str, str] = {}
    for part, entry in listed.items():
        if entry.movement_class != "fast" or part in keep:
            continue
        source = current_location(copy, part)
        if source is None:
            continue
        source_of[part] = source
        if is_best(copy, source, state.best_marks):
            in_best[part] = source
        else:
            outside[part] = entry

    column_of = copy.columns.of
    pool = column_order(_empty_codes(data, copy, state, best=True), copy.locations, column_of)
    taken = 0
    moves: list[RuleMove] = []
    no_space: list[NoSpace] = []

    def move(part: str) -> None:
        nonlocal taken
        moves.append(
            RuleMove(
                rule="rule_1", part=part, from_location=source_of[part], to_location=pool[taken]
            )
        )
        taken += 1

    for part in part_order(outside):
        if taken == len(pool):
            no_space.append(NoSpace(part=part, rule="rule_1"))
            continue
        move(part)
    if taken < len(pool):  # no location left: no need to sort the parts by column
        partners = _partners(analysis)
        for part in farthest_column_order(in_best, listed, column_of):
            aisle = aisle_of(copy, in_best[part])
            if any(current_aisle(copy, partner) == aisle for partner in partners.get(part, ())):
                continue
            # The pool runs from column 1 up and the parts from the highest column down:
            # once a location is no closer to column 1 for a part, none is for the rest.
            if taken == len(pool) or not fits_rule_1_from(
                copy, "fast", in_best[part], pool[taken], True
            ):
                break
            move(part)
    return moves, no_space


def rule_1_fill(
    data: ImportData,
    copy: PlanningCopy,
    analysis: Analysis,
    state: PlanState,
    earlier_moves: Sequence[RuleMove],
    earlier_no_space: Sequence[NoSpace],
) -> list[RuleMove]:
    """Rule 1 for the medium-moving parts (FR-24, FR-27), the last step of a run: the
    medium-moving parts outside the best locations that are in no pick group, most picks
    first (ties in part-number order), each get the next empty best location in
    `column_order` that no earlier move of this run took. So rule 3 keeps its moves into
    best locations, and the fill takes what is left.

    A medium-moving part in a pick group is left to rule 3: the fill would take it away
    from a partner in its aisle, or into a best location, which rule 3 never moves a part
    out of. Its moves are rule 1 moves. A medium-moving part is never "no space". Parts
    with no current location and kept parts are skipped, and so, silently, are parts an
    earlier rule of this run handled."""
    keep = set(state.keep_marks)
    handled = {move.part for move in earlier_moves} | {entry.part for entry in earlier_no_space}
    handled |= _partners(analysis).keys()
    taken = {move.to_location for move in earlier_moves}
    free = iter(
        column_order(
            (code for code in _empty_codes(data, copy, state, best=True) if code not in taken),
            copy.locations,
            copy.columns.of,
        )
    )
    medium = {
        part: entry
        for part, entry in listed_parts(data, analysis).items()
        if entry.movement_class == "medium"
    }
    moves: list[RuleMove] = []
    for part in part_order(medium):
        if part in keep or part in handled:
            continue
        source = current_location(copy, part)
        if source is None or is_best(copy, source, state.best_marks):
            continue
        target = next(free, None)
        if target is None:
            break
        moves.append(RuleMove(rule="rule_1", part=part, from_location=source, to_location=target))
    return moves


def rule_2(
    data: ImportData,
    copy: PlanningCopy,
    analysis: Analysis,
    state: PlanState,
    earlier_moves: Sequence[RuleMove],
    earlier_no_space: Sequence[NoSpace],
) -> tuple[list[RuleMove], list[NoSpace]]:
    """Rule 2 (FR-25, FR-27): slow-moving and dead parts in best locations, fewest picks
    first (ties in part-number order), each get the first free empty non-best location in
    location-code order, or one "no space" entry. Parts with no current location, kept
    parts and parts outside best locations are skipped, and so, silently, are parts an
    earlier rule of this run handled. Locations an earlier rule took are never offered."""
    candidates = {
        part: entry
        for part, entry in listed_parts(data, analysis).items()
        if entry.movement_class in SLOW_MOVING_CLASSES
    }
    keep = set(state.keep_marks)
    handled = {move.part for move in earlier_moves} | {entry.part for entry in earlier_no_space}
    taken = {move.to_location for move in earlier_moves}
    free = iter([code for code in _empty_pool(data, copy, state, best=False) if code not in taken])
    moves: list[RuleMove] = []
    no_space: list[NoSpace] = []
    for part in fewest_picks_order(candidates):
        if part in keep or part in handled:
            continue
        source = current_location(copy, part)
        if source is None or not is_best(copy, source, state.best_marks):
            continue
        target = next(free, None)
        if target is None:
            no_space.append(NoSpace(part=part, rule="rule_2"))
            continue
        moves.append(RuleMove(rule="rule_2", part=part, from_location=source, to_location=target))
    return moves, no_space


def _blocked(
    copy: PlanningCopy,
    analysis: Analysis,
    state: PlanState,
    group: PickGroup,
    mover: str,
    source: str,
    partner: str,
    moved_to: Mapping[str, str],
) -> bool:
    """Whether rule 3 is blocked for `group` (FR-26), given the mover's current location
    `source`: the partner has no current location, the mover is kept or in a best
    location, both parts already share an aisle, or the mover already shares an aisle with
    another partner it has at least as many shared jobs with (the loop limit). The loop
    limit reads each other partner's aisle after this run's earlier rule-3 moves
    (`moved_to`: part -> aisle), so a weaker group never pulls a part away from a stronger
    partner just moved to it (issue 115)."""
    if current_location(copy, partner) is None:
        return True
    if mover in state.keep_marks or is_best(copy, source, state.best_marks):
        return True
    mover_aisle = aisle_of(copy, source)
    if mover_aisle == current_aisle(copy, partner):
        return True
    return any(
        mover in (other.part_a, other.part_b)
        and other.shared_jobs >= group.shared_jobs
        and other != group
        and _aisle_after(copy, moved_to, other.part_b if other.part_a == mover else other.part_a)
        == mover_aisle
        for other in analysis.pick_groups
    )


def _aisle_after(copy: PlanningCopy, moved_to: Mapping[str, str], part: str) -> str | None:
    """The part's aisle after this run's earlier rule-3 moves, else its current aisle."""
    return moved_to.get(part) or current_aisle(copy, part)


def rule_3(
    data: ImportData,
    copy: PlanningCopy,
    analysis: Analysis,
    state: PlanState,
    earlier_moves: Sequence[RuleMove],
    earlier_no_space: Sequence[NoSpace],
) -> tuple[list[RuleMove], list[NoSpace]]:
    """Rule 3 (FR-26, FR-27): pick groups whose parts sit in different aisles, most shared
    jobs first (ties by the lower part number, then the higher). The mover is the part with
    fewer picks (on a tie the later part number); it gets the first free empty location of
    the partner's aisle in location-code order, never a best one when it is slow or dead,
    or one "no space" entry. A group with a part this run already handled is skipped
    silently, and a blocked group gives nothing. Locations taken this run are never
    offered again."""
    parts = listed_parts(data, analysis)
    handled = {move.part for move in earlier_moves} | {entry.part for entry in earlier_no_space}
    taken = {move.to_location for move in earlier_moves}
    moves: list[RuleMove] = []
    no_space: list[NoSpace] = []
    moved_to: dict[str, str] = {}  # part -> aisle of this run's earlier rule-3 moves
    for group in pick_group_order(analysis.pick_groups):
        pair = (group.part_a, group.part_b)
        if any(part in handled for part in pair):
            continue
        if any(part not in parts for part in pair):
            continue
        partner, mover = part_order({part: parts[part] for part in pair})
        source = current_location(copy, mover)
        if source is None or _blocked(
            copy, analysis, state, group, mover, source, partner, moved_to
        ):
            continue
        best = False if parts[mover].movement_class in SLOW_MOVING_CLASSES else None
        aisle = current_aisle(copy, partner)
        pool = _empty_pool(data, copy, state, best=best, aisle=aisle)
        target = next((code for code in pool if code not in taken), None)
        handled.add(mover)
        if target is None:
            no_space.append(NoSpace(part=mover, rule="rule_3", partner=partner, aisle=aisle))
            continue
        taken.add(target)
        moved_to[mover] = aisle_of(copy, target)
        moves.append(
            RuleMove(
                rule="rule_3",
                part=mover,
                from_location=source,
                to_location=target,
                partner=partner,
            )
        )
    return moves, no_space


def _pruned(runs: Sequence[Run], referenced: set[str]) -> list[Run]:
    """Earlier runs keep their metadata and only the recommendations a step references;
    their "no space" entries go."""
    return [
        run.model_copy(
            update={
                "recommendations": [r for r in run.recommendations if r.id in referenced],
                "no_space": [],
            }
        )
        for run in runs
    ]


def run(
    state: PlanState,
    command: RunRecommendations,
    ctx: CommandContext,
    data: ImportData,
    analysis: Analysis,
) -> Applied:
    """Run rules 1, 2 and 3 as a new round and store the run (FR-23, FR-24, FR-25, FR-26).
    Never a no-op.

    The order of a run, which is also the order its recommendations are numbered in
    (AD-7): rule 1 for the fast-moving parts, rule 2, rule 3, and last rule 1 for the
    medium-moving parts, which fill the best locations still empty (FR-24).

    The rules share one allocation on the run baseline (AD-5), which at run time is the
    replay of every step: a location a rule frees is offered only in a later run."""
    round_ = current_round(state) + 1
    copy = run_baseline(data, state.steps, round_).copy
    moves_1, no_space_1 = rule_1(data, copy, analysis, state)
    moves_2, no_space_2 = rule_2(data, copy, analysis, state, moves_1, no_space_1)
    moves_3, no_space_3 = rule_3(
        data, copy, analysis, state, [*moves_1, *moves_2], [*no_space_1, *no_space_2]
    )
    no_space = [*no_space_1, *no_space_2, *no_space_3]
    fill = rule_1_fill(data, copy, analysis, state, [*moves_1, *moves_2, *moves_3], no_space)
    moves = [*moves_1, *moves_2, *moves_3, *fill]
    run_id = str(uuid.uuid5(command.command_id, f"run:{round_}"))
    recommendations = [
        Recommendation(
            id=f"{run_id}:{number}",
            number=number,
            rule=move.rule,
            part=move.part,
            from_location=move.from_location,
            to_location=move.to_location,
            partner=move.partner,
        )
        for number, move in enumerate(moves, start=1)
    ]
    referenced = {step.recommendation_id for step in state.steps if step.recommendation_id}
    new_run = Run(
        id=run_id,
        round=round_,
        created_at=ctx.now,
        created_by=ctx.user,
        recommendations=recommendations,
        no_space=no_space,
    )
    new_state = state.model_copy(update={"runs": [*_pruned(state.runs, referenced), new_run]})
    event = RunDone(round=round_, recommendations=len(recommendations), no_space=len(no_space))
    return Applied(state=new_state, events=[event])
