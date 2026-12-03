"""Plan persistence: an import and its plan are saved in one transaction (AD-4, AD-9)."""

import uuid
from collections.abc import Iterator
from contextlib import ExitStack, contextmanager
from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from swp.domain.analysis import Analysis
from swp.domain.import_data import ImportData
from swp.domain.state import PlanState
from swp.domain.state_migrations import upcast
from swp.store.db import is_busy as _is_busy
from swp.store.db import transaction, write_transaction
from swp.store.models import ImportRow, PlanRow


@dataclass(frozen=True)
class StoredImport:
    id: uuid.UUID
    uploaded_at: datetime
    data_as_of: date
    data: ImportData


@dataclass(frozen=True)
class StoredPlan:
    id: uuid.UUID
    name: str
    import_id: uuid.UUID
    created_by: str
    created_at: datetime
    last_edited_by: str
    last_edited_at: datetime
    version: int
    analysis: Analysis
    state: PlanState
    imported: StoredImport


@dataclass(frozen=True)
class PlanListItem:
    """One saved plan as listed: plan and import columns only, no JSON documents."""

    id: uuid.UUID
    name: str
    import_id: uuid.UUID
    data_as_of: date
    uploaded_at: datetime
    created_by: str
    created_at: datetime
    last_edited_by: str
    last_edited_at: datetime


def insert_plan_with_import(plan: StoredPlan) -> None:
    """Insert `plan.imported` and the plan in one transaction; nothing is saved if either fails."""
    imported = plan.imported
    with transaction() as session:
        session.add(
            ImportRow(
                id=imported.id,
                uploaded_at=imported.uploaded_at,
                data_as_of=imported.data_as_of,
                data=imported.data.model_dump(mode="json"),
            )
        )
        session.flush()
        session.add(_plan_row(plan))


def _plan_row(plan: StoredPlan) -> PlanRow:
    return PlanRow(
        id=plan.id,
        name=plan.name,
        import_id=plan.import_id,
        created_by=plan.created_by,
        created_at=plan.created_at,
        last_edited_by=plan.last_edited_by,
        last_edited_at=plan.last_edited_at,
        version=plan.version,
        analysis=plan.analysis.model_dump(mode="json"),
        state=plan.state.model_dump(mode="json"),
    )


def _stored_import(import_row: ImportRow) -> StoredImport:
    """The import of `import_row`, its data upcast and validated."""
    return StoredImport(
        id=import_row.id,
        uploaded_at=import_row.uploaded_at,
        data_as_of=import_row.data_as_of,
        data=ImportData.model_validate(upcast("data", import_row.data)),
    )


def get_import(import_id: uuid.UUID) -> StoredImport | None:
    """The stored import, upcast and validated; None if there is no such import."""
    with transaction() as session:
        row = session.get(ImportRow, import_id)
        return None if row is None else _stored_import(row)


def insert_plan_on_import(plan: StoredPlan) -> bool:
    """Insert `plan` on its existing import while holding the import row lock (AD-4).

    False, and nothing inserted, if the import no longer exists. Raise PlanBusy when the
    lock cannot be taken. `delete_plan` takes this same lock, so a delete cannot race a reuse.
    """
    query = select(ImportRow.id).where(ImportRow.id == plan.import_id).with_for_update()
    with ExitStack() as stack:
        try:
            session = stack.enter_context(write_transaction())
            found = session.execute(query).one_or_none()
        except OperationalError as error:
            if _is_busy(error):
                raise PlanBusy from error
            raise
        if found is None:
            return False
        session.add(_plan_row(plan))
    return True


def delete_plan(plan_id: uuid.UUID) -> bool:
    """Delete the plan and, when it was its import's last plan, the import (FR-12, AD-4).

    One write transaction holds the import row lock that `insert_plan_on_import` takes, so a
    delete serializes with a reuse and with another delete on the same import: the import is
    deleted only by the delete that removes its last plan. False, and nothing deleted, if
    there is no such plan (or a concurrent delete won). Raise PlanBusy when a lock cannot be
    taken or the commit finds the database busy; nothing is then half-deleted.
    """
    try:
        with write_transaction() as session:
            import_id = session.execute(
                select(PlanRow.import_id).where(PlanRow.id == plan_id)
            ).scalar_one_or_none()
            if import_id is None:
                return False
            session.execute(
                select(ImportRow.id).where(ImportRow.id == import_id).with_for_update()
            ).one_or_none()
            deleted = session.execute(
                delete(PlanRow)
                .where(PlanRow.id == plan_id)
                .execution_options(synchronize_session=False)
            )
            if deleted.rowcount != 1:
                return False
            remaining = session.execute(
                select(func.count()).select_from(PlanRow).where(PlanRow.import_id == import_id)
            ).scalar_one()
            if remaining == 0:
                session.execute(
                    delete(ImportRow)
                    .where(ImportRow.id == import_id)
                    .execution_options(synchronize_session=False)
                )
    except OperationalError as error:
        if _is_busy(error):
            raise PlanBusy from error
        raise
    return True


def _stored(row: PlanRow, import_row: ImportRow) -> StoredPlan:
    """The stored plan of `row` with its import, upcast and validated."""
    imported = _stored_import(import_row)
    return StoredPlan(
        id=row.id,
        name=row.name,
        import_id=row.import_id,
        created_by=row.created_by,
        created_at=row.created_at,
        last_edited_by=row.last_edited_by,
        last_edited_at=row.last_edited_at,
        version=row.version,
        analysis=Analysis.model_validate(upcast("analysis", row.analysis)),
        state=PlanState.model_validate(upcast("state", row.state)),
        imported=imported,
    )


