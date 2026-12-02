"""Part categories (FR-43, FR-44): keyword rules give each part a category from its description.

A word is a maximal run of characters where `str.isalnum()` is true; everything else is a
boundary. A rule matches when the casefolded words of its keyword appear as a contiguous run in
the casefolded words of the description. Rules are tried in the planner's order and the first
match wins; no match gives no category. The part number is never read: part numbers change.

Aisle categories (FR-45) are global and keyed by the exact Aisle text (stripped, as the import
strips it); categories compare by `category_key`.

Text normalization (epic-13 retro A5): every keyword and category is stored as
`normalize_text(value)` and compared by `category_key` / `keyword_key`, so text that looks the
same is the same.

The category check (FR-46) lists every part whose category is not among the categories of the
aisle of its current location in the planning copy (one `replay`).

The category moves (FR-52) suggest, for each part of the check, a move to a location in an
aisle meant for its category that holds nothing once the list's moves are made: a location
that is empty now, or one another move of the same list empties. One list so moves every part
that can move (`category_plan.plan_moves`). They never touch best locations: a part in a best
location stays, and no part is moved into one. A location that holds several parts is left
alone too: its parts stay, and it is never a to-location. The list
(`build_category_moves_view`) and the `move_to_categories` command judge a move by the same
facts (`_scene`). A category move is saved as an ordinary manual step, so the effective moves,
undo and the move list treat it like any other manual move (FR-33, FR-34).

Pure: no storage, ids or clock here. `swp.app.categories` stores the rules and aisle categories.
"""

import unicodedata
from collections.abc import Collection, Iterable, Mapping, Sequence
from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel, ConfigDict

from swp.domain.analysis import Analysis
from swp.domain.category_plan import Candidate, plan_moves
from swp.domain.commands import (
    Applied,
    CancelCategoryMoves,
    CategoryMove,
    CategoryMovesCancelled,
    CategoryMovesDone,
    CommandContext,
    MoveToCategories,
)
from swp.domain.errors import DomainError, FieldError
from swp.domain.import_data import ImportData
from swp.domain.ordering import (
    aisle_order,
    category_check_order,
    location_order,
    part_number_order,
)
from swp.domain.planning import (
    LocationRef,
    PlanningCopy,
    append_steps,
    current_location,
    current_round,
    is_best,
    listed_parts,
    location_ref,
    planning_copy,
    replay,
    stock_at,
)
from swp.domain.state import PlanState

TEXT_MAX = 64

KEYWORD_EMPTY = "Enter a keyword."
KEYWORD_NO_WORD = "Use letters or numbers in the keyword."
CATEGORY_EMPTY = "Enter a category."
TOO_LONG = f"Use at most {TEXT_MAX} characters."
TEXT_INVALID = "Use letters, numbers and ordinary symbols only."
KEYWORD_TAKEN = "That keyword already has a rule."
AISLE_EMPTY = "Enter an aisle."
CATEGORY_TAKEN = "That category is already on this aisle."


class KeywordRule(BaseModel):
    """One keyword → one category (e.g. "filter" → Filters)."""

    model_config = ConfigDict(frozen=True)

    keyword: str
    category: str


def normalize_text(text: str) -> str:
    """The one text rule for keywords and categories (FR-43, FR-45; epic-13 retro A5).

    In order: drop every format character (Unicode category Cf: zero-width space and joiners,
    soft hyphen, BOM, bidi marks), normalize to NFC, then split on whitespace (`str.isspace`)
    and join the pieces with one ASCII space, which also trims both ends.
    """
    visible = "".join(char for char in text if unicodedata.category(char) != "Cf")
    return " ".join(unicodedata.normalize("NFC", visible).split())


def _continues_word(char: str, current: list[str]) -> bool:
    """A combining mark (category M*) left after NFC stays in the word it follows."""
    return bool(current) and unicodedata.category(char).startswith("M")


def words(text: str) -> tuple[str, ...]:
    """The casefolded words of `normalize_text(text)`: maximal runs of `isalnum` characters
    (a combining mark continues the word it follows)."""
    found: list[str] = []
    current: list[str] = []
    for char in normalize_text(text):
        if char.isalnum() or _continues_word(char, current):
            current.append(char)
        elif current:
            found.append("".join(current).casefold())
            current = []
    if current:
        found.append("".join(current).casefold())
    return tuple(found)


