"""The plan summary view behind GET /api/plans/{id} (FR-7, FR-9, FR-18, AD-3, AD-13).

Pure: built from the stored plan's fields; it never writes. Recommendations is checked
when the latest run has no open recommendation left and none that an undo or a
best-location marks change outdated (`recommendations_done`, UX-DR6). Categories and move
list are never checked and carry no count: the category rules are shared by every plan, and
the move list is the flow's output.
Overview and before/after are plan views, not flow steps.
"""

import uuid
from datetime import date
from typing import Literal

from pydantic import AwareDatetime, BaseModel

from swp.domain.analysis import Analysis, AnalysisSettings
from swp.domain.planning import (
    PlanningCopy,
    StepOutcome,
    UndoPreview,
    best_counts,
    current_round,
    has_work,
    latest_run,
    open_recommendations,
    undo_preview,
)
from swp.domain.state import OutdatedCause, PlanState

StepKey = Literal[
    "locations",
    "best-locations",
    "recommendations",
    "categories",
    "pick-groups",
    "parts",
    "move-list",
]

STEP_KEYS: tuple[StepKey, ...] = (
    "locations",
    "best-locations",
    "recommendations",
    "categories",
    "pick-groups",
    "parts",
    "move-list",
)


class ClassCounts(BaseModel):
    fast: int
    medium: int
    slow: int
    dead: int


class StepSummary(BaseModel):
    key: StepKey
    checked: bool
    count: int | None


class PlanSummary(BaseModel):
    id: uuid.UUID
    name: str
    import_id: uuid.UUID
    data_as_of: date
    uploaded_at: AwareDatetime
    created_by: str
    created_at: AwareDatetime
    last_edited_by: str
    last_edited_at: AwareDatetime
    version: int
    current_round: int
    settings: AnalysisSettings
    settings_editable: bool
    """False once the plan has a run or a step: the settings are then locked until Reset, or
    until every move is undone on a plan without a run (FR-18)."""
    period_start: date
    period_end: date
    class_counts: ClassCounts
    best_locations: int
    empty_best_locations: int
    apply_all_count: int
    kept_in_place: int
    move_count: int
    undo_preview: UndoPreview | None
    steps: list[StepSummary]


def class_counts(analysis: Analysis) -> ClassCounts:
    counts = {"fast": 0, "medium": 0, "slow": 0, "dead": 0}
    for part in analysis.parts.values():
        counts[part.movement_class] += 1
    return ClassCounts(**counts)


def apply_all_count(state: PlanState) -> int:
    """Open recommendations of the latest run minus kept ones (FR-30, AD-3)."""
    return sum(1 for rec in open_recommendations(state) if rec.part not in state.keep_marks)


#: Outdated causes that leave the Recommendations step unchecked until the next run.
RERUN_CAUSES: frozenset[OutdatedCause] = frozenset({"undo", "marks"})


def recommendations_done(state: PlanState) -> bool:
    """The Recommendations check (UX-DR6, epic-7 retro item 59): the latest run exists, has
    no open recommendation (kept ones included) and none outdated by an undo or by a
    best-location marks change. Either one leaves the run resting on moves or marks that no
    longer hold, so only the next run settles it; the other outdated causes (`moved`,
    `filled`, `partner_aisle`) settle a recommendation."""
    latest = latest_run(state)
    if latest is None or open_recommendations(state):
        return False
    return not any(
        rec.outdated is not None and rec.outdated.cause in RERUN_CAUSES
        for rec in latest.recommendations
    )


def steps(
    analysis: Analysis,
    state: PlanState,
    *,
    location_count: int,
    part_count: int,
    best_count: int,
) -> list[StepSummary]:
    """The seven flow steps in order with their check state and count (M1 rules;
    Recommendations by `recommendations_done`). Best
    locations is checked when the marks cover at least one location (`best_count`, FR-21)."""
    checked: dict[StepKey, bool] = {
        "locations": True,
        "best-locations": best_count > 0,
        "recommendations": recommendations_done(state),
        "pick-groups": True,
        "parts": True,
    }
    counts: dict[StepKey, int] = {
        "parts": part_count,
        "locations": location_count,
        "pick-groups": len(analysis.pick_groups),
    }
    return [
        StepSummary(key=key, checked=checked.get(key, False), count=counts.get(key))
        for key in STEP_KEYS
    ]


def build_summary(
    *,
    id: uuid.UUID,
    name: str,
    import_id: uuid.UUID,
    data_as_of: date,
    uploaded_at: AwareDatetime,
    created_by: str,
    created_at: AwareDatetime,
    last_edited_by: str,
    last_edited_at: AwareDatetime,
    version: int,
    analysis: Analysis,
    state: PlanState,
    copy: PlanningCopy,
    last_step: StepOutcome | None,
    move_count: int,
    location_count: int,
    part_count: int,
) -> PlanSummary:
    """The summary of one plan from its stored fields, analysis, state, and the planning
    copy, last-step outcome and effective move count of one replay of its steps (AD-3, AD-5)."""
    best = best_counts(copy, state.best_marks)
    return PlanSummary(
        id=id,
        name=name,
        import_id=import_id,
        data_as_of=data_as_of,
        uploaded_at=uploaded_at,
        created_by=created_by,
        created_at=created_at,
        last_edited_by=last_edited_by,
        last_edited_at=last_edited_at,
        version=version,
        current_round=current_round(state),
        settings=analysis.settings,
        settings_editable=not has_work(state),
        period_start=analysis.period_start,
        period_end=analysis.period_end,
        class_counts=class_counts(analysis),
        best_locations=best.best,
        empty_best_locations=best.empty,
        apply_all_count=apply_all_count(state),
        kept_in_place=len(state.keep_marks),
        move_count=move_count,
        undo_preview=undo_preview(last_step),
        steps=steps(
            analysis,
            state,
            location_count=location_count,
            part_count=part_count,
            best_count=best.best,
        ),
    )
