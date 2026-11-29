import json
import logging

from sqlalchemy import Column, Integer, MetaData, String, Table, Text, create_engine, select, update
from sqlalchemy.pool import StaticPool

from forgemind.domain.models import AgentExecutionEvent, InvestigationState, now

meta = MetaData()
runs = Table(
    "investigations",
    meta,
    Column("id", String, primary_key=True),
    Column("status", String, nullable=False),
    Column("snapshot", Text, nullable=False),
    Column("checkpoint", Text),
)
journal = Table(
    "events",
    meta,
    Column("sequence", Integer, primary_key=True),
    Column("investigation_id", String, index=True),
    Column("timestamp", String),
    Column("kind", String),
    Column("actor", String),
    Column("detail", String),
)


class Store:
    """Each short transaction commits its snapshot, checkpoint and event together."""

    def __init__(self, url):
        opts = {"poolclass": StaticPool} if ":memory:" in url else {}
        self.engine = create_engine(url, connect_args={"check_same_thread": False}, **opts)
        meta.create_all(self.engine)

    def create(self, state):
        with self.engine.begin() as db:
            db.execute(
                runs.insert().values(
                    id=state.id, status=state.status, snapshot=state.model_dump_json()
                )
            )

    def get(self, key):
        with self.engine.connect() as db:
            row = db.execute(select(runs.c.snapshot).where(runs.c.id == key)).scalar_one_or_none()
        if row is None:
            raise KeyError(key)
        return InvestigationState.model_validate_json(row)

    def list(self):
        with self.engine.connect() as db:
            return [
                InvestigationState.model_validate_json(x)
                for x in db.scalars(select(runs.c.snapshot))
            ]

    def record(self, state, kind, actor, detail="", *, checkpoint=..., expected=None):
        values = dict(status=state.status, snapshot=state.model_dump_json())
        if checkpoint is not ...:
            values["checkpoint"] = json.dumps(checkpoint) if checkpoint is not None else None
        stmt = update(runs).where(runs.c.id == state.id)
        if expected:
            stmt = stmt.where(runs.c.status == expected)
        event = dict(
            investigation_id=state.id,
            timestamp=now().isoformat(),
            kind=kind,
            actor=actor,
            detail=detail,
        )
        with self.engine.begin() as db:
            if db.execute(stmt.values(**values)).rowcount != 1:
                raise ValueError("Investigation has already transitioned")
            db.execute(journal.insert().values(**event))
        logging.getLogger("forgemind").info(json.dumps(event))

    def checkpoint(self, key):
        with self.engine.connect() as db:
            raw = db.scalar(select(runs.c.checkpoint).where(runs.c.id == key))
            return json.loads(raw) if raw else None

    def events(self, key, after=0):
        with self.engine.connect() as db:
            rows = db.execute(
                select(journal)
                .where(journal.c.investigation_id == key, journal.c.sequence > after)
                .order_by(journal.c.sequence)
                .limit(200)
            ).mappings()
            return [AgentExecutionEvent.model_validate(dict(row)) for row in rows]
