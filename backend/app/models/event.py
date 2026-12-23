import enum
from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Enum, Index, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class EventStatus(str, enum.Enum):
    draft = "draft"
    published = "published"


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Event(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text)
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Kolkata")
    image_url: Mapped[str] = mapped_column(String(1000))
    display_object: Mapped[str] = mapped_column(String(20), default="cd", server_default="cd")
    venue_name: Mapped[str] = mapped_column(String(200))
    address: Mapped[str] = mapped_column(String(500), default="")
    map_link: Mapped[str] = mapped_column(String(1000), default="")
    ticket_url: Mapped[str] = mapped_column(String(1000))
    # "+<country code><number>", or empty for no button
    whatsapp_number: Mapped[str] = mapped_column(String(20), default="", server_default="")
    call_number: Mapped[str] = mapped_column(String(20), default="", server_default="")
    # list of {name, role, photo_url, bio, link} dicts, in display order
    artists: Mapped[list] = mapped_column(JSON, default=list, server_default=text("'[]'"))
    # free text shown beside the venue photos; blank lines separate paragraphs
    venue_about: Mapped[str] = mapped_column(Text, default="", server_default="")
    # list of venue photo URLs, in display order
    venue_images: Mapped[list] = mapped_column(JSON, default=list, server_default=text("'[]'"))
    # One caption per venue image, same order (may be empty strings).
    venue_captions: Mapped[list] = mapped_column(JSON, default=list, server_default=text("'[]'"))
    # list of short rule strings, in display order
    rules: Mapped[list] = mapped_column(JSON, default=list, server_default=text("'[]'"))
    # one headline category ("Live music") and any number of short tags, both used for filtering
    category: Mapped[str] = mapped_column(String(50), default="", server_default="")
    tags: Mapped[list] = mapped_column(JSON, default=list, server_default=text("'[]'"))
    # how many times visitors pressed "Get tickets"; only the admin sees it
    ticket_clicks: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    status: Mapped[EventStatus] = mapped_column(
        Enum(EventStatus, native_enum=False), default=EventStatus.draft
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, onupdate=_now
    )

    __table_args__ = (Index("ix_events_status_start", "status", "start_at"),)
