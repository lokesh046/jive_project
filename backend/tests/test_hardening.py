import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core import ratelimit
from app.core.config import Settings, settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.services import google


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
    monkeypatch.setattr(settings, "cors_origins", "http://localhost:5173")
    monkeypatch.setattr(google, "verify_google_token", lambda c: (_ for _ in ()).throw(ValueError("bad")))
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_login_is_rate_limited(client):
    codes = [client.post("/api/auth/google", json={"credential": "x"}).status_code for _ in range(12)]
    assert codes[:10] == [401] * 10
    assert codes[10:] == [429, 429]
    r = client.post("/api/auth/google", json={"credential": "x"})
    assert int(r.headers["Retry-After"]) >= 1


def test_public_api_is_rate_limited(client):
    codes = {client.get("/api/events").status_code for _ in range(121)}
    assert codes == {200, 429}


def test_foreign_origin_cannot_write(client):
    r = client.post("/api/auth/logout", headers={"Origin": "https://evil.example"})
    assert r.status_code == 403
    ok = client.post("/api/auth/logout", headers={"Origin": "http://localhost:5173"})
    assert ok.status_code == 204
    # no Origin header (curl, server-to-server) and safe methods are unaffected
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/events", headers={"Origin": "https://evil.example"}).status_code == 200


def test_security_headers(client):
    h = client.get("/api/events").headers
    assert h["x-content-type-options"] == "nosniff"
    assert h["x-frame-options"] == "DENY"
    assert h["referrer-policy"] == "no-referrer"
    assert "no-store" in client.get("/api/auth/me").headers["cache-control"]


def test_failed_login_is_logged(client, caplog):
    with caplog.at_level("WARNING", logger="app.auth"):
        client.post("/api/auth/google", json={"credential": "x"})
    assert "login rejected" in caplog.text


def test_forwarded_for_only_used_when_trusted(client, monkeypatch):
    hdr = {"X-Forwarded-For": "1.2.3.4, 9.9.9.9"}
    monkeypatch.setattr(settings, "trust_proxy", False)
    for _ in range(10):
        client.post("/api/auth/google", json={"credential": "x"}, headers=hdr)
    # spoofed header ignored: same real IP keeps hitting the same bucket
    assert client.post("/api/auth/google", json={"credential": "x"}, headers={"X-Forwarded-For": "5.5.5.5"}).status_code == 429
    for lim in ratelimit.ALL:
        lim.reset()
    monkeypatch.setattr(settings, "trust_proxy", True)
    for _ in range(10):
        client.post("/api/auth/google", json={"credential": "x"}, headers=hdr)
    # trusted proxy: bucket is the last (proxy-appended) hop, so a different last hop is a different client
    assert client.post("/api/auth/google", json={"credential": "x"}, headers={"X-Forwarded-For": "1.2.3.4, 8.8.8.8"}).status_code == 401
    assert client.post("/api/auth/google", json={"credential": "x"}, headers=hdr).status_code == 429


def _prod(**over):
    base = dict(environment="production", secret_key="k" * 40, google_client_id="id", admin_emails="a@b.com",
                cookie_secure=True, database_url="postgresql://u:p@h/db", cors_origins="https://app.example.com",
                public_site_url="https://app.example.com", frontend_index="/srv/jive/frontend/dist/index.html",
                _env_file=None)
    base.update(over)
    return Settings(**base)


def test_production_config_validation():
    assert _prod().production_problems() == []
    bad = _prod(secret_key="change-me", cookie_secure=False, admin_emails="", google_client_id="",
                database_url="sqlite:///x.db", cors_origins="*,http://localhost:5173")
    text = " | ".join(bad.production_problems())
    for needle in ("SECRET_KEY", "COOKIE_SECURE", "ADMIN_EMAILS", "GOOGLE_CLIENT_ID", "SQLite", "'*'", "localhost"):
        assert needle in text


def test_invalid_samesite_rejected():
    with pytest.raises(Exception):
        Settings(cookie_samesite="sometimes", _env_file=None)


def test_two_trusted_proxies_use_the_second_from_last_hop(monkeypatch):
    from starlette.requests import Request

    def req(xff):
        return Request({"type": "http", "headers": [(b"x-forwarded-for", xff.encode())], "client": ("10.0.0.1", 1)})

    monkeypatch.setattr(settings, "trust_proxy", True)
    monkeypatch.setattr(settings, "trust_proxy_hops", 2)
    # client, then the address the first proxy saw (Vercel), appended by the second proxy (Render)
    assert ratelimit.client_ip(req("203.0.113.7, 76.76.21.9")) == "203.0.113.7"
    # a client-forged first entry sits further left and is ignored
    assert ratelimit.client_ip(req("6.6.6.6, 203.0.113.7, 76.76.21.9")) == "203.0.113.7"
    # fewer entries than hops: fall back to the leftmost rather than failing
    assert ratelimit.client_ip(req("76.76.21.9")) == "76.76.21.9"
    monkeypatch.setattr(settings, "trust_proxy_hops", 1)
    assert ratelimit.client_ip(req("203.0.113.7, 76.76.21.9")) == "76.76.21.9"
