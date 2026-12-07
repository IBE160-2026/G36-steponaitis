"""Slice: recommendations after a run: applying one or all, applying one to another allowed
location, revalidating them and their view (FR-28, FR-29, FR-30, FR-31, AD-3, AD-7).

"Applied" is derived from the step log (a step that references the recommendation, see
the kernel's `applied_step`, re-exported here with `latest_run`) and is never stored.
`_check` is the one implementation of AD-7's causes; `outdated_cause`, `revalidate`,
`apply_recommendation`, `apply_other_location` and `apply_all` share it, and
`other_locations` is the one implementation of FR-31's allowed set. Pure: imports only
the kernel.
"""

from collections import Counter
from dataclasses import dataclass
from typing import Annotated, Literal, assert_never, get_args

from pydantic import AwareDatetime, BaseModel, Field

from swp.domain.analysis import (
    SLOW_MOVING_CLASSES,
    Analysis,
    ClassThreshold,
    MovementClass,
    class_threshold,
)
from swp.domain.commands import (
    Applied,
    ApplyAll,
    ApplyAllDone,
    ApplyAllSkipped,
    ApplyOtherLocation,
    ApplyRecommendation,
    CommandContext,
    Event,
    MoveMade,
    RecommendationsOutdated,
)
from swp.domain.errors import DomainError
from swp.domain.import_data import ImportData
from swp.domain.ordering import location_code_order, part_number_order
from swp.domain.planning import (
    LocationRef,
    PlanningCopy,
    RecommendationStatus,
    Replay,
    StepFold,
    aisle_of,
    append_step,
    applied_step,
    current_aisle,
    current_location,
    fits_rule_1_from,
    fits_rule_target,
    is_best,
    is_empty,
    latest_run,
    location_ref,
    recommendation_status,
    replay,
    run_baseline,
)
from swp.domain.state import (
    NoSpace,
    Outdated,
    OutdatedCause,
    PlanState,
    Recommendation,
    RecommendationRule,
    Rule,
    Run,
)

CAUSE_ORDER: tuple[OutdatedCause, ...] = get_args(OutdatedCause)
"""AD-7's check order: the first true cause wins."""


def _movement_class(analysis: Analysis, part: str) -> MovementClass | None:
    facts = analysis.parts.get(part)
    return facts.movement_class if facts is not None else None


def _marks_fail(
    rec: Recommendation, analysis: Analysis, copy: PlanningCopy, from_best: bool, to_best: bool
) -> bool:
    """True when a mark condition of the recommendation's rule no longer holds: the
    to-location must fit the rule (`fits_rule_target`), and the part must start outside best
    locations for rule 3 and inside them for rule 2. Rule 1 takes a part from outside the
    best locations, or a fast-moving part from a best location to a lower column
    (`fits_rule_1_from`)."""
    movement_class = _movement_class(analysis, rec.part)
    if not fits_rule_target(rec.rule, movement_class, to_best):
        return True
    match rec.rule:
        case "rule_1":
            return not fits_rule_1_from(
                copy, movement_class, rec.from_location, rec.to_location, from_best
            )
        case "rule_3":
            return from_best
        case "rule_2":
            return not from_best
        case _:
            assert_never(rec.rule)


RoundSteps = dict[str, set[str | None]]
"""The steps of one round by part: for each part, the recommendation ids its steps of that
round applied (None for a step that applied none)."""


def _round_steps(state: PlanState, round_: int) -> RoundSteps:
    """The steps of round `round_` by part. Built once for a revalidation, so checking a
    recommendation never reads the whole step log again (apply all revalidates every open
    recommendation after each step)."""
    by_part: RoundSteps = {}
    for step in state.steps:
        if step.round == round_:
            by_part.setdefault(step.part, set()).add(step.recommendation_id)
    return by_part