def keyword_key(keyword: str) -> str:
    """The key a keyword is unique by: its casefolded words ("Oil", " oil ", "OIL" are one)."""
    return " ".join(words(keyword))


def _contains(haystack: tuple[str, ...], needle: tuple[str, ...]) -> bool:
    if not needle:
        return False
    width = len(needle)
    return any(haystack[i : i + width] == needle for i in range(len(haystack) - width + 1))


def _category_of_words(
    description_words: tuple[str, ...], rule_words: Sequence[tuple[tuple[str, ...], str]]
) -> str | None:
    for keyword_words, category in rule_words:
        if _contains(description_words, keyword_words):
            return category
    return None


def _rule_words(rules: Iterable[KeywordRule]) -> list[tuple[tuple[str, ...], str]]:
    return [(words(rule.keyword), rule.category) for rule in rules]


def category_of(description: str, rules: Iterable[KeywordRule]) -> str | None:
    """The category of the first rule (in the given order) matching `description`, or None."""
    return _category_of_words(words(description), _rule_words(rules))


def part_categories(
    parts: Mapping[str, str], rules: Iterable[KeywordRule]
) -> dict[str, str | None]:
    """Each part number's category from its description (`ImportData.parts`), or None."""
    rule_words = _rule_words(rules)
    return {
        part: _category_of_words(words(description), rule_words)
        for part, description in parts.items()
    }


def _storable(text: str) -> bool:
    """False for text the database cannot store: NUL or a lone surrogate (from JSON)."""
    if "\x00" in text:
        return False
    try:
        text.encode("utf-8")
    except UnicodeEncodeError:
        return False
    return True


def rule_errors(keyword: str, category: str, taken_keys: Collection[str]) -> list[FieldError]:
    """The failing fields of a keyword rule, in form order (keyword, category).

    Both values are normalized with `normalize_text` first. `taken_keys` are the
    `keyword_key`s of the other rules; the duplicate check runs only when the keyword's own
    format is valid.
    """
    keyword = normalize_text(keyword)
    category = normalize_text(category)
    errors: list[FieldError] = []
    keyword_message: str | None = None
    if not keyword:
        keyword_message = KEYWORD_EMPTY
    elif len(keyword) > TEXT_MAX:
        keyword_message = TOO_LONG
    elif not _storable(keyword):
        keyword_message = TEXT_INVALID
    elif not words(keyword):
        keyword_message = KEYWORD_NO_WORD
    elif keyword_key(keyword) in taken_keys:
        keyword_message = KEYWORD_TAKEN
    if keyword_message is not None:
        errors.append({"field": "keyword", "message": keyword_message})
    if not category:
        errors.append({"field": "category", "message": CATEGORY_EMPTY})
    elif len(category) > TEXT_MAX:
        errors.append({"field": "category", "message": TOO_LONG})
    elif not _storable(category):
        errors.append({"field": "category", "message": TEXT_INVALID})
    return errors


def category_key(category: str) -> str:
    """The key categories compare by (FR-45): `normalize_text`, casefolded, then NFC again
    ("Oils", " oils ", "OILS\u200b" are one)."""
    return unicodedata.normalize("NFC", normalize_text(category).casefold())


def rule_categories(rules: Iterable[KeywordRule]) -> list[str]:
    """The distinct categories the rules give, in rule order; the first spelling of each
    `category_key` is kept."""
    seen: set[str] = set()
    found: list[str] = []
    for rule in rules:
        key = category_key(rule.category)
        if key not in seen:
            seen.add(key)
            found.append(rule.category)
    return found


class AisleCategory(BaseModel):
    """One category on an aisle; `has_rule` is false when no keyword rule gives it any more."""

    model_config = ConfigDict(frozen=True)

    category: str
    has_rule: bool


def aisle_category_list(
    categories: Iterable[str], rules: Iterable[KeywordRule]
) -> list[AisleCategory]:
    """An aisle's categories sorted by `category_key`, then text, each marked `has_rule`."""
    rule_keys = {category_key(rule.category) for rule in rules}
    ordered = sorted(categories, key=lambda category: (category_key(category), category))
    return [
        AisleCategory(category=category, has_rule=category_key(category) in rule_keys)
        for category in ordered
    ]


class AisleCategories(BaseModel):
    """One aisle (exact Aisle text) and its categories (FR-45)."""

    aisle: str
    categories: list[AisleCategory]


class PlanAisleCategories(BaseModel):
    """Every aisle of a plan's import with its categories, and the rule categories to pick."""

    aisles: list[AisleCategories]
    rule_categories: list[str]


