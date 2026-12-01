"""静态地图快照接口测试。"""

from app.errors import AmapError
from app.models.schemas import MapMarker, MapPath, MapPoint, MapSnapshotRequest
from app.services.amap import build_static_map_params


def snapshot_body(**overrides):
    body = {
        "width": 528,
        "height": 280,
        "scale": 2,
        "center": {"lng": 121.4737, "lat": 31.2304},
        "zoom": 12,
        "markers": [
            {"lng": 121.475, "lat": 31.229, "color": "0x2E5E8C", "label": "1"},
            {"lng": 121.49, "lat": 31.24, "color": "0x1B2421", "label": "H"},
        ],
        "paths": [
            {
                "color": "0x2E5E8C",
                "weight": 5,
                "points": [
                    {"lng": 121.475, "lat": 31.229},
                    {"lng": 121.49, "lat": 31.24},
                ],
            }
        ],
    }
    body.update(overrides)
    return body


def test_build_static_map_params():
    request = MapSnapshotRequest(
        **snapshot_body(
            markers=[MapMarker(lng=121.475, lat=31.229, color="0x2E5E8C", label="1")],
            paths=[
                MapPath(
                    color="0x2E5E8C",
                    weight=5,
                    points=[MapPoint(lng=121.475, lat=31.229), MapPoint(lng=121.49, lat=31.24)],
                )
            ],
        )
    )

    params = build_static_map_params(request, "test-key")

    assert params["location"] == "121.4737,31.2304"
    assert params["zoom"] == "12"
    assert params["size"] == "528*280"
    assert params["scale"] == "2"
    assert params["markers"] == "mid,0x2E5E8C,1:121.475,31.229"
    assert params["paths"] == "5,0x2E5E8C,0.85,,:121.475,31.229;121.49,31.24"


def test_map_snapshot_success(client, monkeypatch):
    from app.api import map_snapshot

    async def fake_snapshot(_request):
        return b"\x89PNG\r\n\x1a\nfake-image"

    monkeypatch.setattr(map_snapshot.amap, "get_static_map", fake_snapshot)

    response = client.post("/api/map-snapshot", json=snapshot_body())

    assert response.status_code == 200
    assert response.headers["content-type"] == "image/png"
    assert response.content.startswith(b"\x89PNG")


def test_map_snapshot_amap_failure(client, monkeypatch):
    from app.api import map_snapshot

    async def failed_snapshot(_request):
        raise AmapError("高德失败")

    monkeypatch.setattr(map_snapshot.amap, "get_static_map", failed_snapshot)

    response = client.post("/api/map-snapshot", json=snapshot_body())

    assert response.status_code == 502
    assert response.json() == {"code": "MAP_SNAPSHOT_FAILED", "message": "高德失败"}


def test_map_snapshot_rejects_oversized_markers(client):
    body = snapshot_body(
        markers=[
            {"lng": 121.475, "lat": 31.229, "color": "0x2E5E8C", "label": "1"}
            for _ in range(131)
        ]
    )

    response = client.post("/api/map-snapshot", json=body)

    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"
