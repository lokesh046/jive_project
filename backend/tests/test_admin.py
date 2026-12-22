from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.services import google, storage

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20


@pytest.fixture()
def client(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)

    def override():
        with Session() as s:
            yield s

    app.dependency_overrides[get_db] = override
    monkeypatch.setattr(settings, "admin_emails", "boss@example.com")
    # fake Google: token "good-<email>" is valid for that email
    def fake_verify(cred):
        if cred.startswith("good-"):
            return {"email": cred[5:], "email_verified": True}
        raise ValueError("bad")
    monkeypatch.setattr(google, "verify_google_token", fake_verify)
    monkeypatch.setattr(storage, "upload_image", lambda data: "https://res.cloudinary.com/x/i.png")
    yield TestClient(app)
    app.dependency_overrides.clear()


def login(c, email="boss@example.com"):
    return c.post("/api/auth/google", json={"credential": f"good-{email}"})


def payload(**over):
    p = {"title": "Rock Night", "description": "Loud.", "start_at": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat(),
         "image_url": "https://x/i.jpg", "venue_name": "Hall", "ticket_url": "https://x/t", "status": "published"}
    p.update(over)
    return p


def test_admin_endpoints_require_login(client):
    assert client.get("/api/admin/events").status_code == 401
    assert client.post("/api/admin/events", json=payload()).status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_login_rejects_bad_token_and_non_admin(client):
    assert client.post("/api/auth/google", json={"credential": "junk"}).status_code == 401
    assert login(client, "stranger@example.com").status_code == 403
    assert client.get("/api/admin/events").status_code == 401


def test_login_sets_httponly_cookie_and_me_works(client):
    r = login(client)
    assert r.status_code == 200
    assert "httponly" in r.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").json() == {"email": "boss@example.com"}
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401


def test_removed_admin_loses_access_immediately(client, monkeypatch):
    login(client)
    monkeypatch.setattr(settings, "admin_emails", "")
    assert client.get("/api/admin/events").status_code == 401


def test_crud_flow_and_public_visibility(client):
    login(client)
    r = client.post("/api/admin/events", json=payload())
    assert r.status_code == 201
    ev = r.json()
    assert ev["slug"] == "rock-night"
    assert client.post("/api/admin/events", json=payload()).json()["slug"] == "rock-night-2"
    assert client.get("/api/events/rock-night").status_code == 200

    r = client.put(f"/api/admin/events/{ev['id']}", json={"status": "draft", "title": "Rock Night II"})
    assert r.status_code == 200 and r.json()["status"] == "draft"
    assert client.get("/api/events/rock-night").status_code == 404  # draft hidden

    assert client.delete(f"/api/admin/events/{ev['id']}").status_code == 204
    assert client.get(f"/api/admin/events/{ev['id']}").status_code == 404


@pytest.mark.parametrize("bad", [
    {"start_at": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()},
    {"start_at": "2030-01-01T10:00:00"},            # no timezone
    {"ticket_url": "javascript:alert(1)"},
    {"image_url": "not a url"},
    {"title": ""},
    {"timezone": "Mars/Base"},
])
def test_validation_rejects(client, bad):
    login(client)
    assert client.post("/api/admin/events", json=payload(**bad)).status_code == 422


def test_upload_rules(client):
    login(client)
    ok = client.post("/api/admin/upload", files={"file": ("a.png", PNG, "image/png")})
    assert ok.status_code == 200 and ok.json()["url"].startswith("https://")
    # lies about type: html content named .png
    assert client.post("/api/admin/upload", files={"file": ("a.png", b"<html>", "image/png")}).status_code == 415
    big = PNG + b"0" * (storage.MAX_BYTES + 1)
    assert client.post("/api/admin/upload", files={"file": ("a.png", big, "image/png")}).status_code == 413


def test_upload_requires_login(client):
    assert client.post("/api/admin/upload", files={"file": ("a.png", PNG, "image/png")}).status_code == 401


ARTIST = {"name": "DJ Nova", "role": "Headliner", "photo_url": "https://res.cloudinary.com/x/nova.jpg", "bio": "Live set.", "link": "https://instagram.com/nova"}


def test_artists_and_rules_roundtrip_and_public(client):
    login(client)
    r = client.post("/api/admin/events", json=payload(artists=[ARTIST, {**ARTIST, "name": "  Mira  ", "link": ""}],
                                                        rules=["18+ only", "  ", "No outside food  "]))
    assert r.status_code == 201, r.text
    ev = r.json()
    assert [a["name"] for a in ev["artists"]] == ["DJ Nova", "Mira"]   # order kept, names trimmed
    assert ev["rules"] == ["18+ only", "No outside food"]              # blanks dropped, trimmed
    pub = client.get("/api/events/rock-night").json()
    assert pub["artists"][0]["role"] == "Headliner" and pub["rules"] == ["18+ only", "No outside food"]

    # update replaces the lists; omitting them leaves them alone
    assert client.put(f"/api/admin/events/{ev['id']}", json={"rules": ["Doors close at 11 PM"]}).json()["rules"] == ["Doors close at 11 PM"]
    assert len(client.put(f"/api/admin/events/{ev['id']}", json={"title": "Rock Night 2"}).json()["artists"]) == 2
    assert client.put(f"/api/admin/events/{ev['id']}", json={"artists": []}).json()["artists"] == []


def test_events_without_artists_default_to_empty(client):
    login(client)
    ev = client.post("/api/admin/events", json=payload()).json()
    assert ev["artists"] == [] and ev["rules"] == []


