from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.ratelimit import click_limiter, public_limiter
from app.db.session import get_db
from app.models import Event, EventStatus
from app.schemas.event import EventOut

router = APIRouter(prefix="/events", tags=["public events"], dependencies=[Depends(public_limiter)])


@router.get("", response_model=list[EventOut])
def list_events(
    response: Response,
    when: Literal["upcoming", "past", "all"] | None = Query(None, description="upcoming (default), past or all"),
    include_past: bool = Query(False, description="same as when=all; kept for older clients"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    response.headers["Cache-Control"] = "private, max-age=30, stale-while-revalidate=30"
    mode = when or ("all" if include_past else "upcoming")
    now = datetime.now(timezone.utc)
    stmt = select(Event).where(Event.status == EventStatus.published)
    if mode == "upcoming":
        stmt = stmt.where(Event.start_at >= now).order_by(Event.start_at)
    elif mode == "past":
        # the archive: most recent first
        stmt = stmt.where(Event.start_at < now).order_by(Event.start_at.desc())
    else:
        stmt = stmt.order_by(Event.start_at)
    return db.scalars(stmt.limit(limit).offset(offset)).all()


@router.get("/{slug}", response_model=EventOut)
def get_event(slug: str, response: Response, db: Session = Depends(get_db)):
    event = db.scalar(
        select(Event).where(Event.slug == slug, Event.status == EventStatus.published)
    )
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    response.headers["Cache-Control"] = "private, max-age=30"
    return event


@router.post("/{slug}/click", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(click_limiter)])
def count_ticket_click(slug: str, db: Session = Depends(get_db)) -> Response:
    """Record one press of "Get tickets". The count is a single atomic increment, so
    simultaneous visitors never lose a click, and it never touches updated_at."""
    result = db.execute(
        update(Event)
        .where(Event.slug == slug, Event.status == EventStatus.published)
        .values(ticket_clicks=Event.ticket_clicks + 1, updated_at=Event.updated_at)
        .execution_options(synchronize_session=False)
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Event not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
