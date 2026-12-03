"""The plan's analysis as one composition, and the command that changes its settings (FR-18).

Not a slice: `classify` and `pick_groups` are slices that never import each other, so they
are composed here, as `domain.apply` composes the command slices. Plan creation
(`app.plans`) and `set_analysis_settings` both build the analysis through `analyze`, so a
plan's classes and pick groups always come from one implementation.
"""

from swp.domain.analysis import Analysis, AnalysisSettings, class_limit_errors
from swp.domain.classify import classify_parts
from swp.domain.commands import Applied, CommandContext, SetAnalysisSettings, SettingsChanged
from swp.domain.errors import DomainError
from swp.domain.import_data import ImportData
from swp.domain.pick_groups import find_pick_groups
from swp.domain.planning import has_work
from swp.domain.state import PlanState

SETTINGS_LOCKED = "Reset the plan before you change the settings."


def analyze(data: ImportData, base: Analysis) -> Analysis:
    """`base` (its settings and period) with the picks and class of every Inventory part and
    every pick group computed from `data`."""
    return base.model_copy(
        update={
            "parts": classify_parts(data, base),
            "pick_groups": find_pick_groups(data, base),
        }
    )


def set_analysis_settings(
    state: PlanState,
    command: SetAnalysisSettings,
    _ctx: CommandContext,
    data: ImportData,
    analysis: Analysis,
) -> Applied:
    """Store the command's class limits and pick-group minimum on the plan and compute its
    analysis again from the import; the period stays as stored.

    Limits that do not satisfy fast > medium > slow are refused with `validation_failed`, and
    a plan with a run or a step with `command_rejected`. The same values as stored are a
    no-op (no events). The state is never changed.
    """
    errors = class_limit_errors(
        command.fast_min_picks, command.medium_min_picks, command.slow_min_picks
    )
    if errors:
        raise DomainError(
            "validation_failed", errors[0]["message"], [dict(error) for error in errors]
        )
    if has_work(state):
        raise DomainError("command_rejected", SETTINGS_LOCKED)
    settings = AnalysisSettings(
        period_months=analysis.settings.period_months,
        fast_min_picks=command.fast_min_picks,
        medium_min_picks=command.medium_min_picks,
        slow_min_picks=command.slow_min_picks,
        pick_group_min_shared_jobs=command.pick_group_min_shared_jobs,
    )
    if settings == analysis.settings:
        return Applied(state=state)
    after = analyze(data, analysis.model_copy(update={"settings": settings}))
    reclassified = sum(
        1
        for part, row in after.parts.items()
        if part not in analysis.parts or analysis.parts[part].movement_class != row.movement_class
    )
    return Applied(
        state=state,
        events=[
            SettingsChanged(parts_reclassified=reclassified, pick_groups=len(after.pick_groups))
        ],
        analysis=after,
    )
