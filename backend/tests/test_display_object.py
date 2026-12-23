import pytest
from tests.test_admin import client, login, payload


@pytest.mark.parametrize("kind", ["cd", "vinyl", "cassette", "ticket", "card"])
def test_object_roundtrip(client, kind):
    login(client)
    response = client.post("/api/admin/events", json=payload(display_object=kind))
    assert response.status_code == 201
    event = response.json()
    assert event["display_object"] == kind
    assert client.get(f"/api/events/{event['slug']}").json()["display_object"] == kind
    response = client.put(f"/api/admin/events/{event['id']}", json={"display_object": "ticket"})
    assert response.status_code == 200
    assert response.json()["display_object"] == "ticket"


def test_default_and_invalid_objects(client):
    login(client)
    event = client.post("/api/admin/events", json=payload()).json()
    assert event["display_object"] == "cd"
    assert client.post("/api/admin/events", json=payload(display_object="unknown")).status_code == 422
    assert client.put(f"/api/admin/events/{event['id']}", json={"display_object": None}).status_code == 422
    assert client.put(f"/api/admin/events/{event['id']}", json={"title": "Updated"}).json()["display_object"] == "cd"
