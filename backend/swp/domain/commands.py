"""Kernel: the closed command and event unions, the command context and result (AD-6, AD-13).

Every plan change is one of these commands, sent to `POST /api/plans/{id}/commands`. Later
slices add their command and event types here and their handlers in their own modules.
"""

import uuid
from typing import Annotated, Literal

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field

from swp.domain.analysis import Analysis
from swp.domain.planning import UndoPreview
from swp.domain.state import (
    AisleMark,
    BestMark,
    LevelMark,
    OutdatedCause,
    PlanState,
    Rule,
)
from swp.domain.values import CODE_MAX_LENGTH


class CategoryTables(BaseModel):
    """The global category tables a category command is judged against (FR-52): the keyword
    rules as (keyword, category) in rule order, and every aisle's categories. The command
    service reads them; the domain never reads storage (AD-1)."""

    model_config = ConfigDict(frozen=True)

    rules: list[tuple[str, str]]
    aisle_categories: dict[str, list[str]]


class CommandContext(BaseModel):
    """Time and user of a command; the domain never reads a clock (AD-1). `categories` is
    set only for a command that needs the category tables (`move_to_categories`)."""

    model_config = ConfigDict(frozen=True)

    now: AwareDatetime
    user: str
    categories: CategoryTables | None = None


def _short_mark(mark: BestMark) -> BestMark:
    """Reject a mark whose aisle, level or location code is longer than CODE_MAX_LENGTH."""
    if isinstance(mark, AisleMark):
        codes = [mark.aisle]
    elif isinstance(mark, LevelMark):
        codes = [mark.level, mark.aisle or ""]
    else:
        codes = [mark.location]
    if any(len(code) > CODE_MAX_LENGTH for code in codes):
        raise ValueError(f"A mark code can be at most {CODE_MAX_LENGTH} characters.")
    return mark


class SetBestMark(BaseModel):
    """Set a best-location mark (FR-21); its codes are limited like part and location codes.
    `RemoveBestMark` has no limit, so a mark stored before the limit can still be removed."""

    type: Literal["set_best_mark"] = "set_best_mark"
    command_id: uuid.UUID
    base_version: int
    mark: Annotated[BestMark, AfterValidator(_short_mark)]


class RemoveBestMark(BaseModel):
    type: Literal["remove_best_mark"] = "remove_best_mark"
    command_id: uuid.UUID
    base_version: int
    mark: BestMark


MAX_MARKS = 10_000
"""A defensive bound on the marks of one command, far above one aisle wall's locations."""


class SetBestMarks(BaseModel):
    """Set several best-location marks as one change (FR-21): a drag over the marking wall.
    All or nothing: one mark that covers no location rejects the whole command."""

    type: Literal["set_best_marks"] = "set_best_marks"
    command_id: uuid.UUID
    base_version: int
    marks: list[Annotated[BestMark, AfterValidator(_short_mark)]] = Field(
        min_length=1, max_length=MAX_MARKS
    )


class RemoveBestMarks(BaseModel):
    """Remove several best-location marks as one change (FR-21)."""

    type: Literal["remove_best_marks"] = "remove_best_marks"
    command_id: uuid.UUID
    base_version: int
    marks: list[BestMark] = Field(min_length=1, max_length=MAX_MARKS)


class ClearBestMarks(BaseModel):
    """Reset the best locations as one change (FR-21): every mark of the plan, or with `aisle`
    only what makes a location of that aisle best. No code limit, as for `RemoveBestMark`."""

    type: Literal["clear_best_marks"] = "clear_best_marks"
    command_id: uuid.UUID
    base_version: int
    aisle: str | None = None


class ManualMove(BaseModel):
    """Move all of `part`'s stock at `from` to `to` (FR-33); on the wire `from` and `to`."""

    model_config = ConfigDict(populate_by_name=True)

    type: Literal["manual_move"] = "manual_move"
    command_id: uuid.UUID
    base_version: int
    part: str = Field(max_length=CODE_MAX_LENGTH)
    from_location: str = Field(alias="from", max_length=CODE_MAX_LENGTH)
    to_location: str = Field(alias="to", max_length=CODE_MAX_LENGTH)


MAX_DRAG_PARTS = 100
"""A defensive bound on the parts of one drag command, far above any location's count."""

