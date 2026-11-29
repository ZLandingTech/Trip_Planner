"""接口与任务使用的 Pydantic 模型。"""

from typing import Literal

from pydantic import BaseModel, Field, field_validator

Reservation = Literal["recommended", "not_required", "unknown"]
JobStatus = Literal["queued", "searching", "planning", "done", "failed"]
MealType = Literal["breakfast", "lunch", "dinner"]


class TripRequest(BaseModel):
    """创建任务的请求。"""

    city: str = Field(min_length=1, max_length=30)
    days: int = Field(ge=1, le=30)

    @field_validator("city")
    @classmethod
    def strip_city(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("城市不能为空")
        return value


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


class Meal(BaseModel):
    type: MealType
    name: str
    cost: int


class Budget(BaseModel):
    tickets: int
    meals: int
    transport: int
    total: int


class DayPlan(BaseModel):
    date: str
    day_index: int
    attractions: list[Attraction]
    meals: list[Meal]
    budget: Budget


class TripPlan(BaseModel):
    city: str
    days: int
    day_plans: list[DayPlan]
    total_budget: Budget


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


class LlmDay(BaseModel):
    """LLM 对一天的安排。"""

    day_index: int
    attractions: list[LlmAttractionChoice]
    meals: list[Meal]
    transport: int = 0


class LlmPlan(BaseModel):
    """LLM 原始输出的结构，后续由后端合并候选景点。"""

    days: list[LlmDay]
