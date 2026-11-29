"""高德 Web 服务 POI 搜索。"""

from typing import Any

import httpx

from app.errors import AmapError
from app.models.schemas import Attraction

AMAP_SEARCH_URL = "https://restapi.amap.com/v3/place/text"


def _text(value: Any) -> str:
    """高德有时返回字符串，有时返回空列表。"""
    return value if isinstance(value, str) else ""


class AmapService:
    """把高德 POI 搜索结果转成候选景点。"""

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    async def search_attractions(self, city: str, limit: int = 15) -> list[Attraction]:
        if not self.api_key:
            raise AmapError("AMAP_API_KEY 未配置")

        params = {
            "key": self.api_key,
            "keywords": "景点",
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
            raise AmapError(f"高德请求失败: {exc}") from exc
        except ValueError as exc:
            raise AmapError("高德返回了无效 JSON") from exc

        if data.get("status") != "1":
            info = data.get("info") or data.get("infocode") or "未知错误"
            raise AmapError(f"高德搜索失败: {info}")

        attractions: list[Attraction] = []
        seen: set[str] = set()

        for poi in data.get("pois", []):
            poi_id = _text(poi.get("id"))
            name = _text(poi.get("name"))
            location = _text(poi.get("location"))
            if not poi_id or not name or not location or poi_id in seen:
                continue

            try:
                lng_text, lat_text = location.split(",")
                lng = float(lng_text)
                lat = float(lat_text)
            except (ValueError, AttributeError):
                continue

            biz_ext = poi.get("biz_ext")
            ticket_price: int | None = None
            if isinstance(biz_ext, dict):
                cost = biz_ext.get("cost")
                if isinstance(cost, str) and cost.strip():
                    try:
                        ticket_price = int(round(float(cost)))
                    except ValueError:
                        ticket_price = None

            tag = _text(poi.get("tag"))
            highlight = tag.split(";")[0].strip() if tag else None
            poi_type = _text(poi.get("type"))
            category = poi_type.split(";")[0] if poi_type else None

            attractions.append(
                Attraction(
                    poi_id=poi_id,
                    name=name,
                    address=_text(poi.get("address")) or _text(poi.get("adname")),
                    lng=lng,
                    lat=lat,
                    ticket_price=ticket_price,
                    reservation="unknown",
                    duration_minutes=120,
                    highlight=highlight,
                    category=category,
                )
            )
            seen.add(poi_id)

            if len(attractions) >= limit:
                break

        return attractions