def _check(
    analysis: Analysis,
    state: PlanState,
    run: Run,
    rec: Recommendation,
    replayed: Replay,
    round_steps: RoundSteps | None = None,
) -> Outdated | None:
    """AD-7's first true cause for `rec` of `run`, in order `moved`, `filled`, `marks`,
    `partner_aisle`, given the replay of the state's steps; None while it still holds. A
    cause that comes from the steps records the log's last step, the one that made it true
    (every command is revalidated), so that undoing that step can reopen `rec` (FR-35).
    `round_steps`, when given, is `_round_steps` of the run's round."""
    last = state.steps[-1].move_number if state.steps else None
    if round_steps is None:
        round_steps = _round_steps(state, run.round)
    # `moved`: a step of the part in the run's round that did not apply this recommendation.
    if round_steps.get(rec.part, set()) - {rec.id}:
        return Outdated(cause="moved", step=last)
    copy = replayed.copy
    if not is_empty(copy, rec.to_location):
        filling = [m.move_number for m in replayed.moves if m.to_location == rec.to_location]
        return Outdated(
            cause="filled",
            location=rec.to_location,
            move_number=max(filling, default=None),
            step=last,
        )
    from_best = is_best(copy, rec.from_location, state.best_marks)
    to_best = is_best(copy, rec.to_location, state.best_marks)
    if _marks_fail(rec, analysis, copy, from_best, to_best):
        return Outdated(cause="marks")
    if rec.rule == "rule_3" and rec.partner is not None:
        if current_aisle(copy, rec.partner) != aisle_of(copy, rec.to_location):
            return Outdated(cause="partner_aisle", step=last)
    return None


def outdated_cause(
    data: ImportData,
    analysis: Analysis,
    state: PlanState,
    run: Run,
    rec: Recommendation,
    replayed: Replay | None = None,
) -> OutdatedCause | None:
    """AD-7's first true cause for `rec` of `run` on the state as it is now; None while
    the recommendation is still valid. `replayed`, when given, is the replay of the
    state's steps (saves replaying them again)."""
    if replayed is None:
        replayed = replay(data, state.steps)
    outdated = _check(analysis, state, run, rec, replayed)
    return outdated.cause if outdated is not None else None


def revalidate(
    data: ImportData, analysis: Analysis, state: PlanState, replayed: Replay | None = None
) -> Applied:
    """Store `outdated(cause)` on every open, unapplied recommendation of the latest run
    that a cause of AD-7 now holds for (FR-29, AD-6). Outdated is sticky: it is never
    cleared here, only replaced by the next run or reopened by the undo of the step that
    caused it (`domain.history`). Emits one `recommendations_outdated`
    per cause that newly outdated at least one recommendation, in cause order. `replayed`,
    when given, is the replay of the state's steps."""
    latest = latest_run(state)
    if latest is None:
        return Applied(state=state)
    if replayed is None:
        replayed = replay(data, state.steps)
    counts: Counter[OutdatedCause] = Counter()
    recommendations = []
    round_steps = _round_steps(state, latest.round)
    applied = {step.recommendation_id for step in state.steps}  # `applied_step`, for all
    for rec in latest.recommendations:
        if rec.status == "open" and rec.id not in applied:
            outdated = _check(analysis, state, latest, rec, replayed, round_steps)
            if outdated is not None:
                rec = rec.model_copy(update={"status": "outdated", "outdated": outdated})
                counts[outdated.cause] += 1
        recommendations.append(rec)
    if not counts:
        return Applied(state=state)
    new_run = latest.model_copy(update={"recommendations": recommendations})
    runs = [new_run if run.id == latest.id else run for run in state.runs]
    events: list[Event] = [
        RecommendationsOutdated(count=counts[cause], cause=cause, round=latest.round)
        for cause in CAUSE_ORDER
        if counts[cause]
    ]
    return Applied(state=state.model_copy(update={"runs": runs}), events=events)


