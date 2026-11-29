"""天气映射与失败路径测试。"""

from datetime import date

import httpx
import pytest

from app.services import weather as weather_module
from app.services.weather import AmapWeatherService, _map_casts


def cast(day: str, day_weather: str = "晴") -> dict:
    return {
        "date": day,
        "dayweather": day_weather,
        "nightweather": "多云",
        "daytemp": "12",
        "nighttemp": "3",
        "daywind": "北风",
        "daypower": "1-3级",
    }


def test_map_casts_matches_dates_and_parses_temps():
    items = _map_casts(
        [cast("2026-12-01"), cast("2026-12-02")],
        [date(2026, 12, 1), date(2026, 12, 2)],
    )

    assert len(items) == 2
    assert items[0].day_weather == "晴"
    assert items[0].day_temp == 12
    assert items[0].night_temp == 3
    assert items[0].wind_direction == "北风"


def test_map_casts_skips_missing_dates():
    items = _map_casts([cast("2026-12-01")], [date(2026, 12, 1), date(2026, 12, 3)])

    assert [item.date for item in items] == ["2026-12-01"]


async def test_fetch_returns_note_when_partially_covered(monkeypatch):
    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "status": "1",
                "forecasts": [{"casts": [cast("2026-12-01")]}],
            }

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def get(self, *args, **kwargs):
            return FakeResponse()

    monkeypatch.setattr(weather_module.httpx, "AsyncClient", lambda timeout: FakeClient())

    service = AmapWeatherService("key")
    result = await service.fetch("上海", date(2026, 12, 1), date(2026, 12, 3))

    assert len(result.items) == 1
    assert "部分日期超出" in result.note


async def test_fetch_returns_note_when_request_fails(monkeypatch):
    class FailingClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def get(self, *args, **kwargs):
            raise httpx.HTTPError("network")

    monkeypatch.setattr(weather_module.httpx, "AsyncClient", lambda timeout: FailingClient())

    service = AmapWeatherService("key")
    result = await service.fetch("上海", date(2026, 12, 1), date(2026, 12, 2))

    assert result.items == []
    assert "天气暂不可用" in result.note