DragPart = Annotated[str, Field(max_length=CODE_MAX_LENGTH)]


class MoveParts(BaseModel):
    """Drop on an empty location: move each of `parts` from `from` to `to` (FR-51, AD-16)."""

    model_config = ConfigDict(populate_by_name=True)

    type: Literal["move_parts"] = "move_parts"
    command_id: uuid.UUID
    base_version: int
    from_location: str = Field(alias="from", max_length=CODE_MAX_LENGTH)
    to_location: str = Field(alias="to", max_length=CODE_MAX_LENGTH)
    parts: list[DragPart] = Field(max_length=MAX_DRAG_PARTS)


class PutTogether(BaseModel):
    """Drop on an occupied location: move each of `parts` into it beside what it holds
    (FR-51, AD-16)."""

    model_config = ConfigDict(populate_by_name=True)

    type: Literal["put_together"] = "put_together"
    command_id: uuid.UUID
    base_version: int
    from_location: str = Field(alias="from", max_length=CODE_MAX_LENGTH)
    to_location: str = Field(alias="to", max_length=CODE_MAX_LENGTH)
    parts: list[DragPart] = Field(max_length=MAX_DRAG_PARTS)


class Swap(BaseModel):
    """Drop on an occupied location: move `parts` from `from` to `to`, then `back_parts`
    from `to` to `from` (FR-51, AD-16)."""

    model_config = ConfigDict(populate_by_name=True)

    type: Literal["swap"] = "swap"
    command_id: uuid.UUID
    base_version: int
    from_location: str = Field(alias="from", max_length=CODE_MAX_LENGTH)
    to_location: str = Field(alias="to", max_length=CODE_MAX_LENGTH)
    parts: list[DragPart] = Field(max_length=MAX_DRAG_PARTS)
    back_parts: list[DragPart] = Field(max_length=MAX_DRAG_PARTS)


MAX_CATEGORY_MOVES = 25_000
"""A defensive bound on the moves of one category command: the row limit of an import file
(AD-12), which no list of category moves can pass (each move needs its own part)."""


class CategoryMove(BaseModel):
    """One move of a category command: all of `part`'s stock at `from` to `to` (FR-52)."""

    model_config = ConfigDict(populate_by_name=True, frozen=True)

    part: str = Field(min_length=1, max_length=CODE_MAX_LENGTH)
    from_location: str = Field(alias="from", min_length=1, max_length=CODE_MAX_LENGTH)
    to_location: str = Field(alias="to", min_length=1, max_length=CODE_MAX_LENGTH)


class MoveToCategories(BaseModel):
    """Make category moves as one change (FR-52). Each move takes a part that is outside its
    aisle's categories from its current location to a location that is not best, in an aisle
    meant for the part's category, and that holds nothing but the part once the command's
    moves are made (it is empty, or the same command moves away what it holds); it never takes
    a part out of a best location, a kept part, or a part that shares its location. All or
    nothing: one move that breaks a rule rejects the whole command."""

    type: Literal["move_to_categories"] = "move_to_categories"
    command_id: uuid.UUID
    base_version: int
    moves: list[CategoryMove] = Field(min_length=1, max_length=MAX_CATEGORY_MOVES)


class CancelCategoryMoves(BaseModel):
    """Take back category moves as one change (FR-52): each listed move, as it was made
    (`from` → `to`) and still in the plan, moves the part back to `from`. All or nothing."""

    type: Literal["cancel_category_moves"] = "cancel_category_moves"
    command_id: uuid.UUID
    base_version: int
    moves: list[CategoryMove] = Field(min_length=1, max_length=MAX_CATEGORY_MOVES)


class RunRecommendations(BaseModel):
    """Run the recommendation rules on the planning copy as a new round (FR-23)."""

    type: Literal["run"] = "run"
    command_id: uuid.UUID
    base_version: int


class ApplyRecommendation(BaseModel):
    """Apply one recommendation of the latest run as a move (FR-30, AD-7)."""

    type: Literal["apply"] = "apply"
    command_id: uuid.UUID
    base_version: int
    recommendation_id: str = Field(min_length=1, max_length=CODE_MAX_LENGTH)


