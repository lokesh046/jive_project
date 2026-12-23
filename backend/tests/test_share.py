import json
import re
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.public import share as share_routes
from app.core.config import settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import Event, EventStatus
from app.services import share

SHELL = """<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="description" content="JIVE Experiences — upcoming nights, shows and events. Book your tickets." />
    <title>JIVE Experiences</title>
    <script type="module" src="/assets/index-abc.js"></script>
  </head>
  <body><div id="root"></div></body>
</html>
"""
CLOUD = "https://res.cloudinary.com/demo/image/upload/v123/poster.jpg"


class Meta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta, self.title, self.links, self.scripts, self._in_title = {}, "", {}, [], False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta":
            self.meta[a.get("property") or a.get("name")] = a.get("content")
        elif tag == "link":
            self.links[a.get("rel")] = a.get("href")
        elif tag == "title":
            self._in_title = True
        elif tag == "script":
            self.scripts.append(a)

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title:
            self.title += data


def parse(text):
    p = Meta()
    p.feed(text)
    return p


@pytest.fixture()
def client(tmp_path, monkeypatch):
    index = tmp_path / "index.html"
    index.write_text(SHELL, encoding="utf-8")
    monkeypatch.setattr(settings, "frontend_index", str(index))
    monkeypatch.setattr(settings, "public_site_url", "https://app.example.com/")
    share_routes._cache.clear()

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    start = datetime(2027, 1, 19, 15, 44, tzinfo=timezone.utc)  # 9:14 pm in Kolkata

    def mk(slug, title="Midnight Techno", status=EventStatus.published, **kw):
        base = dict(slug=slug, title=title, description="Two floors of techno.\n\nDoors at nine.", start_at=start,
                    image_url=CLOUD, venue_name="The Vault", address="Hyderabad", ticket_url="https://x/t", status=status)
        base.update(kw)
        return Event(**base)

    with Session() as s:
        s.add_all([
            mk("midnight-techno"),
            mk("draft-night", status=EventStatus.draft),
            mk("plain-image", image_url="https://picsum.photos/seed/a/1600/1600"),
            mk("hostile", title='"><script>alert(1)</script> & <b>', description='</script><img src=x onerror=alert(1)> \\1 \\g<0>'),
            mk("long", description="word " * 200),
        ])
        s.commit()

    def override():
        with Session() as s:
            yield s

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


def get(client, slug):
    return client.get(f"/share/events/{slug}")


def test_event_page_carries_preview_tags_and_keeps_the_app(client):
    r = get(client, "midnight-techno")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/html")
    m = parse(r.text)
    assert m.title == "Midnight Techno — JIVE Experiences"
    assert m.meta["og:title"] == "Midnight Techno — JIVE Experiences"
    assert m.meta["og:url"] == "https://app.example.com/events/midnight-techno"
    assert m.links["canonical"] == "https://app.example.com/events/midnight-techno"
    assert m.meta["og:type"] == "website" and m.meta["og:site_name"] == "JIVE Experiences"
    assert m.meta["twitter:card"] == "summary_large_image"
    assert m.meta["og:image"] == m.meta["twitter:image"]
    # the single-page app still loads from the same document
    assert any(s.get("src") == "/assets/index-abc.js" for s in m.scripts)
    assert '<div id="root">' in r.text


def test_description_has_date_time_and_place_in_the_events_own_timezone(client):
    m = parse(get(client, "midnight-techno").text)
    assert m.meta["og:description"].startswith("Tue, 19 Jan 2027 · 9:14 pm · The Vault, Hyderabad — Two floors of techno. Doors at nine.")
    assert m.meta["description"] == m.meta["og:description"]
    assert "Book your tickets" not in get(client, "midnight-techno").text  # old generic description replaced


def test_cloudinary_image_is_cropped_to_the_preview_shape(client):
    m = parse(get(client, "midnight-techno").text)
    assert m.meta["og:image"] == "https://res.cloudinary.com/demo/image/upload/c_fill,w_1200,h_630,q_auto,f_jpg/v123/poster.jpg"
    assert m.meta["og:image:width"] == "1200" and m.meta["og:image:height"] == "630"


def test_the_sites_own_preview_tags_do_not_compete_with_the_events(client, tmp_path):
    index = tmp_path / "index.html"
    index.write_text(SHELL.replace("</head>", '''  <meta property="og:title" content="HOME PAGE" />
    <meta property="og:image" content="https://app.example.com/brand/jive-banner.jpg" />
    <meta name="twitter:card" content="summary" />
    <link rel="canonical" href="https://app.example.com/" />
  </head>'''), encoding="utf-8")
    text = get(client, "midnight-techno").text
    assert "HOME PAGE" not in text and "jive-banner" not in text
    assert text.count('property="og:title"') == 1 and text.count('property="og:image"') == 1
    assert text.count('rel="canonical"') == 1 and text.count('name="twitter:card"') == 1


def test_other_image_hosts_are_used_unchanged(client):
    m = parse(get(client, "plain-image").text)
    assert m.meta["og:image"] == "https://picsum.photos/seed/a/1600/1600"
    assert "og:image:width" not in m.meta


