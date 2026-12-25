import re

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.ratelimit import upload_limiter
from app.db.session import get_db
from app.deps import current_admin
from app.api.public.contact import CATEGORIES_KEY, read_categories
from app.api.public.site import HERO_KEY
from app.models import ContactMessage, Event, SiteSetting
from app.schemas.contact import ContactCategories, ContactMessageOut
from app.schemas.event import EventAdminOut, EventCreate, EventUpdate
from app.schemas.site import HeroImages
from app.services import storage

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(current_admin)])


def _slugify(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:150] or "event"


def _unique_slug(db: Session, title: str) -> str:
    base = _slugify(title)
    slug, n = base, 2
    while db.scalar(select(Event.id).where(Event.slug == slug)):
        slug, n = f"{base}-{n}", n + 1
    return slug


def _get_or_404(db: Session, event_id: int) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    return event


@router.get("/events", response_model=list[EventAdminOut])
def list_all(db: Session = Depends(get_db)):
    return db.scalars(select(Event).order_by(Event.start_at.desc())).all()


@router.get("/events/{event_id}", response_model=EventAdminOut)
def get_one(event_id: int, db: Session = Depends(get_db)):
    return _get_or_404(db, event_id)


def _align(images: list, captions: list) -> list[str]:
    """One caption per image, in the same order (pad with blanks / drop extras)."""
    return [(captions[i] if i < len(captions) else "") for i in range(len(images))]


@router.post("/events", response_model=EventAdminOut, status_code=status.HTTP_201_CREATED)
def create(body: EventCreate, db: Session = Depends(get_db)):
    data = body.model_dump()
    data["venue_captions"] = _align(data["venue_images"], data["venue_captions"])
    event = Event(**data, slug=_unique_slug(db, body.title))
    db.add(event)
    db.commit()
    return event


@router.put("/events/{event_id}", response_model=EventAdminOut)
def update(event_id: int, body: EventUpdate, db: Session = Depends(get_db)):
    event = _get_or_404(db, event_id)
    for key, value in body.model_dump(exclude_unset=True).items():
        if value is None:
            raise HTTPException(422, f"{key} cannot be null")
        setattr(event, key, value)
    event.venue_captions = _align(event.venue_images, event.venue_captions or [])
    db.commit()
    return event


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(event_id: int, db: Session = Depends(get_db)):
    db.delete(_get_or_404(db, event_id))
    db.commit()


@router.post("/upload", dependencies=[Depends(upload_limiter)])
async def upload(file: UploadFile = File(...)):
    data = await file.read(storage.MAX_BYTES + 1)
    if len(data) > storage.MAX_BYTES:
        raise HTTPException(413, "Image must be 5 MB or smaller")
    if storage.detect_image_type(data) is None:
        raise HTTPException(415, "Only JPEG, PNG or WebP images are allowed")
    try:
        return {"url": storage.upload_image(data)}
    except Exception:
        raise HTTPException(502, "Image upload failed")


@router.get("/site/hero-images", response_model=HeroImages)
def get_hero_images(db: Session = Depends(get_db)):
    row = db.get(SiteSetting, HERO_KEY)
    return HeroImages(images=row.value if row else [])


@router.put("/site/hero-images", response_model=HeroImages)
def set_hero_images(body: HeroImages, db: Session = Depends(get_db)):
    """Replace the hero photo list. An empty list puts the built-in defaults back."""
    row = db.get(SiteSetting, HERO_KEY)
    if row is None:
        db.add(SiteSetting(key=HERO_KEY, value=body.images))
    else:
        row.value = body.images
    db.commit()
    return body


@router.get("/contact/categories", response_model=ContactCategories)
def get_contact_categories(db: Session = Depends(get_db)):
    return ContactCategories(categories=read_categories(db))


@router.put("/contact/categories", response_model=ContactCategories)
def set_contact_categories(body: ContactCategories, db: Session = Depends(get_db)):
    row = db.get(SiteSetting, CATEGORIES_KEY)
    if row is None:
        db.add(SiteSetting(key=CATEGORIES_KEY, value=body.categories))
    else:
        row.value = body.categories
    db.commit()
    return body


@router.get("/contact/messages", response_model=list[ContactMessageOut])
def list_messages(db: Session = Depends(get_db)):
    return db.scalars(select(ContactMessage).order_by(ContactMessage.id.desc()).limit(500)).all()


@router.delete("/contact/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_message(message_id: int, db: Session = Depends(get_db)):
    message = db.get(ContactMessage, message_id)
    if message is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Message not found")
    db.delete(message)
    db.commit()
