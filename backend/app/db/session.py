from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

_url = settings.sqlalchemy_url
if _url.startswith("sqlite"):
    _args = {"check_same_thread": False}
else:
    # TCP keepalives so a connection Neon (or the network) dropped is noticed quickly.
    _args = {"keepalives": 1, "keepalives_idle": 30, "keepalives_interval": 10, "keepalives_count": 3}
# Neon suspends idle compute and drops idle connections, so stale ones must not be reused:
# pool_pre_ping detects most, and pool_recycle retires connections well before Neon's idle
# cut-off (a ping on an already-broken psycopg3 socket can itself raise a 500).
engine = create_engine(_url, connect_args=_args, pool_pre_ping=True, pool_recycle=240)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
