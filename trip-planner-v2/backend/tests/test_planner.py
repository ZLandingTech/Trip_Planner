"""规划编排与 LLM 结果校验测试。"""

import pytest

from app.errors import AmapError, LlmError
from app.jobs.store import JobStore
from app.models.schemas import LlmAttractionChoice, LlmDay, LlmPlan
from app.services.llm import LlmService, _extract_json
from app.services.planner import retry_job, run_job
from app.services.weather import WeatherResult
from tests.factories import (
    attraction,
    hotel,
    llm_hotel,
    llm_meals,
    restaurant_list,
    trip_request,
    trip_plan,
    weather,
)


class FakeAmap:
    def __init__(
        self,
        candidates=None,
        hotels=None,
        restaurants=None,
        error: Exception | None = None,
    ):
        self.candidates = [attraction()] if candidates is None else candidates
        self.hotels = [hotel()] if hotels is None else hotels
        self.restaurants = restaurant_list() if restaurants is None else restaurants
        self.error = error

    async def search_attractions(self, city: str):
        if self.error:
            raise self.error
        return self.candidates

    async def search_hotels(self, city: str):
        if self.error:
            raise self.error
        return self.hotels

    async def search_restaurants(self, city: str):
        if self.error:
            raise self.error
        return self.restaurants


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

    async def plan_trip(self, request, candidates, hotels, restaurants, weather_result):
        if self.error:
            raise self.error
        return self.plan


def llm_day(day_index: int, poi_id: str, transport: int = 20) -> LlmDay:
    return LlmDay(
        day_index=day_index,
        description=f"第 {day_index + 1} 天行程",
        transportation="公共交通",
        attractions=[LlmAttractionChoice(poi_id=poi_id)],
        meals=llm_meals(),
        transport=transport,
    )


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
    assert len(updated.hotel_candidates) == 1
    assert len(updated.restaurant_candidates) == 3
    assert len(updated.weather_info) == 1


async def test_run_job_logs_stages(caplog):
    caplog.set_level("INFO")
    store = JobStore()
    job = await store.create("user-1", trip_request())

    await run_job(
        job.id,
        store,
        FakeAmap(),
        FakeWeather(WeatherResult(items=[weather()])),
        FakeLlm(),
    )

    records = [record for record in caplog.records if getattr(record, "job_id", None) == job.id]
    stages = {getattr(record, "stage", None) for record in records}
    assert "search_attractions" in stages
    assert "search_hotels" in stages
    assert "search_restaurants" in stages
    assert "weather" in stages
    assert "planning" in stages
    assert "job" in stages
    assert all(isinstance(getattr(record, "duration_ms", None), int) for record in records)


async def test_run_job_logs_failure_code(caplog):
    caplog.set_level("INFO")
    store = JobStore()
    job = await store.create("user-1", trip_request())

    await run_job(
        job.id,
        store,
        FakeAmap(error=AmapError("高德失败")),
        FakeWeather(),
        FakeLlm(),
    )

    failures = [
        record
        for record in caplog.records
        if getattr(record, "job_id", None) == job.id
        and getattr(record, "status", None) == "failed"
    ]
    assert any(getattr(record, "error_code", None) == "SEARCH_FAILED" for record in failures)
    assert any(getattr(record, "error_message", None) == "高德失败" for record in failures)
    assert any(getattr(record, "stage", None) == "job" for record in failures)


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


@pytest.mark.parametrize(
    "fake_amap",
    [
        FakeAmap(candidates=[]),
        FakeAmap(hotels=[]),
        FakeAmap(restaurants=[]),
    ],
)
async def test_run_job_requires_all_candidate_types(fake_amap):
    store = JobStore()
    job = await store.create("user-1", trip_request())

    await run_job(job.id, store, fake_amap, FakeWeather(), FakeLlm())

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
    assert len(updated.hotel_candidates) == 1
    assert len(updated.restaurant_candidates) == 3
    assert len(updated.weather_info) == 1