def _applicable(
    data: ImportData,
    analysis: Analysis,
    state: PlanState,
    recommendation_id: str,
    replayed: Replay | None = None,
) -> tuple[Run, Recommendation]:
    """The latest run and its recommendation `recommendation_id` when it can be applied, or
    raise `command_rejected` for the first check that fails, in order: not in the latest
    run, already applied, outdated (moved back: applied but no effective move carries it;
    stored; or a cause of AD-7 now holds), kept in place. The one implementation of the
    checks of `apply` and `apply_other_location`."""
    latest = latest_run(state)
    rec = None
    if latest is not None:
        rec = next((r for r in latest.recommendations if r.id == recommendation_id), None)
    if latest is None or rec is None:
        raise DomainError("command_rejected", "This recommendation is not in the latest run.")
    if replayed is None:
        replayed = replay(data, state.steps)
    if applied_step(state, rec.id) is not None:
        if recommendation_status(state, replayed.moves, rec).status == "applied":
            raise DomainError(
                "command_rejected", f"Recommendation #{rec.number} is already applied."
            )
        raise DomainError(  # moved back (FR-34): its row shows Outdated
            "command_rejected",
            f"Recommendation #{rec.number} is outdated.",
            details=[{"cause": "moved_back"}],
        )
    cause = outdated_cause(data, analysis, state, latest, rec, replayed)
    if rec.status != "open" or cause is not None:
        raise DomainError(
            "command_rejected",
            f"Recommendation #{rec.number} is outdated.",
            details=[{"cause": rec.outdated.cause if rec.outdated else cause}],
        )
    if rec.part in state.keep_marks:
        raise DomainError("command_rejected", f"{rec.part} is kept in place.")
    return latest, rec


def _append_applied(state: PlanState, run: Run, rec: Recommendation, to_location: str) -> Applied:
    """Append the recommendation's move to `to_location` with its rule, id and its run's
    round, and emit `move_made`."""
    new_state = append_step(
        state,
        part=rec.part,
        from_location=rec.from_location,
        to_location=to_location,
        rule=rec.rule,
        recommendation_id=rec.id,
    )
    step = new_state.steps[-1]
    assert step.round == run.round, f"Step round {step.round} is not run round {run.round}."
    event = MoveMade(
        move_number=step.move_number,
        part=step.part,
        from_location=step.from_location,
        to_location=step.to_location,
        rule=step.rule,
        round=step.round,
    )
    return Applied(state=new_state, events=[event])


def apply_recommendation(
    state: PlanState,
    command: ApplyRecommendation,
    _ctx: CommandContext,
    data: ImportData,
    analysis: Analysis,
    replayed: Replay | None = None,
) -> Applied:
    """Append the recommendation's move with its rule and its run's round (FR-30), or raise
    `command_rejected` with the plan unchanged (AD-7). `replayed`, when given, is the
    replay of the state's steps."""
    run, rec = _applicable(data, analysis, state, command.recommendation_id, replayed)
    return _append_applied(state, run, rec, rec.to_location)


def _allowed_locations(
    data: ImportData,
    analysis: Analysis,
    state: PlanState,
    run: Run,
    rec: Recommendation,
    replayed: Replay,
) -> list[str]:
    """FR-31's allowed set of an applicable `rec` of `run`, in location-code order."""
    copy = replayed.copy
    aisle: str | None = None
    if rec.rule == "rule_3":
        aisle = (
            current_aisle(copy, rec.partner)
            if rec.partner is not None
            else aisle_of(copy, rec.to_location)
        )
        if aisle is None:
            return []
    baseline = run_baseline(data, state.steps, run.round).copy
    virtual = set(data.virtual_locations)
    movement_class = _movement_class(analysis, rec.part)
    # Rule 1's from-location side: only a part in a best location limits the columns.
    from_best = rec.rule == "rule_1" and is_best(copy, rec.from_location, state.best_marks)
    return location_code_order(
        code
        for code in copy.locations
        if code != rec.to_location
        and code not in virtual
        and (aisle is None or aisle_of(copy, code) == aisle)
        and is_empty(copy, code)
        and is_empty(baseline, code)
        and fits_rule_target(rec.rule, movement_class, is_best(copy, code, state.best_marks))
        and fits_rule_1_from(copy, movement_class, rec.from_location, code, from_best)
    )


def other_locations(
    data: ImportData,
    analysis: Analysis,
    state: PlanState,
    recommendation_id: str,
    replayed: Replay | None = None,
) -> list[str]:
    """FR-31's allowed set for `recommendation_id`, in location-code order: the locations
    that are empty in the planning copy now, were empty when the run was made (its run
    baseline), are not virtual and not the suggested location, and fit the rule with the
    best marks judged on the copy now: rule 1 best, and in a lower column than the
    from-location when that is a best location (a fast-moving part moving closer to column
    1); rule 2 not best; rule 3 in the partner's current aisle and not best for a
    slow-moving or dead part. Empty when the recommendation cannot be applied (not in the
    latest run, applied, outdated or kept). The one implementation: the listbox and
    `apply_other_location` both use it. `replayed`, when given, is the replay of the
    state's steps."""
    if replayed is None:
        replayed = replay(data, state.steps)
    try:
        run, rec = _applicable(data, analysis, state, recommendation_id, replayed)
    except DomainError:
        return []
    return _allowed_locations(data, analysis, state, run, rec, replayed)


