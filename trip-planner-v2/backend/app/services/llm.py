"""LLM 行程规划。"""

import json
import math
import re
from datetime import timedelta
from typing import Any

from openai import AsyncOpenAI

from app.errors import LlmError
from app.models.schemas import (
    Attraction,
    Budget,
    DayPlan,
    Hotel,
    LlmPlan,
    Meal,
    Restaurant,
    TripPlan,
    TripRequest,
)
from app.services.weather import WeatherResult

SYSTEM_PROMPT = """你是行程规划专家。你会收到候选景点、候选酒店、候选餐厅、日期范围、交通方式、偏好分类、酒店档次、餐饮档次、额外要求和天气预报。

规则：
1. 只能使用候选列表里的 poi_id，不要编造新的景点、酒店或餐厅。
2. 每天安排 2 到 3 个景点，按地理位置和游玩节奏排序。
3. 整趟只选一家酒店，从候选酒店中选择；酒店档次是选择偏好，不是硬过滤。
4. 每天必须包含早餐、午餐、晚餐，每餐从候选餐厅中选择；餐饮档次是选择偏好，同一天三餐类型不能重复。
5. 每天给出市内交通费用。
6. 门票用参考价：候选已有就用候选；没有就给整数估计，不确定可以省略。
7. 景点补充 description、category、rating；rating 是参考评分，不是官方数据。
8. 酒店 estimated_cost 是每晚参考价格（整数，人民币），price_range 是价格区间文本；晚数为 0 时 hotel 返回 null。
9. 餐厅 cost 是该餐参考费用（整数），description 用一句话说明推荐理由或招牌菜。
10. 天气只能使用提供的天气数据；缺失日期在 overall_suggestions 里提示关注天气。
11. 只返回 JSON，不要 Markdown，不要解释。

JSON 结构：
{
  "overall_suggestions": "总体建议",
  "hotel": {"poi_id": "候选酒店 poi_id", "price_range": "300-500", "estimated_cost": 400},
  "days": [
    {
      "day_index": 0,
      "description": "第 1 天行程概述",
      "transportation": "公共交通",
      "attractions": [
        {
          "poi_id": "候选景点的 poi_id",
          "duration_minutes": 180,
          "reservation": "recommended | not_required | unknown",
          "highlight": "一句话重点，可为空",
          "ticket_price": 60,
          "description": "景点简短描述",
          "category": "历史文化",
          "rating": 4.6
        }
      ],
      "meals": [
        {"type": "breakfast", "restaurant_poi_id": "候选餐厅 poi_id", "cost": 30, "description": "推荐理由"},
        {"type": "lunch", "restaurant_poi_id": "候选餐厅 poi_id", "cost": 60, "description": "推荐理由"},
        {"type": "dinner", "restaurant_poi_id": "候选餐厅 poi_id", "cost": 80, "description": "推荐理由"}
      ],
      "transport": 40
    }
  ]
}"""


def _haversine_km(lng1: float, lat1: float, lng2: float, lat2: float) -> float:
    """两点间球面直线距离，单位公里。"""
    radius = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(delta_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2) ** 2
    )
    return 2 * radius * math.asin(math.sqrt(a))


def _extract_json(text: str) -> dict[str, Any]:
    """从模型输出中取出 JSON 对象。"""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise LlmError("模型没有返回 JSON")
    try:
        data = json.loads(cleaned[start : end + 1])
    except json.JSONDecodeError as exc:
        raise LlmError(f"模型返回的 JSON 无法解析: {exc}") from exc
    if not isinstance(data, dict):
        raise LlmError("模型返回的 JSON 顶层不是对象")
    return data


