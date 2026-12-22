from fastapi import Cookie, HTTPException, status

from app.core.config import settings
from app.core.security import COOKIE_NAME, read_session_token


def current_admin(session: str | None = Cookie(default=None, alias=COOKIE_NAME)) -> str:
    """Returns the admin email. Allow-list is re-checked on every request."""
    email = read_session_token(session) if session else None
    if not email or email not in settings.admin_email_set:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return email
