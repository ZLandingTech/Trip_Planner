"""测试数据工厂。"""

from datetime import date, timedelta

from app.models.schemas import (
    Attraction,
    Budget,
    DayPlan,
    Meal,
    TripPlan,
    TripRequest,
    WeatherInfo,
)


def attraction(
    poi_id: str = "p1",
    name: str = "故宫博物院",
    ticket: int = 60,
    lng: float = 116.397,
    lat: float = 39.918,
) -> Attraction:
    return Attraction(
        poi_id=poi_id,
        name=name,
        address="北京市",
        lng=lng,
        lat=lat,
        ticket_price=ticket,
        reservation="recommended",
        duration_minutes=180,
        highlight="中轴线",
        description="明清皇家宫殿",
        category="历史文化",
        rating=4.8,
    )


def meals() -> list[Meal]:
    return [
        Meal(type="breakfast", name="早餐", cost=20),
        Meal(type="lunch", name="午餐", cost=50),
        Meal(type="dinner", name="晚餐", cost=80),
    ]


def weather(date_str: str = "2026-12-01") -> WeatherInfo:
    return WeatherInfo(
        date=date_str,
        day_weather="晴",
        night_weather="多云",
        day_temp=12,
        night_temp=3,
        wind_direction="北风",
        wind_power="1-3级",
    )


def trip_request(
    city: str = "北京",
    start: date = date(2026, 12, 1),
    days: int = 2,
) -> TripRequest:
    return TripRequest(
        city=city,
        start_date=start,
        end_date=start + timedelta(days=days - 1),
        transportation="公共交通",
        preferences=["历史文化"],
        free_text_input="",
    )


def day_plan(
    day_index: int = 0,
    attractions: list[Attraction] | None = None,
    transport: int = 20,
) -> DayPlan:
    items = attractions or [attraction()]
    tickets = sum(item.ticket_price or 0 for item in items)
    meal_cost = 150
    return DayPlan(
        date=(date(2026, 12, 1) + timedelta(days=day_index)).isoformat(),
        day_index=day_index,
        description=f"第 {day_index + 1} 天行程",
        transportation="公共交通",
        attractions=items,
        meals=meals(),
        budget=Budget(
            tickets=tickets,
            meals=meal_cost,
            transport=transport,
            total=tickets + meal_cost + transport,
        ),
    )


def trip_plan(days: int = 2) -> TripPlan:
    day_plans = [day_plan(index) for index in range(days)]
    total = sum(day.budget.total for day in day_plans)
    return TripPlan(
        city="北京",
        start_date="2026-12-01",
        end_date="2026-12-02",
        days=days,
        nights=days - 1,
        day_plans=day_plans,
        total_budget=Budget(
            tickets=sum(day.budget.tickets for day in day_plans),
            meals=sum(day.budget.meals for day in day_plans),
            transport=sum(day.budget.transport for day in day_plans),
            total=total,
        ),
        weather_info=[],
        overall_suggestions="",
    )