class ApplyOtherLocation(BaseModel):
    """Apply one recommendation of the latest run as a move to another allowed location
    (FR-31, AD-7); the recommendation itself is never edited."""

    type: Literal["apply_other_location"] = "apply_other_location"
    command_id: uuid.UUID
    base_version: int
    recommendation_id: str = Field(min_length=1, max_length=CODE_MAX_LENGTH)
    to_location: str = Field(min_length=1, max_length=CODE_MAX_LENGTH)


class ApplyAll(BaseModel):
    """Apply every open, not-kept recommendation of the latest run in number order (FR-30)."""

    type: Literal["apply_all"] = "apply_all"
    command_id: uuid.UUID
    base_version: int


class SetKeep(BaseModel):
    """Keep `part` in place: later runs leave it alone and it cannot be applied (FR-32)."""

    type: Literal["set_keep"] = "set_keep"
    command_id: uuid.UUID
    base_version: int
    part: str = Field(min_length=1, max_length=CODE_MAX_LENGTH)


class RemoveKeep(BaseModel):
    """Remove the keep-in-place mark of `part` (FR-32)."""

    type: Literal["remove_keep"] = "remove_keep"
    command_id: uuid.UUID
    base_version: int
    part: str = Field(min_length=1, max_length=CODE_MAX_LENGTH)


class Undo(BaseModel):
    """Undo the last step when its move number is `expected_move_number` (FR-35, AD-5)."""

    type: Literal["undo"] = "undo"
    command_id: uuid.UUID
    base_version: int
    expected_move_number: int = Field(ge=1)


class Reset(BaseModel):
    """Delete every step and run and restart move numbering; marks stay (FR-35, AD-5)."""

    type: Literal["reset"] = "reset"
    command_id: uuid.UUID
    base_version: int


MAX_SETTING = 1_000_000
"""The upper bound of a class limit and of the pick-group minimum in a command (FR-18). It is
a bound on what the planner may type, not on stored settings: `analysis.toml` has none."""

SettingValue = Annotated[int, Field(strict=True, ge=1, le=MAX_SETTING)]
"""A whole number from 1 to MAX_SETTING; text, a fraction and a boolean are refused."""


class SetAnalysisSettings(BaseModel):
    """Change this plan's class limits and pick-group minimum, and compute its classes and
    pick groups again from its import (FR-18). Refused once the plan has a run or a step; the
    period length is not part of it. The limits must satisfy fast > medium > slow."""

    type: Literal["set_analysis_settings"] = "set_analysis_settings"
    command_id: uuid.UUID
    base_version: int
    fast_min_picks: SettingValue
    medium_min_picks: SettingValue
    slow_min_picks: SettingValue
    pick_group_min_shared_jobs: SettingValue


Command = Annotated[
    SetBestMark
    | RemoveBestMark
    | SetBestMarks
    | RemoveBestMarks
    | ClearBestMarks
    | ManualMove
    | MoveParts
    | PutTogether
    | Swap
    | MoveToCategories
    | CancelCategoryMoves
    | RunRecommendations
    | ApplyRecommendation
    | ApplyOtherLocation
    | ApplyAll
    | SetKeep
    | RemoveKeep
    | Undo
    | Reset
    | SetAnalysisSettings,
    Field(discriminator="type"),
]
"""Every command a plan accepts (closed union)."""


class MarkSet(BaseModel):
    type: Literal["mark_set"] = "mark_set"
    mark: BestMark


class MarkRemoved(BaseModel):
    type: Literal["mark_removed"] = "mark_removed"
    mark: BestMark


class KeepSet(BaseModel):
    type: Literal["keep_set"] = "keep_set"
    part: str


class KeepRemoved(BaseModel):
    type: Literal["keep_removed"] = "keep_removed"
    part: str


class MoveMade(BaseModel):
    """A manual move or an applied recommendation became a new effective move (FR-30, FR-33)."""

    type: Literal["move_made"] = "move_made"
    move_number: int
    part: str
    from_location: str
    to_location: str
    rule: Rule
    round: int


class MovesCombined(BaseModel):
    """A manual move was combined into effective move `move_number` (FR-34)."""

    type: Literal["moves_combined"] = "moves_combined"
    move_number: int
    part: str
    from_location: str
    to_location: str
    round: int
    step_move_number: int