@pytest.mark.parametrize("bad", [
    {"artists": [{**ARTIST, "photo_url": ""}]},                       # photo required
    {"artists": [{**ARTIST, "name": ""}]},
    {"artists": [{**ARTIST, "link": "javascript:alert(1)"}]},
    {"artists": [{**ARTIST, "photo_url": "data:image/png;base64,AAAA"}]},
    {"artists": [ARTIST] * 31},
    {"rules": ["r"] * 31},
    {"rules": ["x" * 201]},
])
def test_artist_rule_validation(client, bad):
    login(client)
    assert client.post("/api/admin/events", json=payload(**bad)).status_code == 422


def test_venue_images_roundtrip_and_validation(client):
    login(client)
    imgs = ["https://res.cloudinary.com/x/a.jpg", "https://res.cloudinary.com/x/b.jpg"]
    ev = client.post("/api/admin/events", json=payload(venue_images=imgs)).json()
    assert ev["venue_images"] == imgs
    assert client.get("/api/events/rock-night").json()["venue_images"] == imgs
    assert client.put(f"/api/admin/events/{ev['id']}", json={"venue_images": imgs[::-1]}).json()["venue_images"] == imgs[::-1]
    assert client.put(f"/api/admin/events/{ev['id']}", json={"title": "x"}).json()["venue_images"] == imgs[::-1]
    assert client.post("/api/admin/events", json=payload()).json()["venue_images"] == []
    for bad in (["javascript:alert(1)"], ["not a url"], ["https://x/i.jpg"] * 13):
        assert client.post("/api/admin/events", json=payload(venue_images=bad)).status_code == 422


def test_venue_about_roundtrip_and_limits(client):
    login(client)
    text = "An open-air arena.\n\nCapacity 5,000. Parking on site."
    ev = client.post("/api/admin/events", json=payload(venue_about=text)).json()
    assert ev["venue_about"] == text
    assert client.get("/api/events/rock-night").json()["venue_about"] == text
    assert client.put(f"/api/admin/events/{ev['id']}", json={"title": "x"}).json()["venue_about"] == text   # untouched
    assert client.put(f"/api/admin/events/{ev['id']}", json={"venue_about": ""}).json()["venue_about"] == ""  # can be cleared
    assert client.post("/api/admin/events", json=payload()).json()["venue_about"] == ""
    assert client.post("/api/admin/events", json=payload(venue_about="x" * 3001)).status_code == 422


def test_category_and_tags_are_cleaned(client):
    login(client)
    r = client.post("/api/admin/events", json=payload(
        category="  Live   music ", tags=[" Techno", "#house", "techno", "", "  after   party  "]))
    assert r.status_code == 201
    body = r.json()
    assert body["category"] == "Live music"
    assert body["tags"] == ["Techno", "house", "after party"]
    assert body["ticket_clicks"] == 0
    public = client.get(f"/api/events/{body['slug']}").json()
    assert public["category"] == "Live music" and public["tags"] == ["Techno", "house", "after party"]


def test_tag_limits(client):
    login(client)
    assert client.post("/api/admin/events", json=payload(tags=[f"t{i}" for i in range(11)])).status_code == 422
    assert client.post("/api/admin/events", json=payload(tags=["x" * 31])).status_code == 422
    assert client.post("/api/admin/events", json=payload(category="c" * 51)).status_code == 422
    assert client.post("/api/admin/events", json=payload(tags=[f"t{i}" for i in range(10)])).status_code == 201


def test_update_category_and_tags_and_clicks_are_read_only(client):
    login(client)
    created = client.post("/api/admin/events", json=payload()).json()
    r = client.put(f"/api/admin/events/{created['id']}", json={"category": "Comedy", "tags": ["stand-up"], "ticket_clicks": 999})
    assert r.status_code == 200
    assert r.json()["category"] == "Comedy" and r.json()["tags"] == ["stand-up"]
    assert r.json()["ticket_clicks"] == 0


def test_admin_sees_click_counts(client):
    login(client)
    created = client.post("/api/admin/events", json=payload()).json()
    for _ in range(2):
        client.post(f"/api/events/{created['slug']}/click")
    assert client.get(f"/api/admin/events/{created['id']}").json()["ticket_clicks"] == 2
    assert client.get("/api/admin/events").json()[0]["ticket_clicks"] == 2


def test_venue_captions_stay_aligned_with_images(client):
    login(client)
    imgs = ["https://example.com/a.jpg", "https://example.com/b.jpg", "https://example.com/c.jpg"]
    ev = client.post("/api/admin/events", json=payload(venue_images=imgs, venue_captions=["  Main   hall ", "Rooftop"])).json()
    assert ev["venue_captions"] == ["Main hall", "Rooftop", ""]
    assert client.get("/api/events/rock-night").json()["venue_captions"] == ["Main hall", "Rooftop", ""]
    # dropping an image shortens the captions; none sent for a new event means blanks
    r = client.put(f"/api/admin/events/{ev['id']}", json={"venue_images": imgs[:1], "venue_captions": ["Main hall"]}).json()
    assert r["venue_images"] == imgs[:1] and r["venue_captions"] == ["Main hall"]
    assert client.put(f"/api/admin/events/{ev['id']}", json={"title": "x"}).json()["venue_captions"] == ["Main hall"]
    assert client.post("/api/admin/events", json=payload(venue_images=imgs)).json()["venue_captions"] == ["", "", ""]
    assert client.post("/api/admin/events", json=payload(venue_captions=["x" * 121])).status_code == 422
    assert client.post("/api/admin/events", json=payload(venue_captions=["x"] * 13)).status_code == 422
