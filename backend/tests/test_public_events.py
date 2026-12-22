from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import Event, EventStatus


@pytest.fixture()
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    now = datetime.now(timezone.utc)

    def mk(slug, days, status):
        return Event(slug=slug, title=slug, description="d", start_at=now + timedelta(days=days),
                     image_url="https://x/i.jpg", venue_name="V", ticket_url="https://x/t", status=status)

    with Session() as s:
        s.add_all([mk("soon", 2, EventStatus.published), mk("later", 9, EventStatus.published),
                   mk("past", -3, EventStatus.published), mk("older", -10, EventStatus.published),
                   mk("hidden", 5, EventStatus.draft)])
        s.commit()

    def override():
        with Session() as s:
            yield s

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_lists_only_upcoming_published_sorted(client):
    slugs = [e["slug"] for e in client.get("/api/events").json()]
    assert slugs == ["soon", "later"]


def test_include_past(client):
    slugs = [e["slug"] for e in client.get("/api/events?include_past=true").json()]
    assert slugs == ["older", "past", "soon", "later"]


def test_when_all_matches_include_past(client):
    assert [e["slug"] for e in client.get("/api/events?when=all").json()] == ["older", "past", "soon", "later"]


def test_when_past_is_the_archive_newest_first(client):
    assert [e["slug"] for e in client.get("/api/events?when=past").json()] == ["past", "older"]


def test_when_upcoming_is_explicit_default(client):
    assert [e["slug"] for e in client.get("/api/events?when=upcoming").json()] == ["soon", "later"]


def test_when_rejects_unknown_value(client):
    assert client.get("/api/events?when=yesterday").status_code == 422


def test_past_event_detail_still_opens(client):
    assert client.get("/api/events/older").status_code == 200


def test_public_output_has_category_and_tags_but_not_click_count(client):
    body = client.get("/api/events/soon").json()
    assert body["category"] == "" and body["tags"] == []
    assert "ticket_clicks" not in body


def test_ticket_click_counts_and_is_204(client):
    for _ in range(3):
        assert client.post("/api/events/soon/click").status_code == 204
    from app.db.session import get_db
    from app.main import app
    from app.models import Event
    db = next(app.dependency_overrides[get_db]())
    soon = db.query(Event).filter_by(slug="soon").one()
    assert soon.ticket_clicks == 3
    assert db.query(Event).filter_by(slug="later").one().ticket_clicks == 0


def test_ticket_click_leaves_updated_at_alone(client):
    from app.db.session import get_db
    from app.main import app
    from app.models import Event
    db = next(app.dependency_overrides[get_db]())
    before = db.query(Event).filter_by(slug="soon").one().updated_at
    client.post("/api/events/soon/click")
    db.expire_all()
    assert db.query(Event).filter_by(slug="soon").one().updated_at == before


def test_ticket_click_404_for_draft_and_unknown(client):
    assert client.post("/api/events/hidden/click").status_code == 404
    assert client.post("/api/events/nope/click").status_code == 404


def test_ticket_click_is_rate_limited(client):
    codes = [client.post("/api/events/soon/click").status_code for _ in range(31)]
    assert codes[:30] == [204] * 30 and codes[30] == 429


def test_detail_and_404_for_draft(client):
    assert client.get("/api/events/soon").status_code == 200
    assert client.get("/api/events/hidden").status_code == 404
    assert client.get("/api/events/nope").status_code == 404


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}
