"""规划编排与 LLM 结果校验测试。"""

import pytest

from app.errors import AmapError, LlmError
from app.jobs.store import JobStore
from app.models.schemas import LlmAttractionChoice, LlmDay, LlmPlan
from app.services.llm import LlmService, _extract_json
from app.services.planner import retry_job, run_job
from app.services.weather import WeatherResult
from tests.factories import attraction, meals, trip_request, trip_plan, weather


class FakeAmap:
    def __init__(self, candidates=None, error: Exception | None = None):
        self.candidates = candidates or [attraction()]
        self.error = error

    async def search_attractions(self, city: str):
        if self.error:
            raise self.error
        return self.candidates


class FakeWeather:
    def __init__(self, result: WeatherResult | None = None, error: Exception | None = None):
        self.result = result or WeatherResult()
        self.error = error

    async def fetch(self, city, start_date, end_date):
        if self.error:
            raise self.error
        return self.result


class FakeLlm:
    def __init__(self, plan=None, error: Exception | None = None):
        self.plan = plan or trip_plan()
        self.error = error

    async def plan_trip(self, request, candidates, weather_result):
        if self.error:
            raise self.error
        return self.plan


async def test_run_job_success():
    store = JobStore()
    job = await store.create("user-1", trip_request())
    weather_result = WeatherResult(items=[weather()])

    await run_job(job.id, store, FakeAmap(), FakeWeather(weather_result), FakeLlm())

    updated = await store.get(job.id)
    assert updated is not None
    assert updated.status == "done"
    assert updated.progress == 100
    assert updated.plan is not None
    assert updated.error is None
    assert len(updated.candidates) == 1
    assert len(updated.weather_info) == 1


async def test_run_job_search_failure():
    store = JobStore()
    job = await store.create("user-1", trip_request())

    await run_job(
        job.id,
        store,
        FakeAmap(error=AmapError("高德失败")),
        FakeWeather(),
        FakeLlm(),
    )

    updated = await store.get(job.id)
    assert updated is not None
    assert updated.status == "failed"
    assert updated.error is not None
    assert updated.error.code == "SEARCH_FAILED"


async def test_run_job_plan_failure_keeps_candidates_and_weather():
    store = JobStore()
    job = await store.create("user-1", trip_request())
    weather_result = WeatherResult(items=[weather()])

    await run_job(
        job.id,
        store,
        FakeAmap(),
        FakeWeather(weather_result),
        FakeLlm(error=LlmError("模型失败")),
    )

    updated = await store.get(job.id)
    assert updated is not None
    assert updated.status == "failed"
    assert updated.error is not None
    assert updated.error.code == "PLAN_FAILED"
    assert len(updated.candidates) == 1
    assert len(updated.weather_info) == 1


async def test_retry_job_success():
    store = JobStore()
    job = await store.create("user-1", trip_request())
    await store.update(
        job.id,
        status="failed",
        candidates=[attraction()],
        weather_info=[weather()],
        weather_note="",
        plan=None,
    )

    await retry_job(job.id, store, FakeLlm())

    updated = await store.get(job.id)
    assert updated is not None
    assert updated.status == "done"
    assert updated.plan is not None


def test_extract_json_handles_code_fence():
    assert _extract_json('```json\n{"days": []}\n```') == {"days": []}


def test_extract_json_rejects_non_json():
    with pytest.raises(LlmError):
        _extract_json("这里没有 JSON")


def test_build_plan_rejects_unknown_poi():
    service = LlmService("model", "key", "url", 10)
    raw = LlmPlan(
        days=[
            LlmDay(
                day_index=0,
                description="一天",
                transportation="公共交通",
                attractions=[LlmAttractionChoice(poi_id="missing")],
                meals=meals(),
            )
        ]
    )
    with pytest.raises(LlmError):
        service._build_plan(trip_request(days=1), [attraction()], raw, WeatherResult())


def test_build_plan_merges_candidate_and_weather_note():
    service = LlmService("model", "key", "url", 10)
    request = trip_request(days=1)
    raw = LlmPlan(
        days=[
            LlmDay(
                day_index=0,
                description="中轴线一日",
                transportation="公共交通",
                attractions=[
                    LlmAttractionChoice(
                        poi_id="p1",
                        duration_minutes=120,
                        reservation="recommended",
                        highlight="中轴线",
                        ticket_price=60,
                        description="明清皇家宫殿",
                        category="历史文化",
                        rating=4.8,
                    )
                ],
                meals=meals(),
                transport=20,
            )
        ],
        overall_suggestions="",
    )
    weather_result = WeatherResult(items=[weather()], note="部分日期超出高德预报范围，请随时关注天气")

    plan = service._build_plan(request, [attraction()], raw, weather_result)

    assert plan.start_date == "2026-12-01"
    assert plan.end_date == "2026-12-01"
    assert plan.days == 1
    assert plan.nights == 0
    assert plan.day_plans[0].description == "中轴线一日"
    assert plan.day_plans[0].transportation == "公共交通"
    assert plan.day_plans[0].attractions[0].category == "历史文化"
    assert plan.day_plans[0].attractions[0].rating == 4.8
    assert plan.weather_info[0].date == "2026-12-01"
    assert "请随时关注天气" in plan.overall_suggestions
    assert plan.total_budget.tickets == 60
    assert plan.total_budget.meals == 150
    assert plan.total_budget.transport == 20
    assert plan.total_budget.total == 230
