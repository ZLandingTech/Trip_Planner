"""高德 Web 服务 POI 搜索。"""

from typing import Any

import httpx

from app.errors import AmapError
from app.models.schemas import (
    Attraction,
    Hotel,
    MapMarker,
    MapPath,
    MapSnapshotRequest,
    Restaurant,
)

AMAP_SEARCH_URL = "https://restapi.amap.com/v3/place/text"
AMAP_STATIC_MAP_URL = "https://restapi.amap.com/v3/staticmap"


def _text(value: Any) -> str:
    """高德有时返回字符串，有时返回空列表。"""
    return value if isinstance(value, str) else ""


def _parse_float(value: Any) -> float | None:
    if value is None or value == "" or value == []:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _parse_int(value: Any) -> int | None:
    if value is None or value == "" or value == []:
        return None
    try:
        return int(round(float(value)))
    except (TypeError, ValueError):
        return None


def _parse_location(poi: dict[str, Any]) -> tuple[float, float] | None:
    location = _text(poi.get("location"))
    if not location:
        return None
    try:
        lng_text, lat_text = location.split(",")
        return float(lng_text), float(lat_text)
    except (ValueError, AttributeError):
        return None


def _parse_biz_ext(poi: dict[str, Any]) -> dict[str, Any]:
    biz_ext = poi.get("biz_ext")
    return biz_ext if isinstance(biz_ext, dict) else {}


def _parse_attraction(poi: dict[str, Any]) -> Attraction | None:
    poi_id = _text(poi.get("id"))
    name = _text(poi.get("name"))
    coords = _parse_location(poi)
    if not poi_id or not name or coords is None:
        return None

    lng, lat = coords
    ticket_price = _parse_int(_parse_biz_ext(poi).get("cost"))
    tag = _text(poi.get("tag"))
    highlight = tag.split(";")[0].strip() if tag else None
    poi_type = _text(poi.get("type"))

    return Attraction(
        poi_id=poi_id,
        name=name,
        address=_text(poi.get("address")) or _text(poi.get("adname")),
        lng=lng,
        lat=lat,
        ticket_price=ticket_price,
        reservation="unknown",
        duration_minutes=120,
        highlight=highlight,
        category=poi_type.split(";")[0] if poi_type else None,
    )


def _parse_hotel(poi: dict[str, Any]) -> Hotel | None:
    poi_id = _text(poi.get("id"))
    name = _text(poi.get("name"))
    coords = _parse_location(poi)
    if not poi_id or not name or coords is None:
        return None

    lng, lat = coords
    poi_type = _text(poi.get("type"))
    type_parts = poi_type.split(";")

    return Hotel(
        poi_id=poi_id,
        name=name,
        address=_text(poi.get("address")) or _text(poi.get("adname")),
        lng=lng,
        lat=lat,
        rating=_parse_float(_parse_biz_ext(poi).get("rating")),
        hotel_type=type_parts[1] if len(type_parts) > 1 else poi_type,
    )


def _parse_restaurant(poi: dict[str, Any]) -> Restaurant | None:
    poi_id = _text(poi.get("id"))
    name = _text(poi.get("name"))
    coords = _parse_location(poi)
    if not poi_id or not name or coords is None:
        return None

    lng, lat = coords
    biz_ext = _parse_biz_ext(poi)
    poi_type = _text(poi.get("type"))
    type_parts = poi_type.split(";")
    tag = _text(poi.get("tag"))

    return Restaurant(
        poi_id=poi_id,
        name=name,
        address=_text(poi.get("address")) or _text(poi.get("adname")),
        lng=lng,
        lat=lat,
        category=(type_parts[1] if len(type_parts) > 1 else poi_type) or None,
        cost=_parse_int(biz_ext.get("cost")),
        rating=_parse_float(biz_ext.get("rating")),
        tag=tag or None,
    )


