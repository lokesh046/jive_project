"""Link previews. WhatsApp, Instagram, iMessage, Slack and Google read the HTML they are served and do not run
JavaScript, so an event page must arrive with its title, description and image already in the <head>.
This module builds those tags and splices them into the built single-page-app index.html."""
import html
import json
import re
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.models import Event

_CLOUDINARY = re.compile(r"^(https://res\.cloudinary\.com/[^/]+/image/upload/)(.+)$")
_HAS_TRANSFORM = re.compile(r"^[a-z]{1,3}_[^/]+/")
_DESCRIPTION_MAX = 200


def preview_image(url: str) -> tuple[str, bool]:
    """A 1200x630 crop (the shape every messenger shows), kept small so WhatsApp accepts it.
    Returns (url, was_cropped). Images that are not on Cloudinary are used as they are."""
    m = _CLOUDINARY.match(url)
    if not m or _HAS_TRANSFORM.match(m.group(2)):
        return url, False
    return f"{m.group(1)}c_fill,w_1200,h_630,q_auto,f_jpg/{m.group(2)}", True


def _local(event: Event) -> datetime:
    start = event.start_at if event.start_at.tzinfo else event.start_at.replace(tzinfo=timezone.utc)
    return start.astimezone(ZoneInfo(event.timezone))


def when_text(event: Event) -> str:
    t = _local(event)
    return f"{t:%a}, {t.day} {t:%b %Y} · {t.hour % 12 or 12}:{t:%M} {'am' if t.hour < 12 else 'pm'}"


def description(event: Event) -> str:
    where = ", ".join(p for p in (event.venue_name, event.address) if p)
    lead = f"{when_text(event)} · {where}"
    body = " ".join(event.description.split())
    text = f"{lead} — {body}"
    if len(text) > _DESCRIPTION_MAX:
        text = text[: _DESCRIPTION_MAX - 1].rstrip() + "…"
    return text


def _event_json_ld(event: Event, page: str, image: str, desc: str) -> dict:
    data: dict = {
        "@context": "https://schema.org",
        "@type": "Event",
        "name": event.title,
        "startDate": _local(event).isoformat(),
        "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
        "location": {"@type": "Place", "name": event.venue_name, "address": event.address or event.venue_name},
        "image": [image],
        "description": desc,
        "url": page,
        "organizer": {"@type": "Organization", "name": "JIVE Experiences"},
    }
    if event.ticket_url:
        data["offers"] = {"@type": "Offer", "url": event.ticket_url, "availability": "https://schema.org/InStock"}
    return data


def head_tags(event: Event, site_url: str) -> tuple[str, str, str]:
    """Returns (title, description, block of tags to add before </head>)."""
    page = f"{site_url.rstrip('/')}/events/{event.slug}"
    title = f"{event.title} — JIVE Experiences"
    desc = description(event)
    image, cropped = preview_image(event.image_url)
    e = html.escape
    tags = [
        f'<link rel="canonical" href="{e(page)}" />',
        '<meta property="og:type" content="website" />',
        '<meta property="og:site_name" content="JIVE Experiences" />',
        f'<meta property="og:title" content="{e(title)}" />',
        f'<meta property="og:description" content="{e(desc)}" />',
        f'<meta property="og:url" content="{e(page)}" />',
        f'<meta property="og:image" content="{e(image)}" />',
        f'<meta property="og:image:alt" content="{e(event.title)}" />',
    ]
    if cropped:
        tags += ['<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />']
    tags += [
        '<meta name="twitter:card" content="summary_large_image" />',
        f'<meta name="twitter:title" content="{e(title)}" />',
        f'<meta name="twitter:description" content="{e(desc)}" />',
        f'<meta name="twitter:image" content="{e(image)}" />',
    ]
    # <, > and & are written as \\u escapes (still valid JSON), so no event text can close the script early
    # or open an HTML comment inside it
    ld = json.dumps(_event_json_ld(event, page, image, desc), ensure_ascii=False)
    ld = ld.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    tags.append(f'<script type="application/ld+json">{ld}</script>')
    return title, desc, "\n    ".join(tags)


_TITLE = re.compile(r"<title>.*?</title>", re.S | re.I)
_DESC = re.compile(r'<meta\s+name="description"[^>]*>', re.I)
# the site's own preview tags (they describe the home page) must go, or crawlers could read those first
_OWN_PREVIEW = re.compile(r'\s*<meta\s+(?:property|name)="(?:og|twitter):[^"]*"[^>]*>|\s*<link\s+rel="canonical"[^>]*>', re.I)


def inject(template: str, event: Event, site_url: str) -> str:
    """The built index.html with this event's title, description and preview tags in its <head>."""
    title, desc, block = head_tags(event, site_url)
    e = html.escape
    new_title = f"<title>{e(title)}</title>"
    new_desc = f'<meta name="description" content="{e(desc)}" />'
    # callables, not strings, so backslashes in event text are never read as regex group references
    out = _OWN_PREVIEW.sub("", template)
    out = _TITLE.sub(lambda _: new_title, out, count=1) if _TITLE.search(out) else out
    out = _DESC.sub(lambda _: new_desc, out, count=1) if _DESC.search(out) else out.replace("</head>", f"{new_desc}\n  </head>", 1)
    return out.replace("</head>", f"    {block}\n  </head>", 1)