def apply_other_location(
    state: PlanState,
    command: ApplyOtherLocation,
    _ctx: CommandContext,
    data: ImportData,
    analysis: Analysis,
) -> Applied:
    """Append the recommendation's move to the chosen allowed location with the
    recommendation's rule, id and its run's round (FR-31); the stored recommendation is
    never changed. Raise `command_rejected` with the plan unchanged, with `apply`'s
    messages, or when the location is not in `other_locations` (AD-7)."""
    replayed = replay(data, state.steps)
    run, rec = _applicable(data, analysis, state, command.recommendation_id, replayed)
    allowed = _allowed_locations(data, analysis, state, run, rec, replayed)
    if command.to_location not in allowed:
        raise DomainError(
            "command_rejected",
            f"{command.to_location} is not an allowed location for recommendation #{rec.number}.",
        )
    return _append_applied(state, run, rec, command.to_location)


def apply_all(
    state: PlanState,
    command: ApplyAll,
    ctx: CommandContext,
    data: ImportData,
    analysis: Analysis,
) -> Applied:
    """Apply every open, not-kept recommendation of the latest run that still holds, in
    `number` order, revalidating before the fold and after each apply (FR-30, AD-6, AD-7).

    Each apply is exactly `apply_recommendation`'s. Recommendations applied before this
    command are ignored, and so are those already outdated or kept in the stored state
    before it (the press never counted them, epic-5 retro item 42). `skipped` lists, with
    their cause, only the rows the press counted that it did not apply: outdated by the
    command's own revalidate or by an earlier apply of the fold. "No space" entries are
    never touched. When nothing gets applied there is no `apply_all_done`: the state its
    first revalidate stored, with that revalidate's `recommendations_outdated` (a no-op,
    input state and no events, when it outdated nothing). Otherwise the events are
    `apply_all_done` and the fold's `recommendations_outdated`, one per cause in cause order.
    """
    latest = latest_run(state)
    if latest is None:
        return Applied(state=state)
    counts: Counter[OutdatedCause] = Counter()
    fold = StepFold(data, state.steps)  # the replay follows each applied step, not re-run

    def _revalidate(current: PlanState, replayed: Replay) -> PlanState:
        result = revalidate(data, analysis, current, replayed)
        for event in result.events:
            if isinstance(event, RecommendationsOutdated):
                counts[event.cause] += event.count
        return result.state

    not_counted = {  # already outdated or kept before the press: never in `skipped`
        rec.id
        for rec in latest.recommendations
        if rec.status == "outdated" or rec.part in state.keep_marks
    }
    replayed = fold.replay()
    current = _revalidate(state, replayed)
    applied: list[int] = []
    skipped: list[ApplyAllSkipped] = []
    for rec_id in [r.id for r in sorted(latest.recommendations, key=lambda r: r.number)]:
        run = latest_run(current)
        assert run is not None and run.id == latest.id
        rec = next(r for r in run.recommendations if r.id == rec_id)
        if applied_step(current, rec.id) is not None:
            continue
        if rec.status == "outdated" and rec.outdated is not None:
            if rec.id not in not_counted:
                skipped.append(ApplyAllSkipped(number=rec.number, cause=rec.outdated.cause))
            continue
        if rec.part in current.keep_marks:  # kept before the press: the fold keeps no part
            continue
        single = ApplyRecommendation(
            command_id=command.command_id,
            base_version=command.base_version,
            recommendation_id=rec.id,
        )
        current = apply_recommendation(current, single, ctx, data, analysis, replayed).state
        fold.add(current.steps[-1])
        replayed = fold.replay()
        current = _revalidate(current, replayed)
        applied.append(rec.number)
    outdated: list[Event] = [
        RecommendationsOutdated(count=counts[cause], cause=cause, round=latest.round)
        for cause in CAUSE_ORDER
        if counts[cause]
    ]
    if not applied:
        # Nothing applied: the press's own revalidate is still kept (its events make the
        # service save it); with nothing outdated either, `current` is the input state.
        return Applied(state=current, events=outdated)
    done = ApplyAllDone(applied=applied, skipped=skipped)
    return Applied(state=current, events=[done, *outdated])


