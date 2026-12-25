from app.core import ratelimit
from app.services import mail
from tests.test_admin import client, login  # noqa: F401  (fixture reuse)

FORM = {"name": "Asha Rao", "email": "asha@example.com", "phone": "+91 90000 00000", "category": "VIP table",
        "message": "Table for six"}


def test_admin_routes_require_login(client):
    assert client.get("/api/admin/contact/messages").status_code == 401
    assert client.put("/api/admin/contact/categories", json={"categories": ["A"]}).status_code == 401


def test_submit_saves_and_emails(client, monkeypatch):
    sent = []
    monkeypatch.setattr(mail, "send_contact_email", lambda **kw: sent.append(kw) or True)
    login(client)
    client.put("/api/admin/contact/categories", json={"categories": [" VIP  table ", "VIP table", ""]})
    assert client.get("/api/contact/categories").json() == {"categories": ["VIP table"]}
    assert client.post("/api/contact", json=FORM).status_code == 201
    assert sent[0]["email"] == "asha@example.com" and sent[0]["message"] == "Table for six"
    saved = client.get("/api/admin/contact/messages").json()
    assert saved[0]["name"] == "Asha Rao" and saved[0]["emailed"] is True
    assert client.delete(f"/api/admin/contact/messages/{saved[0]['id']}").status_code == 204


def test_message_is_kept_when_email_fails(client, monkeypatch):
    monkeypatch.setattr(mail, "send_contact_email", lambda **kw: False)
    login(client)
    assert client.post("/api/contact", json={**FORM, "category": "General enquiry"}).status_code == 201
    saved = client.get("/api/admin/contact/messages").json()
    assert saved[0]["emailed"] is False and saved[0]["category"] == "General enquiry"


def test_bad_input_bots_and_flooding(client, monkeypatch):
    monkeypatch.setattr(mail, "send_contact_email", lambda **kw: True)
    login(client)
    client.put("/api/admin/contact/categories", json={"categories": ["VIP table"]})
    for bad in ({"email": "nope"}, {"phone": "abc"}, {"name": " "}, {"category": "Other"}, {"message": "x" * 1001}):
        assert client.post("/api/contact", json={**FORM, **bad}).status_code == 422
    ratelimit.contact_limiter.reset()
    assert client.post("/api/contact", json={**FORM, "website": "x"}).status_code == 201
    assert client.get("/api/admin/contact/messages").json() == []
    for _ in range(4):
        assert client.post("/api/contact", json=FORM).status_code == 201
    assert client.post("/api/contact", json=FORM).status_code == 429