def aisle_categories_view(
    aisle: str, categories: Iterable[str], rules: Sequence[KeywordRule]
) -> AisleCategories:
    return AisleCategories(aisle=aisle, categories=aisle_category_list(categories, rules))


def plan_aisle_categories_view(
    aisles: Iterable[str], stored: Mapping[str, Iterable[str]], rules: Sequence[KeywordRule]
) -> PlanAisleCategories:
    """`aisles` in the given order (the caller passes `ordering.aisle_order`), each with its
    stored categories, and `rule_categories(rules)`."""
    return PlanAisleCategories(
        aisles=[aisle_categories_view(aisle, stored.get(aisle, ()), rules) for aisle in aisles],
        rule_categories=rule_categories(rules),
    )


def _text_error(text: str, empty_message: str) -> str | None:
    if not text.strip():
        return empty_message
    if len(text) > TEXT_MAX:
        return TOO_LONG
    if not _storable(text):
        return TEXT_INVALID
    return None


def aisle_category_errors(aisle: str, categories: Sequence[str]) -> list[FieldError]:
    """The failing fields of an aisle's category list (FR-45): `aisle`, then `categories[i]`.

    The aisle is only stripped (the import strips Aisle text and matches it exactly) and fails
    when it is then empty, too long or unstorable. Every category is normalized with
    `normalize_text` first. A
    category whose `category_key` repeats an earlier one on the list fails with CATEGORY_TAKEN.
    Any valid category text is accepted, whether or not a keyword rule gives it.
    """
    errors: list[FieldError] = []
    aisle_message = _text_error(aisle.strip(), AISLE_EMPTY)
    if aisle_message is not None:
        errors.append({"field": "aisle", "message": aisle_message})
    seen: set[str] = set()
    for index, raw in enumerate(categories):
        category = normalize_text(raw)
        message = _text_error(category, CATEGORY_EMPTY)
        if message is None:
            key = category_key(category)
            if key in seen:
                message = CATEGORY_TAKEN
            seen.add(key)
        if message is not None:
            errors.append({"field": f"categories[{index}]", "message": message})
    return errors


class CategoryCheckRow(BaseModel):
    """A part outside its aisle's categories (FR-46); the aisle is `current_location.aisle`."""

    part: str
    description: str
    category: str
    current_location: LocationRef
    aisle_categories: list[str]


class CategoryCheck(BaseModel):
    """The category check of the plan as it is now (FR-46, AD-3)."""

    version: int
    rows: list[CategoryCheckRow]
    outside_count: int
    aisles_without_categories: int


def aisle_lists(aisle_categories: Mapping[str, Iterable[str]]) -> dict[str, list[str]]:
    """Every aisle with at least one category, its categories sorted by `category_key`, then
    text (the order the check and the category moves show them in)."""
    sorted_lists = {
        aisle: sorted(values, key=lambda category: (category_key(category), category))
        for aisle, values in aisle_categories.items()
    }
    return {aisle: found for aisle, found in sorted_lists.items() if found}


def check(
    data: ImportData,
    analysis: Analysis,
    state: PlanState,
    version: int,
    rules: Sequence[KeywordRule],
    aisle_categories: Mapping[str, Iterable[str]],
    copy: PlanningCopy | None = None,
) -> CategoryCheck:
    """Every listed part whose category is not one of its current aisle's categories (FR-46).

    Not checked: parts without a category, parts with no current location (no stock above
    zero) and parts in an aisle without categories. Aisles are matched by their exact text,
    categories by `category_key`. Rows come in `ordering.category_check_order`.
    `aisles_without_categories` counts the import's distinct aisles with no stored category.
    `copy`, when given, is the planning copy of the state (saves replaying its steps again).
    """
    if copy is None:
        copy = planning_copy(data, state)
    parts = listed_parts(data, analysis)
    by_aisle = aisle_lists(aisle_categories)
    outside: dict[str, str] = {}
    outside_category: dict[str, str] = {}
    for part, category in part_categories({p: data.parts[p] for p in parts}, rules).items():
        current = current_location(copy, part)
        if category is None or current is None:
            continue
        aisle_list = by_aisle.get(copy.locations[current].aisle)
        if aisle_list and category_key(category) not in {category_key(c) for c in aisle_list}:
            outside[part] = current
            outside_category[part] = category
    rows = [
        CategoryCheckRow(
            part=part,
            description=data.parts[part],
            category=outside_category[part],
            current_location=location_ref(copy, outside[part], state.best_marks),
            aisle_categories=by_aisle[copy.locations[outside[part]].aisle],
        )
        for part in category_check_order(outside, copy.locations)
    ]
    aisles = {location.aisle for location in data.locations.values()}
    return CategoryCheck(
        version=version,
        rows=rows,
        outside_count=len(rows),
        aisles_without_categories=sum(1 for aisle in aisles if aisle not in by_aisle),
    )


