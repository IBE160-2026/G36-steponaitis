"""Slice: best-location mark commands (FR-21, AD-4). Marks are named by value."""

from typing import assert_never

from swp.domain.commands import (
    Applied,
    ClearBestMarks,
    CommandContext,
    Event,
    MarkRemoved,
    MarkSet,
    RemoveBestMark,
    RemoveBestMarks,
    SetBestMark,
    SetBestMarks,
)
from swp.domain.errors import DomainError
from swp.domain.import_data import ImportData
from swp.domain.planning import mark_covers
from swp.domain.state import BestMark, LevelMark, PlanState


def _covers_nothing(mark: BestMark) -> str:
    """The `validation_failed` message for a mark that covers no location of the import."""
    match mark.kind:
        case "aisle":
            return f"Aisle {mark.aisle} has no locations."
        case "level" if mark.aisle is None:
            return f"No aisle has level {mark.level}."
        case "level":
            return f"Aisle {mark.aisle} has no level {mark.level}."
        case "location":
            return f"Location {mark.location} does not exist."
        case _:
            assert_never(mark)


def _covers_any(mark: BestMark, data: ImportData) -> bool:
    """Whether `mark` covers at least one location of the import."""
    if mark.kind == "location":
        return mark.location in data.locations
    return any(mark_covers(mark, code, loc) for code, loc in data.locations.items())


def _set(state: PlanState, wanted: list[BestMark], data: ImportData) -> Applied:
    """Add the marks of `wanted` the plan does not have, in order; one `mark_set` each."""
    have = set(state.best_marks)
    added = [mark for mark in dict.fromkeys(wanted) if mark not in have]
    if not added:
        return Applied(state=state)
    for mark in added:
        if not _covers_any(mark, data):
            raise DomainError("validation_failed", _covers_nothing(mark))
    return Applied(
        state=state.model_copy(update={"best_marks": [*state.best_marks, *added]}),
        events=[MarkSet(mark=mark) for mark in added],
    )


def _remove(state: PlanState, unwanted: list[BestMark]) -> Applied:
    """Remove the marks of `unwanted` the plan has; one `mark_removed` each, in plan order."""
    gone = set(unwanted)
    removed = [mark for mark in state.best_marks if mark in gone]
    if not removed:
        return Applied(state=state)
    marks = [mark for mark in state.best_marks if mark not in gone]
    return Applied(
        state=state.model_copy(update={"best_marks": marks}),
        events=[MarkRemoved(mark=mark) for mark in removed],
    )


def set_best_mark(
    state: PlanState, command: SetBestMark, _ctx: CommandContext, data: ImportData
) -> Applied:
    """Add the mark; a mark that already exists is a no-op. A mark that covers no location
    of the import is rejected with `validation_failed` (FR-21)."""
    return _set(state, [command.mark], data)


def remove_best_mark(state: PlanState, command: RemoveBestMark, _ctx: CommandContext) -> Applied:
    """Remove the mark; a mark that does not exist is a no-op."""
    return _remove(state, [command.mark])


def set_best_marks(
    state: PlanState, command: SetBestMarks, _ctx: CommandContext, data: ImportData
) -> Applied:
    """Add every mark the plan does not have yet, as one change; marks that exist (or repeat
    in the command) are skipped. One new mark that covers no location of the import rejects
    the whole command with `validation_failed`, and nothing is added (FR-21)."""
    return _set(state, command.marks, data)


def remove_best_marks(state: PlanState, command: RemoveBestMarks, _ctx: CommandContext) -> Applied:
    """Remove every mark the plan has, as one change; marks that do not exist are skipped."""
    return _remove(state, command.marks)


def _in_aisle(mark: BestMark, aisle: str, levels: set[str], data: ImportData) -> bool:
    """Whether `mark` makes a location of `aisle` best (`levels`: the levels of the aisle).
    An aisle mark or a one-aisle level mark of `aisle` always counts."""
    match mark.kind:
        case "aisle":
            return mark.aisle == aisle
        case "level" if mark.aisle is None:
            return mark.level in levels
        case "level":
            return mark.aisle == aisle
        case "location":
            location = data.locations.get(mark.location)
            return location is not None and location.aisle == aisle
        case _:
            assert_never(mark)


def clear_best_marks(
    state: PlanState, command: ClearBestMarks, _ctx: CommandContext, data: ImportData
) -> Applied:
    """Reset the best locations as one change. Without `aisle`: remove every mark. With
    `aisle`: remove every mark that makes a location of that aisle best, so none of its
    locations is best afterwards. A level mark in all aisles that covers the aisle is replaced,
    in its place, by one level mark for each other aisle with that level, so the other aisles
    keep their best locations. Nothing to remove is a no-op."""
    if command.aisle is None:
        return _remove(state, state.best_marks)
    aisle = command.aisle
    levels = {loc.level for loc in data.locations.values() if loc.aisle == aisle}
    have = set(state.best_marks)
    marks: list[BestMark] = []
    events: list[Event] = []
    for mark in state.best_marks:
        if not _in_aisle(mark, aisle, levels, data):
            marks.append(mark)
            continue
        events.append(MarkRemoved(mark=mark))
        if mark.kind != "level" or mark.aisle is not None:
            continue
        others = dict.fromkeys(
            loc.aisle
            for loc in data.locations.values()
            if loc.level == mark.level and loc.aisle != aisle
        )
        for other in others:
            split = LevelMark(level=mark.level, aisle=other)
            if split not in have:
                have.add(split)
                marks.append(split)
                events.append(MarkSet(mark=split))
    if not events:
        return Applied(state=state)
    return Applied(state=state.model_copy(update={"best_marks": marks}), events=events)
