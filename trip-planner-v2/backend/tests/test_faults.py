"""故障注入测试：网络边界替身。"""

from types import SimpleNamespace

import httpx
import pytest

from app.errors import AmapError, LlmError
from app.services.amap import AmapService
from app.services.llm import LlmService
from app.services.weather import WeatherResult
from tests.factories import attraction, hotel, restaurant_list, trip_request


class TimeoutClient:
    def __init__(self, *args, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def get(self, *args, **kwargs):
        raise httpx.ReadTimeout("timed out")


class ErrorResponse:
    status_code = 200
    headers = {"content-type": "application/json"}

    def raise_for_status(self):
        return None

    def json(self):
        return {"status": "0", "info": "CUQPS_HAS_EXCEEDED_THE_LIMIT"}


class RateLimitClient:
    def __init__(self, *args, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def get(self, *args, **kwargs):
        return ErrorResponse()


async def test_amap_timeout(monkeypatch):
    import app.services.amap as amap_module

    monkeypatch.setattr(amap_module.httpx, "AsyncClient", TimeoutClient)

    with pytest.raises(AmapError) as error:
        await AmapService("key").search_attractions("上海")

    assert "高德请求失败" in str(error.value)


async def test_amap_rate_limit(monkeypatch):
    import app.services.amap as amap_module

    monkeypatch.setattr(amap_module.httpx, "AsyncClient", RateLimitClient)

    with pytest.raises(AmapError) as error:
        await AmapService("key").search_attractions("上海")

    assert "CUQPS_HAS_EXCEEDED_THE_LIMIT" in str(error.value)


class FakeCompletions:
    async def create(self, **kwargs):
        return SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content="这不是 JSON"),
                )
            ]
        )


class FakeLlmClient:
    def __init__(self):
        self.chat = SimpleNamespace(completions=FakeCompletions())


async def test_llm_invalid_json(monkeypatch):
    service = LlmService("model", "key", "url", 10)
    monkeypatch.setattr(service, "_get_client", lambda: FakeLlmClient())

    with pytest.raises(LlmError):
        await service.plan_trip(
            trip_request(days=1),
            [attraction()],
            [hotel()],
            restaurant_list(),
            WeatherResult(),
        )