# --- Category moves: GET /api/plans/{id}/category-moves and its two commands (FR-52) ---


StayCause = Literal["kept", "best_location", "no_aisle", "shared_location", "no_space"]
"""Why a part of the check gets no suggested move, the first that holds: it is kept in place
(FR-32); it is in a best location; no aisle of the import has its category; its location
holds another part too; or the aisles that have its category have no location for it, empty
or emptied by another move of the list."""


class CategoryMoveRow(BaseModel):
    """A suggested category move (FR-52): all of `part`'s stock at its current location to a
    location, not best, in an aisle that has the part's category. `waits_for` are the parts
    that hold stock at the to-location now, in part-number order: each has a move of the same
    list that takes it away, and the location is free once those are made. Empty when the
    to-location is empty now."""

    part: str
    description: str
    category: str
    from_location: LocationRef
    to_location: LocationRef
    to_aisle_categories: list[str]
    waits_for: list[str]


class CategoryStayRow(BaseModel):
    """A part of the check with no suggested move, and why. `aisles` are the import's aisles
    that have the part's category, in aisle order (empty for `no_aisle`)."""

    part: str
    description: str
    category: str
    current_location: LocationRef
    cause: StayCause
    aisles: list[str]


class CategoryMovesView(BaseModel):
    """The suggested category moves of the plan as it is now, in an order they can be made
    in, and the parts that stay, in the category check's order (FR-52, AD-3)."""

    version: int
    moves: list[CategoryMoveRow]
    stays: list[CategoryStayRow]


@dataclass(frozen=True)
class _Scene:
    """The facts the list and `move_to_categories` both judge a category move by: the
    planning copy, the category check on it, every aisle's categories, per `category_key`
    the import's aisles that have that category, in `aisle_order`, and the parts with stock
    above zero at each location that has any."""

    copy: PlanningCopy
    checked: CategoryCheck
    lists: Mapping[str, list[str]]
    aisles_of: Mapping[str, list[str]]
    virtual: frozenset[str]
    held: Mapping[str, set[str]]

    def aisles_for(self, category: str) -> list[str]:
        return self.aisles_of.get(category_key(category), [])


def _scene(
    data: ImportData,
    analysis: Analysis,
    state: PlanState,
    version: int,
    rules: Sequence[KeywordRule],
    aisle_categories: Mapping[str, Iterable[str]],
) -> _Scene:
    """The scene of the state as it is now, from one replay."""
    copy = planning_copy(data, state)
    checked = check(data, analysis, state, version, rules, aisle_categories, copy)
    lists = aisle_lists(aisle_categories)
    aisles_of: dict[str, list[str]] = {}
    for aisle in aisle_order(location.aisle for location in data.locations.values()):
        for category in lists.get(aisle, ()):
            aisles_of.setdefault(category_key(category), []).append(aisle)
    return _Scene(
        copy=copy,
        checked=checked,
        lists=lists,
        aisles_of=aisles_of,
        virtual=frozenset(data.virtual_locations),
        held=_held(copy),
    )


def _fixed_cause(scene: _Scene, state: PlanState, row: CategoryCheckRow) -> StayCause | None:
    """Why the part of `row` stays whatever is free: it is kept, it is in a best location,
    no aisle has its category, or its location holds another part too (a location with
    several parts is left alone). None when it may move."""
    if row.part in state.keep_marks:
        return "kept"
    if row.current_location.is_best:
        return "best_location"
    if not scene.aisles_for(row.category):
        return "no_aisle"
    if len(scene.held.get(row.current_location.code, ())) > 1:
        return "shared_location"
    return None


def _shelves(scene: _Scene, state: PlanState, aisles: Collection[str]) -> dict[str, list[str]]:
    """The locations of each of `aisles` a category move may fill, in `location_order`: a
    shelf (not virtual) that is not best, whatever it holds now."""
    copy = scene.copy
    shelves: dict[str, list[str]] = {aisle: [] for aisle in aisles}
    for code in location_order(copy.locations):
        aisle = copy.locations[code].aisle
        if aisle not in shelves or code in scene.virtual:
            continue
        if not is_best(copy, code, state.best_marks):
            shelves[aisle].append(code)
    return shelves


