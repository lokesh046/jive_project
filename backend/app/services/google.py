from google.auth.transport import requests as g_requests
from google.oauth2 import id_token

from app.core.config import settings


def verify_google_token(credential: str) -> dict:
    """Verify a Google ID token; returns its claims. Raises ValueError if invalid."""
    claims = id_token.verify_oauth2_token(credential, g_requests.Request(), settings.google_client_id)
    if not claims.get("email_verified"):
        raise ValueError("Email not verified")
    return claims