async def test_retry_job_success():
    store = JobStore()
    job = await store.create("user-1", trip_request())
    await store.update(
        job.id,
        status="failed",
        candidates=[attraction()],
        hotel_candidates=[hotel()],
        restaurant_candidates=restaurant_list(),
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
    raw = LlmPlan(days=[llm_day(0, "missing")])
    with pytest.raises(LlmError):
        service._build_plan(
            trip_request(days=1),
            [attraction()],
            [hotel()],
            restaurant_list(),
            raw,
            WeatherResult(),
        )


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
                meals=llm_meals(),
                transport=20,
            )
        ],
        overall_suggestions="",
    )
    weather_result = WeatherResult(items=[weather()], note="部分日期超出高德预报范围，请随时关注天气")

    plan = service._build_plan(
        request,
        [attraction()],
        [hotel()],
        restaurant_list(),
        raw,
        weather_result,
    )

    assert plan.start_date == "2026-12-01"
    assert plan.end_date == "2026-12-01"
    assert plan.days == 1
    assert plan.nights == 0
    assert plan.hotel is None
    assert plan.day_plans[0].description == "中轴线一日"
    assert plan.day_plans[0].transportation == "公共交通"
    assert plan.day_plans[0].attractions[0].category == "历史文化"
    assert plan.day_plans[0].attractions[0].rating == 4.8
    assert plan.day_plans[0].meals[0].name == "早餐铺"
    assert plan.day_plans[0].meals[0].address == "北京市东城区"
    assert plan.day_plans[0].meals[0].description == "本地小吃"
    assert plan.weather_info[0].date == "2026-12-01"
    assert "请随时关注天气" in plan.overall_suggestions
    assert plan.total_budget.tickets == 60
    assert plan.total_budget.meals == 150
    assert plan.total_budget.transport == 20
    assert plan.total_budget.hotels == 0
    assert plan.total_budget.total == 230


def test_build_plan_selects_hotel_and_allocates_nightly_budget():
    service = LlmService("model", "key", "url", 10)
    request = trip_request(days=2)
    raw = LlmPlan(
        days=[
            llm_day(0, "p1", transport=20),
            llm_day(1, "p2", transport=10),
        ],
        hotel=llm_hotel(),
        overall_suggestions="",
    )
    candidates = [
        attraction("p1"),
        attraction("p2", name="天坛公园", lng=116.41, lat=39.88),
    ]

    plan = service._build_plan(
        request,
        candidates,
        [hotel()],
        restaurant_list(),
        raw,
        WeatherResult(),
    )

    assert plan.hotel is not None
    assert plan.hotel.name == "北京饭店"
    assert plan.hotel.estimated_cost == 200
    assert plan.hotel.price_range == "300-500"
    assert plan.hotel.hotel_type == "舒适型酒店"
    assert plan.hotel.distance.startswith("距故宫博物院约")
    assert plan.day_plans[0].budget.hotels == 200
    assert plan.day_plans[1].budget.hotels == 0
    assert plan.total_budget.tickets == 120
    assert plan.total_budget.meals == 300
    assert plan.total_budget.transport == 30
    assert plan.total_budget.hotels == 200
    assert plan.total_budget.total == 650


def test_build_plan_requires_hotel_when_overnight():
    service = LlmService("model", "key", "url", 10)
    raw = LlmPlan(
        days=[
            llm_day(0, "p1"),
            llm_day(1, "p2"),
        ],
        hotel=None,
    )

    with pytest.raises(LlmError):
        service._build_plan(
            trip_request(days=2),
            [attraction("p1"), attraction("p2")],
            [hotel()],
            restaurant_list(),
            raw,
            WeatherResult(),
        )


def test_build_plan_rejects_unknown_hotel():
    service = LlmService("model", "key", "url", 10)
    raw = LlmPlan(
        days=[
            llm_day(0, "p1"),
            llm_day(1, "p2"),
        ],
        hotel=llm_hotel("missing"),
    )

    with pytest.raises(LlmError):
        service._build_plan(
            trip_request(days=2),
            [attraction("p1"), attraction("p2")],
            [hotel()],
            restaurant_list(),
            raw,
            WeatherResult(),
        )


def test_build_plan_rejects_unknown_restaurant():
    service = LlmService("model", "key", "url", 10)
    bad_meals = llm_meals()
    bad_meals[0].restaurant_poi_id = "missing"
    raw = LlmPlan(
        days=[
            LlmDay(
                day_index=0,
                description="一天",
                transportation="公共交通",
                attractions=[LlmAttractionChoice(poi_id="p1")],
                meals=bad_meals,
            )
        ]
    )

    with pytest.raises(LlmError):
        service._build_plan(
            trip_request(days=1),
            [attraction()],
            [hotel()],
            restaurant_list(),
            raw,
            WeatherResult(),
        )