def _held(copy: PlanningCopy) -> dict[str, set[str]]:
    """The parts with stock above zero at each location that has any."""
    held = {
        code: {part for part, quantity in contents.items() if quantity > 0}
        for code, contents in copy.by_location.items()
    }
    return {code: parts for code, parts in held.items() if parts}


def build_category_moves_view(
    data: ImportData,
    analysis: Analysis,
    state: PlanState,
    version: int,
    rules: Sequence[KeywordRule],
    aisle_categories: Mapping[str, Iterable[str]],
) -> CategoryMovesView:
    """A suggested move for every part of the category check that can get one (FR-52), from
    one replay. Read-only.

    A kept part stays, and so does a part in a best location, one whose category no aisle
    has, and one whose location holds another part too. The others are given to
    `category_plan.plan_moves`, in the check's order, with the
    aisles that have their category in `aisle_order` and those aisles' shelves that are not
    best in `location_order`. It moves as many of them as can move at once (no other list
    moves more), each to a location that holds nothing once the list's moves are made, and a
    location is suggested to one part only. The parts it leaves stay with the cause
    `no_space`.

    The moves come in an order they can be made in: first the moves into locations that are
    empty now, then the moves into the locations those leave, and so on; last the parts that
    change places with each other. Every suggested move passes `move_to_categories` together
    with the moves it waits for (`waits_for`), and so does the whole list.
    """
    scene = _scene(data, analysis, state, version, rules, aisle_categories)
    rows = scene.checked.rows
    causes = {row.part: _fixed_cause(scene, state, row) for row in rows}
    candidates = [
        Candidate(
            part=row.part,
            location=row.current_location.code,
            aisle=row.current_location.aisle,
            targets=tuple(
                aisle
                for aisle in scene.aisles_for(row.category)
                if aisle != row.current_location.aisle
            ),
        )
        for row in rows
        if causes[row.part] is None
    ]
    wanted = {aisle for candidate in candidates for aisle in candidate.targets}
    held = scene.held
    planned = plan_moves(candidates, _shelves(scene, state, wanted), held)
    by_part = {row.part: row for row in rows}
    moves: list[CategoryMoveRow] = []
    for move in planned:
        row = by_part[move.part]
        to_location = location_ref(scene.copy, move.to_location, state.best_marks)
        moves.append(
            CategoryMoveRow(
                part=row.part,
                description=row.description,
                category=row.category,
                from_location=row.current_location,
                to_location=to_location,
                to_aisle_categories=scene.lists[to_location.aisle],
                waits_for=part_number_order(held.get(move.to_location, ())),
            )
        )
    moving = {move.part for move in planned}
    stays = [
        CategoryStayRow(
            part=row.part,
            description=row.description,
            category=row.category,
            current_location=row.current_location,
            cause=causes[row.part] or "no_space",
            aisles=scene.aisles_for(row.category),
        )
        for row in rows
        if row.part not in moving
    ]
    return CategoryMovesView(version=version, moves=moves, stays=stays)


def _twice(moves: Sequence[CategoryMove]) -> str | None:
    """The first part listed more than once."""
    seen: set[str] = set()
    for move in moves:
        if move.part in seen:
            return move.part
        seen.add(move.part)
    return None


LIST_AGAIN = "Make the list again."
"""Ends a refusal the planner gets past by pressing Move parts to categories again."""


