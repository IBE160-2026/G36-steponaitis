"""Kernel: where a location stands along its aisle (FR-24, FR-42, AD-15).

One definition of a column for the wall (`domain.layout`) and for rule 1 (`domain.rules`,
`domain.recommendations`): the source an aisle's layout is taken from, and from it the
column of every location, counted from the aisle's start and on through the second run.

The source of an aisle's layout is decided per aisle, in this order:

1. `columns`: every location has Section and Position, and no two share
   (section, level, position);
2. `code`: every code is `<aisle>-<section>-<x>-<position>` (4 non-empty parts, part 0 the
   Aisle value) and (section, Level, position) is unique; the level is always the Level column;
3. `walk_path`: one run, one row per level holding its locations in Walk Path order.

A `columns` or `code` source is also unusable when its grid (levels x columns over the runs)
would hold more than twice the aisle's locations: a sparse grid falls to the next source, so
gap cells stay bounded by the location count.

The column of a location is a 0-based index (0 is the wall's column 1). In a `columns` or
`code` aisle it is the index of the location's (section, position) among the aisle's distinct
pairs, in the wall's section and position order; in a `walk_path` aisle it is the index
within its level in Walk Path order. For every location this is the widths of the wall's
earlier runs plus the column of its cell (a test holds the two together).
"""

from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Literal

from swp.domain.import_data import LocationData
from swp.domain.ordering import SortKey, aisle_order, identifier_key, walk_path_order

LayoutSource = Literal["columns", "code", "walk_path"]

Places = dict[str, tuple[str, str]]
"""Code -> (section, position) of every location of an aisle."""


MAX_GRID_PER_LOCATION = 2
"""A sectioned grid may hold at most this many cells per location of the aisle."""


def _usable(places: Places, locations: Mapping[str, LocationData]) -> bool:
    """No two locations share (section, level, position), and the grid is not sparse: levels x
    (each section's distinct positions, summed) is at most `MAX_GRID_PER_LOCATION` per
    location. Every run has every level, so that product is the grid over the runs."""
    cells = {
        (section, locations[code].level, position) for code, (section, position) in places.items()
    }
    if len(cells) != len(places):
        return False
    levels = {locations[code].level for code in places}
    columns = len(set(places.values()))
    return len(levels) * columns <= MAX_GRID_PER_LOCATION * len(places)


def _from_columns(codes: Iterable[str], locations: Mapping[str, LocationData]) -> Places | None:
    places: Places = {}
    for code in codes:
        location = locations[code]
        if location.section is None or location.position is None:
            return None
        places[code] = (location.section, location.position)
    return places if _usable(places, locations) else None


def _from_code(
    aisle: str, codes: Iterable[str], locations: Mapping[str, LocationData]
) -> Places | None:
    places: Places = {}
    for code in codes:
        parts = code.split("-")
        if len(parts) != 4 or not all(parts) or parts[0] != aisle:
            return None
        places[code] = (parts[1], parts[3])
    return places if _usable(places, locations) else None


@dataclass(frozen=True)
class AisleSource:
    """One aisle's locations (in the Locations file's order), the source its layout is taken
    from and, for a `columns` or `code` source, each location's (section, position);
    `places` is None for `walk_path`."""

    codes: list[str]
    source: LayoutSource
    places: Places | None


@dataclass(frozen=True)
class LayoutSources:
    """The layout source of every aisle, in aisle order, and the import-wide sort keys of
    the Section and Position values the sectioned aisles use."""

    aisles: dict[str, AisleSource]
    section_key: SortKey
    position_key: SortKey


def layout_sources(locations: Mapping[str, LocationData]) -> LayoutSources:
    """The layout source of every aisle of the Locations file (AD-15)."""
    codes_by_aisle: dict[str, list[str]] = defaultdict(list)
    for code, location in locations.items():
        codes_by_aisle[location.aisle].append(code)

    aisles: dict[str, AisleSource] = {}
    for aisle in aisle_order(codes_by_aisle):
        codes = codes_by_aisle[aisle]
        columns = _from_columns(codes, locations)
        if columns is not None:
            aisles[aisle] = AisleSource(codes, "columns", columns)
            continue
        from_code = _from_code(aisle, codes, locations)
        if from_code is not None:
            aisles[aisle] = AisleSource(codes, "code", from_code)
        else:
            aisles[aisle] = AisleSource(codes, "walk_path", None)

    # Section and Position values sort numerically when every value of that kind on the
    # wall is all-digit (`identifier_key` over the import), else in `str` order.
    placed = [place for aisle in aisles.values() if aisle.places for place in aisle.places.values()]
    return LayoutSources(
        aisles=aisles,
        section_key=identifier_key(section for section, _ in placed),
        position_key=identifier_key(position for _, position in placed),
    )


def location_columns(locations: Mapping[str, LocationData]) -> dict[str, int]:
    """The column of every location of the Locations file (see the module text)."""
    chosen = layout_sources(locations)
    columns: dict[str, int] = {}
    for aisle in chosen.aisles.values():
        if aisle.places is None:
            by_level: dict[str, list[str]] = defaultdict(list)
            for code in aisle.codes:
                by_level[locations[code].level].append(code)
            for in_level in by_level.values():
                for column, code in enumerate(walk_path_order(in_level, locations)):
                    columns[code] = column
            continue
        pairs = sorted(
            set(aisle.places.values()),
            key=lambda pair: (chosen.section_key(pair[0]), chosen.position_key(pair[1])),
        )
        index = {pair: column for column, pair in enumerate(pairs)}
        for code, pair in aisle.places.items():
            columns[code] = index[pair]
    return columns


class Columns:
    """The column of every location of an import, computed once, when first asked for.

    A fold shares one instance between its planning copies, so a command that replays after
    every step (apply all) never computes the columns twice, and a request that never asks
    never computes them.
    """

    def __init__(self, locations: Mapping[str, LocationData]) -> None:
        self._locations = locations
        self._columns: dict[str, int] | None = None

    def of(self, code: str) -> int:
        """The column of location `code` (0 is the wall's column 1); `KeyError` for a code
        that is not in the Locations file."""
        if self._columns is None:
            self._columns = location_columns(self._locations)
        return self._columns[code]
