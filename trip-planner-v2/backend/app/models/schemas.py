"""接口与任务使用的 Pydantic 模型。"""

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

Reservation = Literal["recommended", "not_required", "unknown"]
JobStatus = Literal["queued", "searching", "planning", "done", "failed"]
MealType = Literal["breakfast", "lunch", "dinner"]
Transportation = Literal["公共交通", "自驾", "步行", "混合"]
HotelLevel = Literal["经济型", "舒适型", "豪华", "民宿"]
DiningLevel = Literal["经济", "舒适", "高档"]

ALLOWED_PREFERENCES = {"历史文化", "自然风光", "美食", "购物", "艺术", "休闲"}
MAX_TRIP_DAYS = 30


class TripRequest(BaseModel):
    """创建任务的请求。"""

    city: str = Field(min_length=1, max_length=30)
    start_date: date
    end_date: date
    transportation: Transportation = "公共交通"
    preferences: list[str] = Field(default_factory=list)
    free_text_input: str = Field(default="", max_length=500)
    hotel_level: HotelLevel = "经济型"
    dining_level: DiningLevel = "经济"

    @field_validator("city")
    @classmethod
    def strip_city(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("城市不能为空")
        return value

    @field_validator("preferences")
    @classmethod
    def validate_preferences(cls, values: list[str]) -> list[str]:
        invalid = set(values) - ALLOWED_PREFERENCES
        if invalid:
            raise ValueError(f"不支持的偏好分类: {', '.join(sorted(invalid))}")
        return values

    @model_validator(mode="after")
    def validate_dates(self) -> "TripRequest":
        if self.start_date < date.today():
            raise ValueError("开始日期不能早于今天")
        if self.end_date < self.start_date:
            raise ValueError("结束日期不能早于开始日期")
        if self.days > MAX_TRIP_DAYS:
            raise ValueError(f"行程不能超过 {MAX_TRIP_DAYS} 天")
        return self

    @property
    def days(self) -> int:
        return (self.end_date - self.start_date).days + 1

    @property
    def nights(self) -> int:
        return self.days - 1


class Attraction(BaseModel):
    """候选或规划中的景点。"""

    poi_id: str
    name: str
    address: str
    lng: float
    lat: float
    ticket_price: int | None = None
    reservation: Reservation = "unknown"
    duration_minutes: int = 120
    highlight: str | None = None
    description: str | None = None
    category: str | None = None
    rating: float | None = None


class Hotel(BaseModel):
    poi_id: str = ""
    name: str
    address: str
    lng: float | None = None
    lat: float | None = None
    price_range: str = ""
    rating: float | None = None
    distance: str = ""
    hotel_type: str = ""
    estimated_cost: int = 0


class Restaurant(BaseModel):
    """餐厅候选，不进入最终计划，只用于 LLM 选择和合并。"""

    poi_id: str
    name: str
    address: str
    lng: float
    lat: float
    category: str | None = None
    cost: int | None = None
    rating: float | None = None
    tag: str | None = None


class Meal(BaseModel):
    type: MealType
    name: str
    cost: int
    address: str | None = None
    description: str | None = None
    lng: float | None = None
    lat: float | None = None


class Budget(BaseModel):
    tickets: int
    meals: int
    transport: int
    total: int
    hotels: int = 0


class WeatherInfo(BaseModel):
    date: str
    day_weather: str = ""
    night_weather: str = ""
    day_temp: int | None = None
    night_temp: int | None = None
    wind_direction: str = ""
    wind_power: str = ""


class DayPlan(BaseModel):
    date: str
    day_index: int
    description: str
    transportation: str
    attractions: list[Attraction]
    meals: list[Meal]
    budget: Budget


class TripPlan(BaseModel):
    city: str
    start_date: str
    end_date: str
    days: int
    nights: int
    day_plans: list[DayPlan]
    total_budget: Budget
    hotel: Hotel | None = None
    weather_info: list[WeatherInfo] = Field(default_factory=list)
    overall_suggestions: str = ""


class ErrorInfo(BaseModel):
    code: str
    message: str


class CreateTripResponse(BaseModel):
    job_id: str
    status: JobStatus


class JobResponse(BaseModel):
    job_id: str
    status: JobStatus
    progress: int
    candidates: list[Attraction] = Field(default_factory=list)
    plan: TripPlan | None = None
    error: ErrorInfo | None = None


class LlmHotelChoice(BaseModel):
    poi_id: str
    price_range: str = ""
    estimated_cost: int = 0


class LlmMealChoice(BaseModel):
    type: MealType
    restaurant_poi_id: str
    cost: int
    description: str | None = None


class LlmAttractionChoice(BaseModel):
    """LLM 对单个景点的安排，只返回 poi_id 和补充信息。"""

    poi_id: str
    duration_minutes: int = 120
    reservation: Reservation = "unknown"
    highlight: str | None = None
    ticket_price: int | None = None
    description: str | None = None
    category: str | None = None
    rating: float | None = None


class LlmDay(BaseModel):
    """LLM 对一天的安排。"""

    day_index: int
    description: str
    transportation: str
    attractions: list[LlmAttractionChoice]
    meals: list[LlmMealChoice]
    transport: int = 0


class LlmPlan(BaseModel):
    """LLM 原始输出的结构，后续由后端合并候选。"""

    days: list[LlmDay]
    hotel: LlmHotelChoice | None = None
    overall_suggestions: str = ""


class MapPoint(BaseModel):
    """静态地图上的一个坐标。"""

    lng: float = Field(ge=-180, le=180)
    lat: float = Field(ge=-90, le=90)


class MapMarker(MapPoint):
    color: str = Field(default="0x176B5B", pattern=r"^0x[0-9A-Fa-f]{6}$")
    label: str = Field(min_length=1, max_length=2)


class MapPath(BaseModel):
    color: str = Field(default="0x176B5B", pattern=r"^0x[0-9A-Fa-f]{6}$")
    weight: int = Field(default=5, ge=1, le=10)
    points: list[MapPoint] = Field(min_length=2, max_length=30)


class MapSnapshotRequest(BaseModel):
    """静态地图快照请求，只包含地图参数，不包含方案文本。"""

    width: int = Field(ge=200, le=1024)
    height: int = Field(ge=150, le=1024)
    scale: Literal[1, 2] = 2
    center: MapPoint
    zoom: int = Field(ge=3, le=18)
    markers: list[MapMarker] = Field(default_factory=list, max_length=130)
    paths: list[MapPath] = Field(default_factory=list, max_length=30)
