import logging
import time
from pathlib import Path
from xml.sax.saxutils import escape

import requests

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import HTMLResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.ratelimit import public_limiter
from app.db.session import get_db
from app.models import Event, EventStatus
from app.services import share

log = logging.getLogger(__name__)

# nginx sends /events/<slug> here, so a link pasted into WhatsApp comes back with its preview tags.
router = APIRouter(prefix="/share", tags=["link previews"], dependencies=[Depends(public_limiter)])

_cache: dict[str, tuple[float, str]] = {}
URL_TTL = 60  # seconds a page fetched from the live site is reused


def _remote_template(url: str) -> str:
    """FRONTEND_INDEX as a web address (frontend on Vercel, API on Render): fetch the live page, reuse it for a minute,
    and fall back to the last good copy if the site cannot be reached."""
    cached = _cache.get(url)
    now = time.monotonic()
    if cached and now - cached[0] < URL_TTL:
        return cached[1]
    try:
        r = requests.get(url, timeout=5, headers={"User-Agent": "jive-preview/1.0"})
        r.raise_for_status()
        text = r.text
    except requests.RequestException:
        log.warning("cannot fetch FRONTEND_INDEX %s", url)
        if cached:
            return cached[1]
        raise HTTPException(503, "Page template unavailable")
    _cache[url] = (now, text)
    return text


def _template() -> str:
    """The built index.html, re-read only when the file changes (a new deploy)."""
    if not settings.frontend_index:
        raise HTTPException(503, "FRONTEND_INDEX is not set")
    if settings.frontend_index.startswith(("http://", "https://")):
        return _remote_template(settings.frontend_index)
    path = Path(settings.frontend_index)
    try:
        mtime = path.stat().st_mtime
        cached = _cache.get(str(path))
        if cached and cached[0] == mtime:
            return cached[1]
        text = path.read_text(encoding="utf-8")
    except OSError:
        log.warning("cannot read FRONTEND_INDEX %s", path)
        raise HTTPException(503, "Page template unavailable")
    _cache[str(path)] = (mtime, text)
    return text


@router.get("/sitemap.xml")
def sitemap(db: Session = Depends(get_db)):
    """The home page and every published event, so search engines find new events by themselves."""
    site = settings.public_site_url.rstrip("/")
    slugs = db.scalars(select(Event.slug).where(Event.status == EventStatus.published).order_by(Event.start_at))
    urls = [f"{site}/"] + [f"{site}/events/{slug}" for slug in slugs]
    body = "".join(f"<url><loc>{escape(u)}</loc></url>" for u in urls)
    xml = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>'
    return Response(xml, media_type="application/xml", headers={"Cache-Control": "public, max-age=3600"})


@router.get("/events/{slug}", response_class=HTMLResponse)
def event_page(slug: str, db: Session = Depends(get_db)):
    template = _template()
    event = db.scalar(select(Event).where(Event.slug == slug, Event.status == EventStatus.published))
    if event is None:
        # same shell, so the app shows its own "not found" page; no event details leak
        return HTMLResponse(template, status_code=404)
    return HTMLResponse(
        share.inject(template, event, settings.public_site_url),
        headers={"Cache-Control": "public, max-age=120"},
    )