def test_already_transformed_cloudinary_url_is_left_alone():
    url = "https://res.cloudinary.com/demo/image/upload/w_500,c_fill/v1/x.jpg"
    assert share.preview_image(url) == (url, False)


def test_long_description_is_cut_for_messengers(client):
    d = parse(get(client, "long").text).meta["og:description"]
    assert len(d) <= 200 and d.endswith("…")


def test_event_text_cannot_break_out_of_the_html(client):
    text = get(client, "hostile").text
    assert "<script>alert(1)</script>" not in text
    assert "<img src=x" not in text
    m = parse(text)
    assert m.meta["og:title"] == '"><script>alert(1)</script> & <b> — JIVE Experiences'  # intact as text, not markup
    # backslashes survive and are not read as regex group references
    assert "\\1 \\g<0>" in m.meta["og:description"]
    # exactly one JSON-LD script, and it still parses
    ld = re.findall(r'<script type="application/ld\+json">(.*?)</script>', text, re.S)
    assert len(ld) == 1
    assert json.loads(ld[0])["name"].startswith('"><script>')
    assert "<" not in ld[0] and ">" not in ld[0]


def test_structured_event_data_for_search_engines(client):
    text = get(client, "midnight-techno").text
    data = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', text, re.S).group(1))
    assert data["@type"] == "Event" and data["name"] == "Midnight Techno"
    assert data["startDate"] == "2027-01-19T21:14:00+05:30"
    assert data["location"]["name"] == "The Vault"
    assert data["offers"]["url"] == "https://x/t"


def test_draft_and_unknown_get_the_plain_shell_with_404_and_no_details(client):
    for slug in ("draft-night", "nope"):
        r = get(client, slug)
        assert r.status_code == 404
        assert r.text == SHELL
        assert "Midnight" not in r.text and "og:title" not in r.text


def test_missing_template_is_503_so_nginx_can_fall_back(client, monkeypatch):
    monkeypatch.setattr(settings, "frontend_index", "/nonexistent/index.html")
    assert get(client, "midnight-techno").status_code == 503
    monkeypatch.setattr(settings, "frontend_index", "")
    assert get(client, "midnight-techno").status_code == 503


def test_template_is_reread_after_a_new_deploy(client, tmp_path):
    first = parse(get(client, "midnight-techno").text)
    assert "/assets/index-abc.js" in str([s.get("src") for s in first.scripts])
    index = tmp_path / "index.html"
    index.write_text(SHELL.replace("index-abc", "index-new"), encoding="utf-8")
    import os
    st = index.stat()
    os.utime(index, (st.st_atime, st.st_mtime + 5))
    assert "/assets/index-new.js" in get(client, "midnight-techno").text


def test_page_is_cacheable_briefly(client):
    assert get(client, "midnight-techno").headers["cache-control"] == "public, max-age=120"


def test_naive_database_timestamps_are_treated_as_utc():
    e = Event(slug="s", title="t", description="d", start_at=datetime(2027, 1, 19, 15, 44), timezone="Asia/Kolkata",
              image_url="https://x/i.jpg", venue_name="V", ticket_url="https://x/t")
    assert share.when_text(e) == "Tue, 19 Jan 2027 · 9:14 pm"


def test_production_needs_the_two_new_settings(monkeypatch):
    monkeypatch.setattr(settings, "public_site_url", "http://localhost:5173")
    monkeypatch.setattr(settings, "frontend_index", "")
    problems = " ".join(settings.production_problems())
    assert "PUBLIC_SITE_URL" in problems and "FRONTEND_INDEX" in problems
    monkeypatch.setattr(settings, "public_site_url", "https://app.example.com")
    monkeypatch.setattr(settings, "frontend_index", "/srv/jive/frontend/dist/index.html")
    problems = " ".join(settings.production_problems())
    assert "PUBLIC_SITE_URL" not in problems and "FRONTEND_INDEX" not in problems


def test_template_can_come_from_the_live_site(client, monkeypatch):
    calls = []

    class Resp:
        text = SHELL

        def raise_for_status(self):
            pass

    def fake_get(url, **kw):
        calls.append(url)
        return Resp()

    monkeypatch.setattr(settings, "frontend_index", "https://app.example.com/")
    monkeypatch.setattr(share_routes.requests, "get", fake_get)
    share_routes._cache.clear()
    r = get(client, "midnight-techno")
    assert r.status_code == 200 and "og:title" in r.text
    get(client, "midnight-techno")
    assert calls == ["https://app.example.com/"]  # second request reused the copy


def test_live_site_down_uses_last_copy_then_503(client, monkeypatch):
    import requests as rq

    def boom(url, **kw):
        raise rq.ConnectionError("down")

    monkeypatch.setattr(settings, "frontend_index", "https://app.example.com/")
    monkeypatch.setattr(share_routes.requests, "get", boom)
    share_routes._cache.clear()
    assert get(client, "midnight-techno").status_code == 503  # nothing cached yet
    share_routes._cache["https://app.example.com/"] = (0.0, SHELL)  # stale copy
    assert get(client, "midnight-techno").status_code == 200  # served stale rather than failing


def test_sitemap_lists_the_home_page(client):
    r = client.get("/share/sitemap.xml")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/xml")
    assert "<loc>" in r.text and "/</loc>" in r.text
