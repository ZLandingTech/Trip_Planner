"""API 契约测试。"""


def trip_body(**overrides):
    body = {
        "city": "北京",
        "start_date": "2026-12-01",
        "end_date": "2026-12-02",
        "transportation": "公共交通",
        "preferences": ["历史文化"],
        "free_text_input": "",
    }
    body.update(overrides)
    return body


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_missing_user_id_returns_validation_error(client):
    response = client.post("/api/trips", json=trip_body())
    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"


def test_invalid_body_returns_validation_error(client):
    response = client.post(
        "/api/trips",
        headers={"X-User-Id": "user-1"},
        json=trip_body(city="   ", end_date="2026-11-01"),
    )
    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"


def test_create_trip_and_get_job(client, monkeypatch):
    from app.api import trips

    monkeypatch.setattr(trips, "start_job", lambda *args, **kwargs: None)

    response = client.post(
        "/api/trips",
        headers={"X-User-Id": "user-1"},
        json=trip_body(city=" 北京 "),
    )
    assert response.status_code == 202
    body = response.json()
    assert body["status"] == "queued"

    job = client.get(f"/api/trips/{body['job_id']}")
    assert job.status_code == 200
    data = job.json()
    assert data["status"] == "queued"
    assert data["progress"] == 0
    assert data["candidates"] == []
    assert data["plan"] is None


def test_unknown_job_returns_404(client):
    response = client.get("/api/trips/nope")
    assert response.status_code == 404
    assert response.json()["code"] == "JOB_NOT_FOUND"


def test_retry_not_allowed_for_queued_job(client, monkeypatch):
    from app.api import trips

    monkeypatch.setattr(trips, "start_job", lambda *args, **kwargs: None)

    created = client.post(
        "/api/trips",
        headers={"X-User-Id": "user-1"},
        json=trip_body(),
    ).json()

    response = client.post(f"/api/trips/{created['job_id']}/retry")
    assert response.status_code == 409
    assert response.json()["code"] == "RETRY_NOT_ALLOWED"


def test_rejects_second_active_job(client, monkeypatch):
    from app.api import trips

    monkeypatch.setattr(trips, "start_job", lambda *args, **kwargs: None)

    first = client.post(
        "/api/trips",
        headers={"X-User-Id": "user-1"},
        json=trip_body(),
    )
    assert first.status_code == 202

    second = client.post(
        "/api/trips",
        headers={"X-User-Id": "user-1"},
        json=trip_body(),
    )
    assert second.status_code == 409
    assert second.json()["code"] == "JOB_IN_PROGRESS"
