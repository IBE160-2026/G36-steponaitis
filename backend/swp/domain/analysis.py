"""Kernel: analysis settings and the per-plan analysis snapshot (FR-18, AD-4).

`parts` (picks and class) and `pick_groups` are filled by the classify and pick_groups
slices, composed in `domain.analyze`: when the plan is created, and again when the plan's
settings are changed (`set_analysis_settings`).
"""

import calendar
from datetime import date
from typing import Literal, Self

from pydantic import BaseModel, PositiveInt, model_validator

from swp.domain.errors import FieldError

MovementClass = Literal["fast", "medium", "slow", "dead"]

SLOW_MOVING_CLASSES: frozenset[MovementClass] = frozenset({"slow", "dead"})
"""The slow-moving classes: rule 2 moves them out of best locations, rule 3 never into one."""


MEDIUM_NOT_BELOW_FAST = "The medium-moving limit must be lower than the fast-moving limit."
SLOW_NOT_BELOW_MEDIUM = "The slow-moving limit must be lower than the medium-moving limit."


def class_limit_errors(fast: int, medium: int, slow: int) -> list[FieldError]:
    """What breaks fast > medium > slow, one error per limit that is not below the one above
    it; empty when the limits descend. The one implementation of the order rule (FR-18)."""
    errors: list[FieldError] = []
    if medium >= fast:
        errors.append(FieldError(field="medium_min_picks", message=MEDIUM_NOT_BELOW_FAST))
    if slow >= medium:
        errors.append(FieldError(field="slow_min_picks", message=SLOW_NOT_BELOW_MEDIUM))
    return errors


class AnalysisSettings(BaseModel):
    """The analysis settings of one plan: a new plan takes them from
    `backend/settings/analysis.toml`, and the planner can change the class limits and the
    pick-group minimum on the plan while it has no run and no move (FR-18)."""

    period_months: PositiveInt
    fast_min_picks: PositiveInt
    medium_min_picks: PositiveInt
    slow_min_picks: PositiveInt
    pick_group_min_shared_jobs: PositiveInt

    @model_validator(mode="after")
    def _class_limits_descend(self) -> Self:
        if class_limit_errors(self.fast_min_picks, self.medium_min_picks, self.slow_min_picks):
            raise ValueError("Class limits must satisfy fast > medium > slow.")
        return self


class PartAnalysis(BaseModel):
    picks: int
    movement_class: MovementClass


class ClassThreshold(BaseModel):
    """The pick limits of a movement class; `max_picks` is None for the open-ended class."""

    min_picks: int
    max_picks: int | None


def class_threshold(settings: AnalysisSettings, movement_class: MovementClass) -> ClassThreshold:
    """The limits of `movement_class` from the plan's settings snapshot (never hard-coded)."""
    if movement_class == "fast":
        return ClassThreshold(min_picks=settings.fast_min_picks, max_picks=None)
    if movement_class == "medium":
        return ClassThreshold(
            min_picks=settings.medium_min_picks, max_picks=settings.fast_min_picks - 1
        )
    if movement_class == "slow":
        return ClassThreshold(
            min_picks=settings.slow_min_picks, max_picks=settings.medium_min_picks - 1
        )
    return ClassThreshold(min_picks=0, max_picks=settings.slow_min_picks - 1)


class PickGroup(BaseModel):
    part_a: str
    part_b: str
    shared_jobs: int


class Analysis(BaseModel):
    schema_version: int = 1
    settings: AnalysisSettings
    period_start: date
    period_end: date
    parts: dict[str, PartAnalysis] = {}
    pick_groups: list[PickGroup] = []


def period_for(data_as_of: date, months: int) -> tuple[date, date]:
    """The analysis period: it ends on `data_as_of` and starts the day after the same date
    `months` earlier (day clamped to the month end)."""
    if months < 1:
        raise ValueError("months must be positive")
    index = data_as_of.year * 12 + (data_as_of.month - 1) - months
    year, month = divmod(index, 12)
    month += 1
    day = min(data_as_of.day, calendar.monthrange(year, month)[1])
    start = date.fromordinal(date(year, month, day).toordinal() + 1)
    return start, data_as_of


def build_analysis(data_as_of: date, settings: AnalysisSettings) -> Analysis:
    """The analysis of a new plan: settings snapshot and period.

    `parts` and `pick_groups` are filled by `domain.analyze.analyze`.
    """
    start, end = period_for(data_as_of, settings.period_months)
    return Analysis(settings=settings, period_start=start, period_end=end)