def _format_static_marker(marker: MapMarker) -> str:
    return f"mid,{marker.color},{marker.label}:{marker.lng},{marker.lat}"


def _format_static_path(path: MapPath) -> str:
    points = ";".join(f"{point.lng},{point.lat}" for point in path.points)
    return f"{path.weight},{path.color},0.85,,:{points}"


def build_static_map_params(
    request: MapSnapshotRequest,
    api_key: str,
) -> dict[str, str]:
    """把快照请求转成高德静态地图参数，便于单测。"""
    params = {
        "key": api_key,
        "location": f"{request.center.lng},{request.center.lat}",
        "zoom": str(request.zoom),
        "size": f"{request.width}*{request.height}",
        "scale": str(request.scale),
    }
    if request.markers:
        params["markers"] = "|".join(_format_static_marker(item) for item in request.markers)
    if request.paths:
        params["paths"] = "|".join(_format_static_path(item) for item in request.paths)
    return params


class AmapService:
    """高德 POI 搜索：景点、酒店、餐厅。"""

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    async def _search(self, city: str, keywords: str, limit: int) -> list[dict[str, Any]]:
        if not self.api_key:
            raise AmapError("AMAP_API_KEY 未配置")

        params = {
            "key": self.api_key,
            "keywords": keywords,
            "city": city,
            "citylimit": "true",
            "offset": str(limit),
            "page": "1",
            "extensions": "all",
        }

        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.get(AMAP_SEARCH_URL, params=params)
                response.raise_for_status()
                data = response.json()
        except httpx.HTTPError as exc:
            reason = str(exc) or exc.__class__.__name__
            raise AmapError(f"高德请求失败: {reason}") from exc
        except ValueError as exc:
            raise AmapError("高德返回了无效 JSON") from exc

        if data.get("status") != "1":
            info = data.get("info") or data.get("infocode") or "未知错误"
            raise AmapError(f"高德搜索失败: {info}")

        return data.get("pois", [])[:limit]

    async def search_attractions(self, city: str, limit: int = 15) -> list[Attraction]:
        pois = await self._search(city, "景点", limit)
        attractions: list[Attraction] = []
        seen: set[str] = set()

        for poi in pois:
            item = _parse_attraction(poi)
            if item is None or item.poi_id in seen:
                continue
            attractions.append(item)
            seen.add(item.poi_id)

        return attractions

    async def search_hotels(self, city: str, limit: int = 10) -> list[Hotel]:
        pois = await self._search(city, "酒店", limit)
        hotels: list[Hotel] = []

        for poi in pois:
            item = _parse_hotel(poi)
            if item is not None:
                hotels.append(item)

        return hotels

    async def search_restaurants(self, city: str, limit: int = 15) -> list[Restaurant]:
        pois = await self._search(city, "餐厅", limit)
        restaurants: list[Restaurant] = []

        for poi in pois:
            item = _parse_restaurant(poi)
            if item is not None:
                restaurants.append(item)

        return restaurants

    async def get_static_map(self, request: MapSnapshotRequest) -> bytes:
        if not self.api_key:
            raise AmapError("AMAP_API_KEY 未配置")

        params = build_static_map_params(request, self.api_key)
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                response = await client.get(AMAP_STATIC_MAP_URL, params=params)
        except httpx.HTTPError as exc:
            reason = str(exc) or exc.__class__.__name__
            raise AmapError(f"高德静态地图请求失败: {reason}") from exc

        content_type = response.headers.get("content-type", "")
        if response.status_code != 200:
            raise AmapError(f"高德静态地图请求失败: HTTP {response.status_code}")
        if not content_type.startswith("image/"):
            try:
                data = response.json()
            except ValueError:
                data = {}
            info = data.get("info") or data.get("infocode") or "返回内容不是图片"
            raise AmapError(f"高德静态地图失败: {info}")
        if not response.content:
            raise AmapError("高德静态地图返回了空图片")

        return response.content