# --- The recommendations view: GET /api/plans/{id}/recommendations (FR-28, FR-29, AD-3) ---


class RunMeta(BaseModel):
    id: str
    round: int
    created_at: AwareDatetime
    created_by: str


class AppliedInfo(BaseModel):
    """The effective move that applied a recommendation: its number, round and where it
    went (the suggested location, or another one chosen with FR-31), with BEST of that
    location in the replayed copy."""

    move_number: int
    round: int
    to_location: str
    to_best: bool


RowStatus = RecommendationStatus
"""A row's view status: the kernel's `recommendation_status` (FR-32, AD-7)."""

ViewOutdatedCause = Literal[OutdatedCause, "moved_back"]
"""The stored causes plus the derived `moved_back`."""


class OutdatedInfo(BaseModel):
    """Why a recommendation is outdated: the stored cause, or the derived `moved_back` (an
    applied move that FR-34 removed). Only the fields of the cause are set, the rest are
    None: `location` and `move_number` for `filled`, `partner` and `aisle` for
    `partner_aisle`, `move_number` for `moved_back`."""

    cause: ViewOutdatedCause
    location: str | None
    move_number: int | None
    partner: str | None
    aisle: str | None


RulePurpose = Literal["into_best", "closer_to_column_1", "fills_empty_best"]
"""What a rule 1 move is for (FR-24): a fast-moving part goes into a best location
(`into_best`), a fast-moving part in a best location moves closer to column 1
(`closer_to_column_1`), or a medium-moving part fills an empty best location
(`fills_empty_best`). Derived in the view, never stored."""


class ClassReason(BaseModel):
    """Rules 1 and 2: the part's class, its picks and the class threshold. `purpose` says
    what a rule 1 move is for; None for rule 2. Only a `closer_to_column_1` move has
    `from_column` and `to_column` (FR-28): the column of its from-location and of the
    location the part goes to, counted from 1 as the planner counts them (the kernel's
    column + 1)."""

    kind: Literal["class"] = "class"
    movement_class: MovementClass
    picks: int
    threshold: ClassThreshold
    purpose: RulePurpose | None
    from_column: int | None
    to_column: int | None


class PickGroupReason(BaseModel):
    """Rule 3: the partner, the partner's aisle and the pair's shared jobs."""

    kind: Literal["pick_group"] = "pick_group"
    partner: str
    partner_aisle: str | None
    shared_jobs: int
    min_shared_jobs: int


Reason = Annotated[ClassReason | PickGroupReason, Field(discriminator="kind")]


class RecommendationRow(BaseModel):
    """One recommendation with its status, reason data and the display facts the page
    shows (description, class, picks, BEST of from/to in the replayed copy), so the client
    never computes them (AD-3)."""

    id: str
    number: int
    rule: RecommendationRule
    part: str
    description: str
    movement_class: MovementClass | None
    picks: int | None
    from_location: str
    to_location: str
    from_best: bool
    to_best: bool
    status: RowStatus
    applied: AppliedInfo | None
    outdated: OutdatedInfo | None
    reason: Reason | None


class NoSpaceCause(BaseModel):
    """Where the rule looked: rule 1 any best location, rule 2 any location outside best
    ones, rule 3 the partner's `aisle` (outside best ones for a slow or dead mover)."""

    rule: RecommendationRule
    aisle: str | None
    outside_best: bool


class NoSpaceRow(BaseModel):
    """A "no space" entry with the part's display facts and its current location in the
    replayed copy (None when it holds no stock), plus whether that location is best."""

    part: str
    rule: RecommendationRule
    description: str
    movement_class: MovementClass | None
    picks: int | None
    from_location: str | None
    from_best: bool
    reason: Reason | None
    cause: NoSpaceCause
    kept_in_place: bool