def _move_refusal(
    scene: _Scene,
    state: PlanState,
    outside: Mapping[str, CategoryCheckRow],
    taken: Collection[str],
    still_held: Mapping[str, Collection[str]],
    move: CategoryMove,
) -> str | None:
    """The first rule `move` breaks as a category move, as a final English sentence; None if
    allowed. `outside` is the check's rows by part; `taken` are the to-locations of the
    command's earlier moves; `still_held` has, per location, the parts that hold stock there
    now and that the command does not move away from it."""
    part, to_location = move.part, move.to_location
    row = outside.get(part)
    if row is None:
        return f"{part} is no longer outside its aisle's categories. {LIST_AGAIN}"
    if row.current_location.code != move.from_location:
        return f"{part} is no longer at {move.from_location}. {LIST_AGAIN}"
    cause = _fixed_cause(scene, state, row)
    if cause == "kept":
        return f"{part} is kept in place."
    if cause == "best_location":
        return f"{part} is in a best location and stays there."
    if cause == "shared_location":
        return f"{part} shares {move.from_location} with another part and stays there."
    if to_location in scene.virtual:
        return f"{to_location} is a virtual location, not a shelf."
    if to_location not in scene.copy.locations:
        return f"{to_location} is not in the Locations file."
    aisle = scene.copy.locations[to_location].aisle
    if aisle not in scene.aisles_for(row.category):
        return f"Aisle {aisle} is not meant for {row.category}. {LIST_AGAIN}"
    if is_best(scene.copy, to_location, state.best_marks):
        return f"{to_location} is a best location."
    if to_location in taken:
        return f"{to_location} is chosen twice."
    if still_held.get(to_location):
        return f"{to_location} is no longer empty. {LIST_AGAIN}"
    return None


def move_to_categories(
    state: PlanState,
    command: MoveToCategories,
    ctx: CommandContext,
    data: ImportData,
    analysis: Analysis,
) -> Applied:
    """Append one manual step per listed move, in listed order (FR-52), or raise
    `command_rejected` with the plan unchanged for the first move that breaks a rule of a
    category move (`_move_refusal`): the part is outside its aisle's categories and not kept,
    the from-location is its current one, not best and holds no other part, and the
    to-location is a shelf that is
    not best, in an aisle that has the part's category, and holds nothing but the part once
    the command's moves are made. So a to-location is empty now, or every part that holds
    stock there is moved away from it by the same command; parts may change places. Every
    other rule is judged on the plan as it is before the command.
    The list a planner works through was made earlier (it is not remade after each move), so
    a move need not be the one the list would suggest now: it only has to keep the rules."""
    tables = ctx.categories
    if tables is None:
        raise AssertionError("move_to_categories needs the category tables in its context.")
    twice = _twice(command.moves)
    if twice is not None:
        raise DomainError("command_rejected", f"{twice} is chosen twice.")
    rules = [KeywordRule(keyword=keyword, category=category) for keyword, category in tables.rules]
    scene = _scene(data, analysis, state, 0, rules, tables.aisle_categories)
    outside = {row.part: row for row in scene.checked.rows}
    leaving = {(move.part, move.from_location) for move in command.moves}
    still_held = {
        code: [part for part in parts if (part, code) not in leaving]
        for code, parts in scene.held.items()
    }
    taken: set[str] = set()
    for move in command.moves:
        refusal = _move_refusal(scene, state, outside, taken, still_held, move)
        if refusal is not None:
            raise DomainError("command_rejected", refusal)
        taken.add(move.to_location)
    new_state = append_steps(
        state,
        ((move.part, move.from_location, move.to_location) for move in command.moves),
        rule="manual",
    )
    done = CategoryMovesDone(
        count=len(command.moves),
        last_move_number=new_state.steps[-1].move_number,
        round=current_round(state),
    )
    return Applied(state=new_state, events=[done])


def cancel_category_moves(
    state: PlanState, command: CancelCategoryMoves, _ctx: CommandContext, data: ImportData
) -> Applied:
    """Append one manual step back (`to` → `from`) per listed move, the last listed first
    (FR-52), or raise `command_rejected` with the plan unchanged when a part is listed twice,
    a listed move is not an effective move of the plan any more, or the part has no stock
    left at its to-location. In the round the move was made in, the step back removes the
    move (FR-34); after a later run it is a new move back."""
    twice = _twice(command.moves)
    if twice is not None:
        raise DomainError("command_rejected", f"{twice} is chosen twice.")
    replayed = replay(data, state.steps)
    standing = {(move.part, move.from_location, move.to_location) for move in replayed.moves}
    for move in command.moves:
        key = (move.part, move.from_location, move.to_location)
        if key not in standing or stock_at(replayed.copy, move.part, move.to_location) <= 0:
            raise DomainError(
                "command_rejected",
                f"The move of {move.part} from {move.from_location} to {move.to_location} "
                "is no longer in the plan.",
            )
    new_state = append_steps(
        state,
        ((move.part, move.to_location, move.from_location) for move in reversed(command.moves)),
        rule="manual",
    )
    cancelled = CategoryMovesCancelled(
        count=len(command.moves),
        last_move_number=new_state.steps[-1].move_number,
        round=current_round(state),
    )
    return Applied(state=new_state, events=[cancelled])
