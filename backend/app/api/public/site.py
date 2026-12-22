from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.ratelimit import public_limiter
from app.db.session import get_db
from app.models import SiteSetting
from app.schemas.site import HeroImages

router = APIRouter(prefix="/site", tags=["site"], dependencies=[Depends(public_limiter)])

HERO_KEY = "hero_images"


@router.get("/hero-images", response_model=HeroImages)
def hero_images(response: Response, db: Session = Depends(get_db)):
    """Photos scattered around the home hero. Empty means "use the built-in defaults"."""
    response.headers["Cache-Control"] = "public, max-age=60"
    row = db.get(SiteSetting, HERO_KEY)
    return HeroImages(images=row.value if row else [])