class KeptPartRow(BaseModel):
    """A kept part with neither a `kept` recommendation row nor a kept "no space" row in the
    latest run, with its display facts and its current location in the replayed copy (None
    when it holds no stock), plus whether that location is best (FR-32)."""

    part: str
    description: str
    movement_class: MovementClass | None
    picks: int | None
    from_location: str | None
    from_best: bool


class RecentMove(BaseModel):
    """One effective move of the planning copy (FR-34), as the detail's "Moves in the
    planning copy" lists it (Story 10.5)."""

    move_number: int
    part: str
    rule: Rule
    round: int
    from_location: str
    to_location: str


RECENT_MOVES = 3
"""How many effective moves `recent_moves` holds."""


class RecommendationsView(BaseModel):
    """The latest run's rows and the kept parts without a kept row. Kept recommendation rows,
    kept "no space" rows and `kept_parts` together hold exactly one entry per keep mark.
    `recent_moves` is the last effective moves of the replay, newest first."""

    version: int
    run: RunMeta | None
    recommendations: list[RecommendationRow]
    no_space: list[NoSpaceRow]
    kept_parts: list[KeptPartRow]
    recent_moves: list[RecentMove]


def _recent_moves(replayed: Replay) -> list[RecentMove]:
    """The last `RECENT_MOVES` effective moves (FR-34), highest move number first."""
    newest = sorted(replayed.moves, key=lambda move: move.move_number, reverse=True)
    return [
        RecentMove(
            move_number=move.move_number,
            part=move.part,
            rule=move.rule,
            round=move.round,
            from_location=move.from_location,
            to_location=move.to_location,
        )
        for move in newest[:RECENT_MOVES]
    ]


def _purpose(
    rule: RecommendationRule, movement_class: MovementClass, closer: bool
) -> RulePurpose | None:
    """What a move of `rule` is for (FR-24): rule 1 only. A medium-moving part fills an
    empty best location; a fast-moving part moves closer to column 1 when `closer` (its
    from-location is best now and the suggested location is in a lower column); any other
    part moves into a best location."""
    if rule != "rule_1":
        return None
    if movement_class == "medium":
        return "fills_empty_best"
    if movement_class == "fast" and closer:
        return "closer_to_column_1"
    return "into_best"


@dataclass(frozen=True)
class _Columns:
    """A move out of a best location into a lower column: both columns, counted from 1, or
    None when the part has since gone on to a location that is not in a lower column."""

    from_column: int | None
    to_column: int | None


def _class_reason(
    analysis: Analysis, rule: RecommendationRule, part: str, closer: _Columns | None
) -> ClassReason | None:
    facts = analysis.parts.get(part)
    if facts is None:
        return None
    purpose = _purpose(rule, facts.movement_class, closer is not None)
    shown = closer if purpose == "closer_to_column_1" else None
    return ClassReason(
        movement_class=facts.movement_class,
        picks=facts.picks,
        threshold=class_threshold(analysis.settings, facts.movement_class),
        purpose=purpose,
        from_column=shown.from_column if shown is not None else None,
        to_column=shown.to_column if shown is not None else None,
    )


def _pick_group_reason(
    analysis: Analysis, part: str, partner: str | None, partner_aisle: str | None
) -> PickGroupReason | None:
    """None for a legacy rule 3 entry without a stored partner."""
    if partner is None:
        return None
    group = next((g for g in analysis.pick_groups if {g.part_a, g.part_b} == {part, partner}), None)
    if group is None:
        return None
    return PickGroupReason(
        partner=partner,
        partner_aisle=partner_aisle,
        shared_jobs=group.shared_jobs,
        min_shared_jobs=analysis.settings.pick_group_min_shared_jobs,
    )


def _reason(
    analysis: Analysis,
    rule: RecommendationRule,
    part: str,
    partner: str | None,
    partner_aisle: str | None,
    closer: _Columns | None,
) -> ClassReason | PickGroupReason | None:
    """The reason data of a row. `closer` is set when the move takes a part out of a best
    location into a lower column; it decides the purpose of a rule 1 move."""
    if rule == "rule_3":
        return _pick_group_reason(analysis, part, partner, partner_aisle)
    return _class_reason(analysis, rule, part, closer)


