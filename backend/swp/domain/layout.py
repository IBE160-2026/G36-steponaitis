"""The wall layout of an import behind GET /api/imports/{import_id}/layout (FR-42, AD-15).

Pure and import-scoped: no plan state, marks, occupancy or version. Every location of the
Locations file is exactly one non-gap cell; virtual locations are never on the wall. The
frontend never parses codes or derives cells: it draws these logical cells.

The source of an aisle's layout (`columns`, `code` or `walk_path`) is decided per aisle in the
kernel (`domain.columns.layout_sources`), which also gives rule 1 its columns (FR-24).

With sections, the first ceil(n/2) sections (`identifier_key` order) are run 0 (top) and the
rest run 1. A section is as wide as its distinct positions across the aisle's levels; a
(section, level, position) with no location is a gap cell. Every run has one row per level of
the aisle, highest level first (`level_key` over the whole import).
"""

from collections import defaultdict
from collections.abc import Mapping
from decimal import Decimal

from pydantic import BaseModel

from swp.domain.columns import LayoutSource, Places, layout_sources
from swp.domain.import_data import ImportData, LocationData
from swp.domain.ordering import SortKey, level_key
from swp.domain.planning import LocationRef, location_ref_of
from swp.domain.values import Dec


class LayoutCell(BaseModel):
    """One logical cell: a location, or a gap (`location` null) where a section has none."""

    run: int
    row: int
    column: int
    gap: bool
    location: LocationRef | None


class SectionSpan(BaseModel):
    """A section label over `columns` columns of a run, from `first_column`."""

    section: str
    first_column: int
    columns: int


class LayoutRun(BaseModel):
    """One run of an aisle: its levels top to bottom (row 0 first), width and sections."""

    levels: list[str]
    columns: int
    sections: list[SectionSpan]


class AisleLayout(BaseModel):
    aisle: str
    source: LayoutSource
    walk_path_first: Dec
    walk_path_last: Dec
    runs: list[LayoutRun]
    cells: list[LayoutCell]


class LayoutView(BaseModel):
    aisles: list[AisleLayout]


def _sectioned(
    codes: list[str],
    places: Places,
    levels: list[str],
    locations: Mapping[str, LocationData],
    section_key: SortKey,
    position_key: SortKey,
) -> tuple[list[LayoutRun], list[LayoutCell]]:
    positions: dict[str, set[str]] = defaultdict(set)
    at: dict[tuple[str, str, str], str] = {}
    for code in codes:
        section, position = places[code]
        positions[section].add(position)
        at[(section, locations[code].level, position)] = code
    sections = sorted(positions, key=section_key)
    top = (len(sections) + 1) // 2
    runs: list[LayoutRun] = []
    cells: list[LayoutCell] = []
    for run, run_sections in enumerate(part for part in (sections[:top], sections[top:]) if part):
        column = 0
        spans: list[SectionSpan] = []
        for section in run_sections:
            ordered = sorted(positions[section], key=position_key)
            spans.append(SectionSpan(section=section, first_column=column, columns=len(ordered)))
            for row, level in enumerate(levels):
                for offset, position in enumerate(ordered):
                    code = at.get((section, level, position))
                    cells.append(
                        LayoutCell(
                            run=run,
                            row=row,
                            column=column + offset,
                            gap=code is None,
                            location=None
                            if code is None
                            else location_ref_of(code, locations[code]),
                        )
                    )
            column += len(ordered)
        runs.append(LayoutRun(levels=levels, columns=column, sections=spans))
    return runs, cells


def _by_walk_path(
    codes: list[str], levels: list[str], locations: Mapping[str, LocationData]
) -> tuple[list[LayoutRun], list[LayoutCell]]:
    cells: list[LayoutCell] = []
    width = 0
    for row, level in enumerate(levels):
        in_level = sorted(
            (code for code in codes if locations[code].level == level),
            key=lambda code: (locations[code].walk_path, code),
        )
        width = max(width, len(in_level))
        cells.extend(
            LayoutCell(
                run=0,
                row=row,
                column=column,
                gap=False,
                location=location_ref_of(code, locations[code]),
            )
            for column, code in enumerate(in_level)
        )
    return [LayoutRun(levels=levels, columns=width, sections=[])], cells


def build_layout(data: ImportData) -> LayoutView:
    """Every aisle of the import's Locations file as logical wall cells (FR-42)."""
    locations = data.locations
    by_level = level_key(location.level for location in locations.values())
    chosen = layout_sources(locations)

    result: list[AisleLayout] = []
    for aisle, chosen_aisle in chosen.aisles.items():
        codes = chosen_aisle.codes
        levels = sorted({locations[code].level for code in codes}, key=by_level, reverse=True)
        places = chosen_aisle.places
        if places is None:
            runs, cells = _by_walk_path(codes, levels, locations)
        else:
            runs, cells = _sectioned(
                codes, places, levels, locations, chosen.section_key, chosen.position_key
            )
        cells.sort(key=lambda cell: (cell.run, cell.row, cell.column))
        walk_paths: list[Decimal] = [locations[code].walk_path for code in codes]
        result.append(
            AisleLayout(
                aisle=aisle,
                source=chosen_aisle.source,
                walk_path_first=min(walk_paths),
                walk_path_last=max(walk_paths),
                runs=runs,
                cells=cells,
            )
        )
    return LayoutView(aisles=result)
