from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response
from sqlalchemy.orm import Session, sessionmaker

from app.core.ratelimit import contact_limiter, public_limiter
from app.db.session import get_db
from app.models import ContactMessage, SiteSetting
from app.schemas.contact import ContactCategories, ContactCreate
from app.services import mail

router = APIRouter(prefix="/contact", tags=["contact"])

CATEGORIES_KEY = "contact_categories"
# offered until the admin adds their own, so the form always has a category box
DEFAULT_CATEGORIES = ["General enquiry"]


def read_categories(db: Session) -> list[str]:
    row = db.get(SiteSetting, CATEGORIES_KEY)
    return row.value if row else []


@router.get("/categories", response_model=ContactCategories, dependencies=[Depends(public_limiter)])
def categories(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "public, max-age=60"
    return ContactCategories(categories=read_categories(db) or DEFAULT_CATEGORIES)


def _notify(bind, message_id: int) -> None:
    """Runs after the reply is sent, so a slow mail service never delays the visitor."""
    with sessionmaker(bind=bind)() as db:
        m = db.get(ContactMessage, message_id)
        if m and mail.send_contact_email(name=m.name, email=m.email, phone=m.phone, category=m.category,
                                              message=m.message):
            m.emailed = True
            db.commit()


@router.post("", status_code=201, dependencies=[Depends(contact_limiter)])
def send(body: ContactCreate, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    if body.website:  # a bot: pretend it worked
        return {"ok": True}
    allowed = read_categories(db) or DEFAULT_CATEGORIES
    if body.category not in allowed:
        raise HTTPException(422, "Choose a category from the list")
    message = ContactMessage(name=body.name, email=body.email, phone=body.phone,
                             category=body.category, message=body.message)
    db.add(message)
    db.commit()
    tasks.add_task(_notify, db.get_bind(), message.id)
    return {"ok": True}
