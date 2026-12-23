import re
from datetime import datetime, timezone
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator

from app.models.event import EventStatus


def _http_url(v: str) -> str:
    v = v.strip()
    if not v.startswith(("http://", "https://")) or len(v) > 1000 or " " in v:
        raise ValueError("must be a valid http(s) URL")
    return v


def _optional_http_url(v: str) -> str:
    return _http_url(v) if v.strip() else ""


Url = Annotated[str, AfterValidator(_http_url)]
OptUrl = Annotated[str, AfterValidator(_optional_http_url)]


def _phone(v: str) -> str:
    """Spaces and dashes are dropped; a bare 10-digit number is taken to be Indian (+91)."""
    raw = re.sub(r"[\s().-]", "", v)
    if not raw:
        return ""
    if not re.fullmatch(r"\+?[0-9]{10,15}", raw):
        raise ValueError("must be a phone number, like +91 98765 43110")
    if raw.startswith("+"):
        return raw
    return "+91" + raw if len(raw) == 10 else "+" + raw


Phone = Annotated[str, AfterValidator(_phone)]


class Artist(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    role: str = Field(default="", max_length=100)
    photo_url: Url
    bio: str = Field(default="", max_length=500)
    link: OptUrl = ""

    @field_validator("name", "role", "bio", mode="before")
    @classmethod
    def _strip(cls, v):
        return v.strip() if isinstance(v, str) else v


MAX_ARTISTS, MAX_RULES, MAX_VENUE_IMAGES, MAX_TAGS = 30, 30, 12, 10
MAX_CAPTION = 120


def _clean_rules(rules: list[str]) -> list[str]:
    cleaned = [r.strip() for r in rules if r and r.strip()]
    if len(cleaned) > MAX_RULES:
        raise ValueError(f"at most {MAX_RULES} rules")
    if any(len(r) > 200 for r in cleaned):
        raise ValueError("each rule must be 200 characters or fewer")
    return cleaned


def _clean_tags(tags: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for raw in tags:
        tag = " ".join(raw.replace("#", " ").split()) if isinstance(raw, str) else ""
        if not tag or tag.lower() in seen:
            continue
        if len(tag) > 30:
            raise ValueError("each tag must be 30 characters or fewer")
        seen.add(tag.lower())
        cleaned.append(tag)
    if len(cleaned) > MAX_TAGS:
        raise ValueError(f"at most {MAX_TAGS} tags")
    return cleaned


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    slug: str
    title: str
    description: str
    start_at: datetime
    timezone: str
    image_url: str
    display_object: Literal["cd", "vinyl", "cassette", "ticket", "card"] = "cd"
    venue_name: str
    address: str
    map_link: str
    ticket_url: str
    whatsapp_number: str = ""
    call_number: str = ""
    artists: list[Artist] = []
    rules: list[str] = []
    venue_about: str = ""
    venue_images: list[str] = []
    venue_captions: list[str] = []
    category: str = ""
    tags: list[str] = []


class EventAdminOut(EventOut):
    id: int
    ticket_clicks: int = 0
    status: EventStatus
    created_at: datetime
    updated_at: datetime


class _EventFields(BaseModel):
    @field_validator("start_at", check_fields=False)
    @classmethod
    def _aware_utc(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            raise ValueError("start_at must include a timezone offset")
        return v.astimezone(timezone.utc)

    @field_validator("timezone", check_fields=False)
    @classmethod
    def _valid_tz(cls, v: str) -> str:
        try:
            ZoneInfo(v)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("unknown timezone")
        return v


class _ListFields(BaseModel):
    @field_validator("rules", check_fields=False)
    @classmethod
    def _rules(cls, v):
        return None if v is None else _clean_rules(v)

    @field_validator("tags", check_fields=False)
    @classmethod
    def _tags(cls, v):
        return None if v is None else _clean_tags(v)

    @field_validator("category", check_fields=False)
    @classmethod
    def _category(cls, v):
        if v is None:
            return v
        return " ".join(v.split())

    @field_validator("venue_images", check_fields=False)
    @classmethod
    def _venue_images(cls, v):
        if v is None:
            return v
        if len(v) > MAX_VENUE_IMAGES:
            raise ValueError(f"at most {MAX_VENUE_IMAGES} venue images")
        return [_http_url(u) for u in v]

    @field_validator("venue_captions", check_fields=False)
    @classmethod
    def _venue_captions(cls, v):
        if v is None:
            return v
        if len(v) > MAX_VENUE_IMAGES:
            raise ValueError(f"at most {MAX_VENUE_IMAGES} captions")
        out = [" ".join(c.split()) for c in v]
        if any(len(c) > MAX_CAPTION for c in out):
            raise ValueError(f"each caption must be {MAX_CAPTION} characters or fewer")
        return out

    @field_validator("artists", check_fields=False)
    @classmethod
    def _artists(cls, v):
        if v is not None and len(v) > MAX_ARTISTS:
            raise ValueError(f"at most {MAX_ARTISTS} artists")
        return v


class EventCreate(_EventFields, _ListFields):
    display_object: Literal["cd", "vinyl", "cassette", "ticket", "card"] = "cd"
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=5000)
    start_at: datetime
    timezone: str = "Asia/Kolkata"
    image_url: Url
    venue_name: str = Field(min_length=1, max_length=200)
    address: str = Field(default="", max_length=500)
    map_link: OptUrl = ""
    ticket_url: Url
    whatsapp_number: Phone = ""
    call_number: Phone = ""
    artists: list[Artist] = []
    rules: list[str] = []
    venue_about: str = Field(default="", max_length=3000)
    venue_images: list[str] = []
    venue_captions: list[str] = []
    category: str = Field(default="", max_length=50)
    tags: list[str] = []
    status: EventStatus = EventStatus.draft

    @field_validator("start_at")
    @classmethod
    def _not_past(cls, v: datetime) -> datetime:
        if v < datetime.now(timezone.utc):
            raise ValueError("start_at must be in the future")
        return v


class EventUpdate(_EventFields, _ListFields):
    display_object: Literal["cd", "vinyl", "cassette", "ticket", "card"] | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, min_length=1, max_length=5000)
    start_at: datetime | None = None
    timezone: str | None = None
    image_url: Url | None = None
    venue_name: str | None = Field(default=None, min_length=1, max_length=200)
    address: str | None = Field(default=None, max_length=500)
    map_link: OptUrl | None = None
    ticket_url: Url | None = None
    whatsapp_number: Phone | None = None
    call_number: Phone | None = None
    artists: list[Artist] | None = None
    rules: list[str] | None = None
    venue_about: str | None = Field(default=None, max_length=3000)
    venue_images: list[str] | None = None
    venue_captions: list[str] | None = None
    category: str | None = Field(default=None, max_length=50)
    tags: list[str] | None = None
    status: EventStatus | None = None