def _status(
    state: PlanState, replayed: Replay, rec: Recommendation, partner_aisle: str
) -> tuple[RowStatus, AppliedInfo | None, OutdatedInfo | None]:
    derived = recommendation_status(state, replayed.moves, rec)
    if derived.move is not None:
        move = derived.move
        applied = AppliedInfo(
            move_number=move.move_number,
            round=move.round,
            to_location=move.to_location,
            to_best=is_best(replayed.copy, move.to_location, state.best_marks),
        )
        return "applied", applied, None
    if derived.step is not None:
        moved_back = OutdatedInfo(
            cause="moved_back",
            location=None,
            move_number=derived.step.move_number,
            partner=None,
            aisle=None,
        )
        return "outdated", None, moved_back
    if derived.status == "outdated" and rec.outdated is not None:
        stored = rec.outdated
        partner_cause = stored.cause == "partner_aisle"
        info = OutdatedInfo(
            cause=stored.cause,
            location=stored.location,
            move_number=stored.move_number,
            partner=rec.partner if partner_cause else None,
            aisle=partner_aisle if partner_cause else None,
        )
        return "outdated", None, info
    return derived.status, None, None


class _PartFacts(BaseModel):
    description: str
    movement_class: MovementClass | None
    picks: int | None


def _part_facts(data: ImportData, analysis: Analysis, part: str) -> _PartFacts:
    facts = analysis.parts.get(part)
    return _PartFacts(
        description=data.parts.get(part, ""),
        movement_class=facts.movement_class if facts is not None else None,
        picks=facts.picks if facts is not None else None,
    )


def _no_space_row(
    data: ImportData, analysis: Analysis, state: PlanState, replayed: Replay, entry: NoSpace
) -> NoSpaceRow:
    match entry.rule:
        case "rule_1":
            cause = NoSpaceCause(rule="rule_1", aisle=None, outside_best=False)
        case "rule_2":
            cause = NoSpaceCause(rule="rule_2", aisle=None, outside_best=True)
        case "rule_3":
            slow = _movement_class(analysis, entry.part) in SLOW_MOVING_CLASSES
            cause = NoSpaceCause(rule="rule_3", aisle=entry.aisle, outside_best=slow)
        case _:
            assert_never(entry.rule)
    location = current_location(replayed.copy, entry.part)
    return NoSpaceRow(
        part=entry.part,
        rule=entry.rule,
        **_part_facts(data, analysis, entry.part).model_dump(),
        from_location=location,
        from_best=location is not None and is_best(replayed.copy, location, state.best_marks),
        # "No space" under rule 1 is always a fast-moving part on its way into a best location.
        reason=_reason(analysis, entry.rule, entry.part, entry.partner, entry.aisle, None),
        cause=cause,
        kept_in_place=entry.part in state.keep_marks,
    )


def _kept_parts(
    data: ImportData, analysis: Analysis, state: PlanState, replayed: Replay, shown: set[str]
) -> list[KeptPartRow]:
    """The kept parts not in `shown` (the parts with a kept row), in part-number order."""
    rows = []
    for part in part_number_order(state.keep_marks):
        if part in shown:
            continue
        location = current_location(replayed.copy, part)
        rows.append(
            KeptPartRow(
                part=part,
                **_part_facts(data, analysis, part).model_dump(),
                from_location=location,
                from_best=location is not None
                and is_best(replayed.copy, location, state.best_marks),
            )
        )
    return rows


def _closer(
    copy: PlanningCopy, rec: Recommendation, from_best: bool, applied: AppliedInfo | None
) -> _Columns | None:
    """The columns of `rec`'s move when it takes the part out of a best location (`from_best`)
    into a lower column, else None. Whether it does is judged on the suggested location; the
    to-column shown is the one the part goes to: the applied move's to-location when `rec`
    is applied, else the suggested one."""
    if not from_best:
        return None
    columns = copy.columns
    from_column = columns.of(rec.from_location)
    if not columns.of(rec.to_location) < from_column:
        return None
    goes_to = applied.to_location if applied is not None else rec.to_location
    if not columns.of(goes_to) < from_column:
        # Moved on by hand after it was applied (FR-34): no "closer" numbers to show.
        return _Columns(from_column=None, to_column=None)
    return _Columns(from_column=from_column + 1, to_column=columns.of(goes_to) + 1)