class MoveRemoved(BaseModel):
    """A manual move returned the part to `location`: move `move_number` is removed (FR-34)."""

    type: Literal["move_removed"] = "move_removed"
    move_number: int
    part: str
    location: str
    round: int
    step_move_number: int


class SwapMade(BaseModel):
    """A swap was saved as manual steps sharing `swap_id` (FR-51). `move_numbers` are the
    move numbers of the swap's steps that stand as their own move, in step order; a step
    FR-34 combined or removed is left out (its own event reports it), so the list can be
    empty."""

    type: Literal["swap_made"] = "swap_made"
    swap_id: str
    from_location: str
    to_location: str
    move_numbers: list[int]
    round: int


class CategoryMovesDone(BaseModel):
    """`count` parts were moved to an aisle meant for their category, each as one manual step
    (FR-52). `last_move_number` is the move number of the last step; `round` is their round."""

    type: Literal["category_moves_done"] = "category_moves_done"
    count: int
    last_move_number: int
    round: int


class CategoryMovesCancelled(BaseModel):
    """`count` moves were taken back, each as one manual step back to its from-location
    (FR-52). `last_move_number` is the move number of the last step; `round` is their round."""

    type: Literal["category_moves_cancelled"] = "category_moves_cancelled"
    count: int
    last_move_number: int
    round: int


class StepUndone(BaseModel):
    """The last step was undone; `undone` is the undo preview it had (FR-35, AD-5)."""

    type: Literal["step_undone"] = "step_undone"
    undone: UndoPreview


class PlanReset(BaseModel):
    """The plan was reset; `moves_removed` effective moves were deleted (FR-35, AD-5)."""

    type: Literal["plan_reset"] = "plan_reset"
    moves_removed: int


class RunDone(BaseModel):
    """A run made round `round` with this many recommendations and "no space" entries."""

    type: Literal["run_done"] = "run_done"
    round: int
    recommendations: int
    no_space: int


class RecommendationsOutdated(BaseModel):
    """`count` open recommendations of the latest run, round `round`, became outdated by
    `cause` (AD-7)."""

    type: Literal["recommendations_outdated"] = "recommendations_outdated"
    count: int
    cause: OutdatedCause
    round: int = 0  # 0 in results stored before the field existed (recent_commands)


class ApplyAllSkipped(BaseModel):
    """A recommendation the press counted that apply all did not apply: outdated by its own
    revalidate or by an earlier apply of the fold, with the cause. Rows already outdated or
    kept in place before the press are left out. `kept` is no longer emitted; it stays in the
    type for command results stored before 2026-12-07."""

    number: int
    cause: Literal[OutdatedCause, "kept"]


class ApplyAllDone(BaseModel):
    """Apply all applied these recommendation numbers and skipped these (FR-30, AD-6)."""

    type: Literal["apply_all_done"] = "apply_all_done"
    applied: list[int]
    skipped: list[ApplyAllSkipped]


class SettingsChanged(BaseModel):
    """The plan's analysis settings were changed and its analysis computed again (FR-18):
    `parts_reclassified` parts got another movement class, and the plan now has `pick_groups`
    pick groups."""

    type: Literal["settings_changed"] = "settings_changed"
    parts_reclassified: int
    pick_groups: int


Event = Annotated[
    MarkSet
    | MarkRemoved
    | MoveMade
    | MovesCombined
    | MoveRemoved
    | SwapMade
    | CategoryMovesDone
    | CategoryMovesCancelled
    | RunDone
    | RecommendationsOutdated
    | ApplyAllDone
    | KeepSet
    | KeepRemoved
    | StepUndone
    | PlanReset
    | SettingsChanged,
    Field(discriminator="type"),
]
"""Every event a command can produce (closed union)."""


class CommandResult(BaseModel):
    """The response of the command endpoint; also stored in `recent_commands`."""

    version: int
    events: list[Event]


class Applied(BaseModel):
    """The new state and the events of one applied command; no events means a no-op.
    `analysis` is the plan's new analysis when the command changed it
    (`set_analysis_settings`), else None: the stored analysis stands."""

    model_config = ConfigDict(frozen=True)

    state: PlanState
    events: list[Event] = Field(default_factory=list)
    analysis: Analysis | None = None
