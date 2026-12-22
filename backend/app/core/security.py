from datetime import datetime, timedelta, timezone

import jwt

from app.core.config import settings

ALGO = "HS256"
COOKIE_NAME = "session"


def create_session_token(email: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": email.lower(), "iat": now, "exp": now + timedelta(hours=settings.session_hours)}
    return jwt.encode(payload, settings.secret_key, algorithm=ALGO)


def read_session_token(token: str) -> str | None:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[ALGO])["sub"]
    except jwt.PyJWTError:
        return None
