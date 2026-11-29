"""高德天气查询。"""

from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any

import httpx

from app.models.schemas import WeatherInfo

AMAP_WEATHER_URL = "https://restapi.amap.com/v3/weather/weatherInfo"


@dataclass
class WeatherResult:
    items: list[WeatherInfo] = field(default_factory=list)
    note: str = ""


def _parse_temp(value: Any) -> int | None:
    if value is None or value == "":
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _text(value: Any) -> str:
    return value if isinstance(value, str) else ""


def _map_casts(casts: list[dict[str, Any]], requested: list[date]) -> list[WeatherInfo]:
    by_date = {_text(cast.get("date")): cast for cast in casts if _text(cast.get("date"))}
    items: list[WeatherInfo] = []
    for day in requested:
        cast = by_date.get(day.isoformat())
        if not cast:
            continue
        items.append(
            WeatherInfo(
                date=day.isoformat(),
                day_weather=_text(cast.get("dayweather")),
                night_weather=_text(cast.get("nightweather")),
                day_temp=_parse_temp(cast.get("daytemp")),
                night_temp=_parse_temp(cast.get("nighttemp")),
                wind_direction=_text(cast.get("daywind")),
                wind_power=_text(cast.get("daypower")),
            )
        )
    return items


class AmapWeatherService:
    """把高德天气预报转成按日期匹配的 WeatherInfo。"""

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    async def fetch(self, city: str, start_date: date, end_date: date) -> WeatherResult:
        requested = [start_date + timedelta(days=offset) for offset in range((end_date - start_date).days + 1)]

        if not self.api_key:
            return WeatherResult(note="天气服务未配置，请随时关注天气")

        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.get(
                    AMAP_WEATHER_URL,
                    params={"key": self.api_key, "city": city, "extensions": "all"},
                )
                response.raise_for_status()
                data = response.json()
        except (httpx.HTTPError, ValueError):
            return WeatherResult(note="天气暂不可用，请随时关注天气")

        if data.get("status") != "1":
            return WeatherResult(note="天气暂不可用，请随时关注天气")

        forecasts = data.get("forecasts") or []
        if not forecasts:
            return WeatherResult(note="暂无可用的天气预报，请随时关注天气")

        casts = forecasts[0].get("casts") or []
        items = _map_casts(casts, requested)

        if not items:
            note = "暂无可用的天气预报，请随时关注天气"
        elif len(items) < len(requested):
            note = "部分日期超出高德预报范围，请随时关注天气"
        else:
            note = ""

        return WeatherResult(items=items, note=note)
