import logging

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.ratelimit import client_ip, login_limiter
from app.core.security import COOKIE_NAME, create_session_token
from app.db.session import get_db
from app.deps import current_admin
from app.models import Admin
from app.services import google

log = logging.getLogger("app.auth")
router = APIRouter(prefix="/auth", tags=["auth"])


class GoogleLogin(BaseModel):
    credential: str


@router.post("/google", dependencies=[Depends(login_limiter)])
def google_login(body: GoogleLogin, request: Request, response: Response, db: Session = Depends(get_db)):
    try:
        claims = google.verify_google_token(body.credential)
    except ValueError:
        log.warning("login rejected: invalid google token ip=%s", client_ip(request))
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid Google token")
    email = claims["email"].lower()
    if email not in settings.admin_email_set:
        log.warning("login rejected: not an admin email=%s ip=%s", email, client_ip(request))
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account is not an admin")
    if not db.scalar(select(Admin).where(Admin.email == email)):
        db.add(Admin(email=email))
        db.commit()
    response.set_cookie(
        COOKIE_NAME, create_session_token(email), httponly=True,
        secure=settings.cookie_secure, samesite=settings.cookie_samesite,
        max_age=settings.session_hours * 3600, path="/",
    )
    log.info("admin login email=%s ip=%s", email, client_ip(request))
    return {"email": email}


@router.get("/me")
def me(email: str = Depends(current_admin)):
    return {"email": email}


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")