def get_plan(plan_id: uuid.UUID) -> StoredPlan | None:
    """The stored plan with its import, upcast and validated; None if there is no such plan.

    The plan and its import are read in one statement. Deleting a plan can delete its import
    too (FR-12), so a second statement could find the import gone when a delete commits
    between the two; one statement sees the plan with its import or no plan at all.
    """
    query = (
        select(PlanRow, ImportRow)
        .join(ImportRow, ImportRow.id == PlanRow.import_id)
        .where(PlanRow.id == plan_id)
    )
    with transaction() as session:
        found = session.execute(query).one_or_none()
        return None if found is None else _stored(found[0], found[1])


@dataclass(frozen=True)
class LockedPlan:
    """The plan columns read under the write lock: what a command changes (AD-6). The
    analysis is among them: `set_analysis_settings` saves a new one with the state (FR-18),
    so a command reads the analysis of the version it saves on."""

    id: uuid.UUID
    version: int
    state: PlanState
    analysis: Analysis
    last_edited_by: str
    last_edited_at: datetime


class PlanBusy(Exception):
    """The database is busy: another writer holds the lock (SQLite busy/locked, pg 55P03)."""


def get_plan_data(plan_id: uuid.UUID) -> ImportData | None:
    """The import data of the plan, upcast and validated; None if there is no such plan.

    An import never changes and a plan never changes its `import_id`, so this may be read
    before the plan is locked. The analysis can change (FR-18): it is read under the lock,
    in `plan_for_update`.
    """
    query = (
        select(ImportRow.data)
        .join(PlanRow, PlanRow.import_id == ImportRow.id)
        .where(PlanRow.id == plan_id)
    )
    with transaction() as session:
        row = session.execute(query).one_or_none()
    if row is None:
        return None
    return ImportData.model_validate(upcast("data", row.data))


class PlanWriter:
    """The plan as read inside a write transaction, and its conditional save (AD-6)."""

    def __init__(self, session: Session, plan: LockedPlan) -> None:
        self._session = session
        self.plan = plan

    def save_state(
        self,
        state: PlanState,
        *,
        last_edited_by: str,
        last_edited_at: datetime,
        analysis: Analysis | None = None,
    ) -> bool:
        """Save `state` and bump the version if it is still the version read; True if saved.

        With `analysis`, the plan's analysis is replaced in the same conditional update, so
        the settings, the analysis and the version change together or not at all (FR-18).
        """
        values: dict[str, object] = {
            "state": state.model_dump(mode="json"),
            "version": PlanRow.version + 1,
            "last_edited_by": last_edited_by,
            "last_edited_at": last_edited_at,
        }
        if analysis is not None:
            values["analysis"] = analysis.model_dump(mode="json")
        result = self._session.execute(
            update(PlanRow)
            .where(PlanRow.id == self.plan.id, PlanRow.version == self.plan.version)
            .values(values)
            .execution_options(synchronize_session=False)
        )
        return result.rowcount == 1


@contextmanager
def plan_for_update(plan_id: uuid.UUID) -> Iterator[PlanWriter | None]:
    """The plan's id, version, state, analysis and last edit locked for a read-modify-write
    in one transaction; None if there is no such plan. Raise PlanBusy when the lock cannot be
    taken.

    The transaction commits when the block ends and rolls back if it raises.
    """
    query = (
        select(
            PlanRow.id,
            PlanRow.version,
            PlanRow.state,
            PlanRow.analysis,
            PlanRow.last_edited_by,
            PlanRow.last_edited_at,
        )
        .where(PlanRow.id == plan_id)
        .with_for_update()
    )
    with ExitStack() as stack:
        try:
            session = stack.enter_context(write_transaction())
            row = session.execute(query).one_or_none()
        except OperationalError as error:
            if _is_busy(error):
                raise PlanBusy from error
            raise
        if row is None:
            yield None
            return
        plan = LockedPlan(
            id=row.id,
            version=row.version,
            state=PlanState.model_validate(upcast("state", row.state)),
            analysis=Analysis.model_validate(upcast("analysis", row.analysis)),
            last_edited_by=row.last_edited_by,
            last_edited_at=row.last_edited_at,
        )
        yield PlanWriter(session, plan)


def count_plans() -> int:
    """The number of saved plans (AD-18)."""
    with transaction() as session:
        return session.execute(select(func.count()).select_from(PlanRow)).scalar_one()


def list_plans() -> list[PlanListItem]:
    """Every saved plan, most recently edited first (then newest created, then id)."""
    query = (
        select(
            PlanRow.id,
            PlanRow.name,
            PlanRow.import_id,
            ImportRow.data_as_of,
            ImportRow.uploaded_at,
            PlanRow.created_by,
            PlanRow.created_at,
            PlanRow.last_edited_by,
            PlanRow.last_edited_at,
        )
        .join(ImportRow, ImportRow.id == PlanRow.import_id)
        .order_by(PlanRow.last_edited_at.desc(), PlanRow.created_at.desc(), PlanRow.id)
    )
    with transaction() as session:
        return [PlanListItem(**row._asdict()) for row in session.execute(query)]
