from tests.test_admin import client, login  # noqa: F401  (fixture reuse)

A = "https://res.cloudinary.com/x/a.jpg"
B = "https://res.cloudinary.com/x/b.jpg"


def test_hero_images_empty_by_default_and_public(client):
    r = client.get("/api/site/hero-images")
    assert r.status_code == 200
    assert r.json() == {"images": []}
    assert "max-age" in r.headers["cache-control"]


def test_hero_admin_routes_require_login(client):
    assert client.get("/api/admin/site/hero-images").status_code == 401
    assert client.put("/api/admin/site/hero-images", json={"images": [A]}).status_code == 401


def test_admin_sets_reorders_and_resets_hero_images(client):
    login(client)
    assert client.put("/api/admin/site/hero-images", json={"images": [A, B]}).json() == {"images": [A, B]}
    assert client.get("/api/site/hero-images").json() == {"images": [A, B]}
    client.put("/api/admin/site/hero-images", json={"images": [B, A]})
    assert client.get("/api/admin/site/hero-images").json() == {"images": [B, A]}
    client.put("/api/admin/site/hero-images", json={"images": []})
    assert client.get("/api/site/hero-images").json() == {"images": []}


def test_hero_images_are_cleaned_and_limited(client):
    login(client)
    r = client.put("/api/admin/site/hero-images", json={"images": [f" {A} ", A, "", B]})
    assert r.json() == {"images": [A, B]}
    too_many = [f"https://x/{i}.jpg" for i in range(13)]
    assert client.put("/api/admin/site/hero-images", json={"images": too_many}).status_code == 422
    assert client.put("/api/admin/site/hero-images", json={"images": ["javascript:alert(1)"]}).status_code == 422
    assert client.put("/api/admin/site/hero-images", json={"images": ["/etc/passwd"]}).status_code == 422
