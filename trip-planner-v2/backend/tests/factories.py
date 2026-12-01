"""测试数据工厂。"""

from datetime import date, timedelta

from app.models.schemas import (
    Attraction,
    Budget,
    DayPlan,
    Hotel,
    LlmHotelChoice,
    LlmMealChoice,
    Meal,
    Restaurant,
    TripPlan,
    TripRequest,
    WeatherInfo,
)

HOTEL_NIGHTLY_COST = 200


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


def hotel(
    poi_id: str = "h1",
    name: str = "北京饭店",
    estimated_cost: int = HOTEL_NIGHTLY_COST,
) -> Hotel:
    return Hotel(
        poi_id=poi_id,
        name=name,
        address="北京市东城区",
        lng=116.407,
        lat=39.918,
        price_range="300-500",
        rating=4.6,
        hotel_type="舒适型酒店",
        estimated_cost=estimated_cost,
    )


def restaurant(
    poi_id: str = "r1",
    name: str = "早餐铺",
    cost: int = 20,
) -> Restaurant:
    return Restaurant(
        poi_id=poi_id,
        name=name,
        address="北京市东城区",
        lng=116.4,
        lat=39.91,
        category="中餐厅",
        cost=cost,
        rating=4.5,
        tag="本地小吃",
    )


def restaurant_list() -> list[Restaurant]:
    return [
        restaurant("r1", "早餐铺", 20),
        restaurant("r2", "午餐馆", 50),
        restaurant("r3", "晚餐楼", 80),
    ]


def meals() -> list[Meal]:
    return [
        Meal(type="breakfast", name="早餐铺", cost=20, address="北京市东城区", description="本地小吃", lng=116.4, lat=39.91),
        Meal(type="lunch", name="午餐馆", cost=50, address="北京市东城区", description="家常菜", lng=116.4, lat=39.91),
        Meal(type="dinner", name="晚餐楼", cost=80, address="北京市东城区", description="烤鸭", lng=116.4, lat=39.91),
    ]


def llm_meals() -> list[LlmMealChoice]:
    return [
        LlmMealChoice(type="breakfast", restaurant_poi_id="r1", cost=20, description="本地小吃"),
        LlmMealChoice(type="lunch", restaurant_poi_id="r2", cost=50, description="家常菜"),
        LlmMealChoice(type="dinner", restaurant_poi_id="r3", cost=80, description="烤鸭"),
    ]


def llm_hotel(poi_id: str = "h1", estimated_cost: int = HOTEL_NIGHTLY_COST) -> LlmHotelChoice:
    return LlmHotelChoice(poi_id=poi_id, price_range="300-500", estimated_cost=estimated_cost)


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
    hotel_cost: int = 0,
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
            hotels=hotel_cost,
            total=tickets + meal_cost + transport + hotel_cost,
        ),
    )


def trip_plan(days: int = 2) -> TripPlan:
    nightly = HOTEL_NIGHTLY_COST if days > 1 else 0
    day_plans = [
        day_plan(index, hotel_cost=nightly if index < days - 1 else 0)
        for index in range(days)
    ]
    total = sum(day.budget.total for day in day_plans)
    start = date(2026, 12, 1)
    return TripPlan(
        city="北京",
        start_date=start.isoformat(),
        end_date=(start + timedelta(days=days - 1)).isoformat(),
        days=days,
        nights=days - 1,
        day_plans=day_plans,
        total_budget=Budget(
            tickets=sum(day.budget.tickets for day in day_plans),
            meals=sum(day.budget.meals for day in day_plans),
            transport=sum(day.budget.transport for day in day_plans),
            hotels=sum(day.budget.hotels for day in day_plans),
            total=total,
        ),
        hotel=hotel() if days > 1 else None,
        weather_info=[],
        overall_suggestions="",
    )
