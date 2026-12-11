"""Engine/session helpers and dialect-portable 'insert … on conflict do nothing'."""
from __future__ import annotations

from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path
from typing import Iterator

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from config import database_url
from models import Article, Base


@lru_cache(maxsize=4)
def get_engine(url: str | None = None) -> Engine:
    url = url or database_url()
    if url.startswith("sqlite:///") and not url.endswith(":memory:"):
        Path(url.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(url, pool_pre_ping=True, future=True)
    if engine.dialect.name == "sqlite":
        @event.listens_for(engine, "connect")
        def _wal(dbapi_conn, _):  # noqa: ANN001
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA journal_mode=WAL")
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()
    Base.metadata.create_all(engine)
    return engine


@contextmanager
def session_scope(url: str | None = None) -> Iterator[Session]:
    maker = sessionmaker(bind=get_engine(url), expire_on_commit=False, future=True)
    s = maker()
    try:
        yield s
        s.commit()
    except Exception:
        s.rollback()
        raise
    finally:
        s.close()


def insert_articles_ignore_duplicates(session: Session, rows: list[dict]) -> int:
    """Insert rows; skip any whose normalised link already exists. Returns inserted count."""
    if not rows:
        return 0
    dialect = session.get_bind().dialect.name
    if dialect == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        from sqlalchemy.dialects.sqlite import insert
    # De-duplicate within the batch too.
    seen: dict[str, dict] = {}
    for r in rows:
        seen.setdefault(r["link"], r)
    stmt = (
        insert(Article)
        .values(list(seen.values()))
        .on_conflict_do_nothing(index_elements=["link"])
        .returning(Article.id)
    )
    return len(session.execute(stmt).all())