def build_recommendations_view(
    data: ImportData, analysis: Analysis, state: PlanState, version: int
) -> RecommendationsView:
    """The latest run's recommendations and "no space" entries in stored order, each with
    its status and reason data, and the kept parts without a kept row, from one replay
    (FR-28, FR-29, FR-32, AD-3). Read-only."""
    latest = latest_run(state)
    replayed = replay(data, state.steps)
    if latest is None:
        return RecommendationsView(
            version=version,
            run=None,
            recommendations=[],
            no_space=[],
            kept_parts=_kept_parts(data, analysis, state, replayed, set()),
            recent_moves=_recent_moves(replayed),
        )
    rows = []
    for rec in latest.recommendations:
        target_aisle = aisle_of(replayed.copy, rec.to_location)
        status, applied, outdated = _status(state, replayed, rec, target_aisle)
        from_best = is_best(replayed.copy, rec.from_location, state.best_marks)
        closer = _closer(replayed.copy, rec, from_best, applied)
        rows.append(
            RecommendationRow(
                id=rec.id,
                number=rec.number,
                rule=rec.rule,
                part=rec.part,
                **_part_facts(data, analysis, rec.part).model_dump(),
                from_location=rec.from_location,
                to_location=rec.to_location,
                from_best=from_best,
                to_best=is_best(replayed.copy, rec.to_location, state.best_marks),
                status=status,
                applied=applied,
                outdated=outdated,
                reason=_reason(analysis, rec.rule, rec.part, rec.partner, target_aisle, closer),
            )
        )
    no_space = [_no_space_row(data, analysis, state, replayed, entry) for entry in latest.no_space]
    shown = {row.part for row in rows if row.status == "kept"}
    shown |= {row.part for row in no_space if row.kept_in_place}
    return RecommendationsView(
        version=version,
        run=RunMeta(
            id=latest.id,
            round=latest.round,
            created_at=latest.created_at,
            created_by=latest.created_by,
        ),
        recommendations=rows,
        no_space=no_space,
        kept_parts=_kept_parts(data, analysis, state, replayed, shown),
        recent_moves=_recent_moves(replayed),
    )


# --- Other locations: GET /api/plans/{id}/recommendations/{rec_id}/other-locations (FR-31) ---


class OtherLocation(LocationRef):
    """A location of the allowed set. `targeted_by` is the number of the open recommendation
    of the latest run that suggests this location (choosing it outdates that one), or None."""

    targeted_by: int | None


class OtherLocationsView(BaseModel):
    """FR-31's allowed set for one recommendation, in location-code order; empty when the
    recommendation is unknown or cannot be applied."""

    version: int
    recommendation_id: str
    locations: list[OtherLocation]


def _open_targets(state: PlanState) -> dict[str, int]:
    """Suggested location -> recommendation number, for the latest run's recommendations with
    stored status `open` that no step references. A kept part's open recommendation counts:
    its target is still taken from it. A run suggests a location once (FR-27); should two
    name one, the lowest number is kept."""
    latest = latest_run(state)
    if latest is None:
        return {}
    applied = {step.recommendation_id for step in state.steps}  # `applied_step`, for all
    targets: dict[str, int] = {}
    for rec in sorted(latest.recommendations, key=lambda rec: rec.number):
        if rec.status == "open" and rec.id not in applied:
            targets.setdefault(rec.to_location, rec.number)
    return targets


def build_other_locations_view(
    data: ImportData, analysis: Analysis, state: PlanState, version: int, recommendation_id: str
) -> OtherLocationsView:
    """The allowed set of `other_locations` as wire references, each with the number of the
    other open recommendation that suggests it (FR-31, AD-3). Read-only."""
    replayed = replay(data, state.steps)
    codes = other_locations(data, analysis, state, recommendation_id, replayed)
    targets = _open_targets(state) if codes else {}
    return OtherLocationsView(
        version=version,
        recommendation_id=recommendation_id,
        locations=[
            OtherLocation(
                **location_ref(replayed.copy, code, state.best_marks).model_dump(),
                targeted_by=targets.get(code),
            )
            for code in codes
        ],
    )
