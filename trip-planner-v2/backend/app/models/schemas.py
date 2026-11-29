"""接口与任务使用的 Pydantic 模型。"""

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

Reservation = Literal["recommended", "not_required", "unknown"]
JobStatus = Literal["queued", "searching", "planning", "done", "failed"]
MealType = Literal["breakfast", "lunch", "dinner"]
Transportation = Literal["公共交通", "自驾", "步行", "混合"]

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


class Meal(BaseModel):
    type: MealType
    name: str
    cost: int


class Budget(BaseModel):
    tickets: int
    meals: int
    transport: int
    total: int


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
    meals: list[Meal]
    transport: int = 0


class LlmPlan(BaseModel):
    """LLM 原始输出的结构，后续由后端合并候选景点。"""

    days: list[LlmDay]
    overall_suggestions: str = ""