class LlmService:
    """调用 OpenAI 兼容端点，输出经过校验的行程。"""

    def __init__(
        self,
        model: str,
        api_key: str,
        base_url: str,
        timeout: int,
    ) -> None:
        self.model = model
        self.api_key = api_key
        self.base_url = base_url
        self.timeout = timeout
        self._client: AsyncOpenAI | None = None

    def _get_client(self) -> AsyncOpenAI:
        if not self.model or not self.api_key or not self.base_url:
            raise LlmError("LLM_MODEL_ID、LLM_API_KEY、LLM_BASE_URL 必须配置")
        if self._client is None:
            self._client = AsyncOpenAI(
                api_key=self.api_key,
                base_url=self.base_url,
                timeout=self.timeout,
                max_retries=0,
            )
        return self._client

    async def plan_trip(
        self,
        request: TripRequest,
        candidates: list[Attraction],
        hotels: list[Hotel],
        restaurants: list[Restaurant],
        weather: WeatherResult,
    ) -> TripPlan:
        client = self._get_client()

        candidate_lines = [
            (
                f"- {item.poi_id} | {item.name} | {item.address} | "
                f"{item.category or '未分类'} | "
                f"参考门票 {item.ticket_price if item.ticket_price is not None else '未知'} | "
                f"{item.highlight or ''}"
            )
            for item in candidates
        ]

        hotel_lines = [
            (
                f"- {item.poi_id} | {item.name} | {item.hotel_type or '未分类'} | "
                f"参考评分 {item.rating if item.rating is not None else '未知'} | {item.address}"
            )
            for item in hotels
        ]

        restaurant_lines = [
            (
                f"- {item.poi_id} | {item.name} | {item.category or '未分类'} | "
                f"人均 {item.cost if item.cost is not None else '未知'} | "
                f"参考评分 {item.rating if item.rating is not None else '未知'} | "
                f"{item.tag or ''} | {item.address}"
            )
            for item in restaurants
        ]

        weather_lines = [
            (
                f"- {item.date}: 白天 {item.day_weather} {item.day_temp if item.day_temp is not None else '?'}°C，"
                f"夜间 {item.night_weather} {item.night_temp if item.night_temp is not None else '?'}°C，"
                f"{item.wind_direction}{item.wind_power}"
            )
            for item in weather.items
        ]
        weather_section = "\n".join(weather_lines) if weather_lines else "无可用天气预报"
        if weather.note:
            weather_section += f"\n提示：{weather.note}"

        preferences = "、".join(request.preferences) if request.preferences else "无"
        user_prompt = (
            f"城市：{request.city}\n"
            f"日期：{request.start_date.isoformat()} 至 {request.end_date.isoformat()}\n"
            f"天数：{request.days} 天，{request.nights} 晚\n"
            f"交通方式：{request.transportation}\n"
            f"偏好分类：{preferences}\n"
            f"酒店档次：{request.hotel_level}\n"
            f"餐饮档次：{request.dining_level}\n"
            f"额外要求：{request.free_text_input or '无'}\n\n"
            f"候选景点：\n" + "\n".join(candidate_lines) + "\n\n"
            f"候选酒店：\n" + "\n".join(hotel_lines) + "\n\n"
            f"候选餐厅：\n" + "\n".join(restaurant_lines) + "\n\n"
            f"天气预报：\n{weather_section}\n\n"
            f"请安排 {request.days} 天行程，返回 JSON。"
        )

        try:
            response = await client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.3,
            )
        except Exception as exc:
            raise LlmError(f"LLM 调用失败: {exc}") from exc

        if not response.choices:
            raise LlmError("LLM 返回了空 choices")
        content = response.choices[0].message.content or ""
        data = _extract_json(content)

        try:
            raw_plan = LlmPlan.model_validate(data)
        except Exception as exc:
            raise LlmError(f"LLM 结果不符合结构: {exc}") from exc

        return self._build_plan(request, candidates, hotels, restaurants, raw_plan, weather)

    def _build_plan(
        self,
        request: TripRequest,
        candidates: list[Attraction],
        hotels: list[Hotel],
        restaurants: list[Restaurant],
        raw_plan: LlmPlan,
        weather: WeatherResult,
    ) -> TripPlan:
        candidate_map = {item.poi_id: item for item in candidates}
        hotel_map = {item.poi_id: item for item in hotels}
        restaurant_map = {item.poi_id: item for item in restaurants}
        if len(raw_plan.days) != request.days:
            raise LlmError(f"计划天数不符: 期望 {request.days}，实际 {len(raw_plan.days)}")

        planned_indexes = {day.day_index for day in raw_plan.days}
        if planned_indexes != set(range(request.days)):
            raise LlmError("day_index 不是从 0 开始的连续整数")

        hotel = self._build_hotel(request, hotel_map, raw_plan, candidate_map)
        hotel_cost = hotel.estimated_cost if hotel is not None else 0

        used_poi_ids: set[str] = set()
        day_plans: list[DayPlan] = []
        total_tickets = 0
        total_meals = 0
        total_transport = 0
        total_hotels = 0

        for raw_day in sorted(raw_plan.days, key=lambda item: item.day_index):
            if not 1 <= len(raw_day.attractions) <= 4:
                raise LlmError(f"第 {raw_day.day_index + 1} 天景点数量不合法")

            attractions: list[Attraction] = []
            for choice in raw_day.attractions:
                if choice.poi_id not in candidate_map:
                    raise LlmError(f"模型使用了不存在的景点: {choice.poi_id}")
                if choice.poi_id in used_poi_ids:
                    raise LlmError(f"景点重复安排: {choice.poi_id}")
                used_poi_ids.add(choice.poi_id)

                base = candidate_map[choice.poi_id]
                attractions.append(
                    Attraction(
                        poi_id=base.poi_id,
                        name=base.name,
                        address=base.address,
                        lng=base.lng,
                        lat=base.lat,
                        ticket_price=choice.ticket_price if choice.ticket_price is not None else base.ticket_price,
                        reservation=choice.reservation,
                        duration_minutes=choice.duration_minutes,
                        highlight=choice.highlight if choice.highlight is not None else base.highlight,
                        description=choice.description or base.description,
                        category=choice.category or base.category,
                        rating=choice.rating,
                    )
                )

            meal_types = {meal.type for meal in raw_day.meals}
            if len(raw_day.meals) != 3 or meal_types != {"breakfast", "lunch", "dinner"}:
                raise LlmError(f"第 {raw_day.day_index + 1} 天的三餐不完整")

            meals: list[Meal] = []
            for choice in raw_day.meals:
                base = restaurant_map.get(choice.restaurant_poi_id)
                if base is None:
                    raise LlmError(f"模型使用了不存在的餐厅: {choice.restaurant_poi_id}")
                if choice.cost < 0:
                    raise LlmError(f"第 {raw_day.day_index + 1} 天的餐饮费用不能为负数")
                meals.append(
                    Meal(
                        type=choice.type,
                        name=base.name,
                        cost=choice.cost,
                        address=base.address,
                        description=choice.description,
                        lng=base.lng,
                        lat=base.lat,
                    )
                )

            tickets = sum(item.ticket_price or 0 for item in attractions)
            meals_cost = sum(meal.cost for meal in meals)
            transport = max(raw_day.transport, 0)
            nightly_hotel = hotel_cost if raw_day.day_index < request.nights else 0
            day_budget = Budget(
                tickets=tickets,
                meals=meals_cost,
                transport=transport,
                hotels=nightly_hotel,
                total=tickets + meals_cost + transport + nightly_hotel,
            )

            total_tickets += tickets
            total_meals += meals_cost
            total_transport += transport
            total_hotels += nightly_hotel

            day_plans.append(
                DayPlan(
                    date=(request.start_date + timedelta(days=raw_day.day_index)).isoformat(),
                    day_index=raw_day.day_index,
                    description=raw_day.description,
                    transportation=raw_day.transportation,
                    attractions=attractions,
                    meals=meals,
                    budget=day_budget,
                )
            )

        overall = raw_plan.overall_suggestions.strip()
        if weather.note and weather.note not in overall:
            overall = f"{overall}\n{weather.note}".strip()

        return TripPlan(
            city=request.city,
            start_date=request.start_date.isoformat(),
            end_date=request.end_date.isoformat(),
            days=request.days,
            nights=request.nights,
            day_plans=day_plans,
            total_budget=Budget(
                tickets=total_tickets,
                meals=total_meals,
                transport=total_transport,
                hotels=total_hotels,
                total=total_tickets + total_meals + total_transport + total_hotels,
            ),
            hotel=hotel,
            weather_info=weather.items,
            overall_suggestions=overall,
        )

    def _build_hotel(
        self,
        request: TripRequest,
        hotel_map: dict[str, Hotel],
        raw_plan: LlmPlan,
        candidate_map: dict[str, Attraction],
    ) -> Hotel | None:
        """合并酒店候选并计算到第一天第一个景点的距离。"""
        if request.nights == 0:
            return None

        choice = raw_plan.hotel
        if choice is None or not choice.poi_id:
            raise LlmError("模型没有选择酒店")
        base = hotel_map.get(choice.poi_id)
        if base is None:
            raise LlmError(f"模型使用了不存在的酒店: {choice.poi_id}")
        if choice.estimated_cost < 0:
            raise LlmError("酒店参考价格不能为负数")

        distance = ""
        first_day = next((day for day in raw_plan.days if day.day_index == 0), None)
        if (
            first_day is not None
            and first_day.attractions
            and base.lng is not None
            and base.lat is not None
        ):
            anchor = candidate_map.get(first_day.attractions[0].poi_id)
            if anchor is not None:
                km = _haversine_km(base.lng, base.lat, anchor.lng, anchor.lat)
                distance = f"距{anchor.name}约 {km:.1f} km"

        return Hotel(
            poi_id=base.poi_id,
            name=base.name,
            address=base.address,
            lng=base.lng,
            lat=base.lat,
            price_range=choice.price_range,
            rating=base.rating,
            distance=distance,
            hotel_type=base.hotel_type,
            estimated_cost=choice.estimated_cost,
        )
