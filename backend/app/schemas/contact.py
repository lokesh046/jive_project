import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, field_validator

MAX_CATEGORIES = 20
_EMAIL = re.compile(r"^[^@\s<>,;\"]+@[^@\s<>,;\"]+\.[^@\s<>,;\"]+$")


class ContactCategories(BaseModel):
    categories: list[str] = []

    @field_validator("categories")
    @classmethod
    def _clean(cls, value: list[str]) -> list[str]:
        out: list[str] = []
        for raw in value:
            name = " ".join(raw.split())
            if not name:
                continue
            if len(name) > 60:
                raise ValueError("Each category must be at most 60 characters")
            if name not in out:
                out.append(name)
        if len(out) > MAX_CATEGORIES:
            raise ValueError(f"At most {MAX_CATEGORIES} categories are allowed")
        return out


class ContactCreate(BaseModel):
    name: str
    email: str
    phone: str
    category: str = ""
    message: str = ""
    # hidden on the page: only automated form fillers put something here
    website: str = ""

    @field_validator("message")
    @classmethod
    def _message(cls, v: str) -> str:
        v = v.strip()
        if len(v) > 1000:
            raise ValueError("Keep the description to 1000 characters")
        return v

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = " ".join(v.split())
        if not 2 <= len(v) <= 80:
            raise ValueError("Enter your name (2 to 80 characters)")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip()
        if len(v) > 254 or not _EMAIL.match(v):
            raise ValueError("Enter a valid email address")
        return v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        v = v.strip()
        digits = re.sub(r"\D", "", v)
        if not re.fullmatch(r"\+?[\d\s()-]+", v) or not 7 <= len(digits) <= 15 or len(v) > 20:
            raise ValueError("Enter a valid phone number")
        return v


class ContactMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    phone: str
    category: str
    message: str
    emailed: bool
    created_at: datetime
