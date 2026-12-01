# 架构 / API 增量 0.3：住宿与餐饮

- 日期：2026-11-30
- 状态：已确认（2026-11-30）
- 基线：0.2.0（`033b482`）
- 原则：在现有 Job、天气、LLM 规划上增量扩展，不重写

## 1. 范围

对应 PRD-0.3：

- 酒店/餐饮档次
- 整趟一家酒店（0 晚可为空）
- 每日三餐餐厅
- 预算增加住宿
- 地图显示一个酒店标记，餐厅不显示

## 2. 数据模型 delta

### TripRequest

```python
hotel_level: Literal["经济型", "舒适型", "豪华", "民宿"] = "经济型"
dining_level: Literal["经济", "舒适", "高档"] = "经济"
```

### Hotel

```python
class Hotel(BaseModel):
    poi_id: str = ""                 # 候选阶段必填，用于 LLM 选择
    name: str
    address: str
    lng: float | None = None
    lat: float | None = None
    price_range: str = ""
    rating: float | None = None      # 参考评分
    distance: str = ""
    hotel_type: str = ""
    estimated_cost: int = 0          # 元/晚，参考价格
```

### Restaurant（候选）

```python
class Restaurant(BaseModel):
    poi_id: str
    name: str
    address: str
    lng: float
    lat: float
    category: str | None = None
    cost: int | None = None          # 高德人均，参考
    rating: float | None = None      # 参考评分
    tag: str | None = None
```

### Meal

在现有 `type/name/cost` 上增加：

```python
address: str | None = None
description: str | None = None
lng: float | None = None
lat: float | None = None
```

### TripPlan / Budget

- `TripPlan.hotel: Hotel | None`
- `Budget.hotels: int`
- `total = tickets + meals + transport + hotels`
- 住宿预算 = `hotel.estimated_cost * nights`（0 晚或没有酒店时为 0）

### Job

新增候选：

```python
hotel_candidates: list[Hotel]
restaurant_candidates: list[Restaurant]
```

Retry 复用候选，不重新搜索。

### LLM 输出

```python
class LlmHotelChoice(BaseModel):
    poi_id: str
    price_range: str = ""
    estimated_cost: int = 0

class LlmMealChoice(BaseModel):
    type: MealType
    restaurant_poi_id: str
    cost: int
    description: str | None = None

class LlmDay(BaseModel):
    ...
    meals: list[LlmMealChoice]

class LlmPlan(BaseModel):
    ...
    hotel: LlmHotelChoice | None = None
```

## 3. 服务 delta

### 3.1 AmapService

新增：

- `search_hotels(city, limit=10)`
- `search_restaurants(city, limit=15)`

实测字段：

- 酒店：名称、地址、坐标、`type`（住宿服务;宾馆酒店/旅馆招待所）、`biz_ext.rating`；`cost`/`lowest_price` 常为空
- 餐厅：名称、地址、坐标、`type`（餐饮服务;...）、`tag`、`biz_ext.cost`、`biz_ext.rating`

解析规则：

- 酒店 `hotel_type` 取自 `type` 第二段，`rating` 取自 `biz_ext.rating`
- 餐厅 `category` 取自 `type` 第二段，`cost` 取 `biz_ext.cost`，`rating` 取 `biz_ext.rating`
- 价格/评分缺失时留空，不伪造

### 3.2 任务流程

```text
queued
  → searching（30）：景点 → 酒店 → 餐厅 → 天气（顺序请求）
  → planning（70）：LLM 选择酒店/餐厅 + 合并候选 + 计算预算
  → done / failed
```

- 高德个人 Key 的 QPS 较低，四类请求并发实测触发 `CUQPS_HAS_EXCEEDED_THE_LIMIT`（2026-11-30 验收），因此改为顺序请求；总耗时约 1.2 秒，相对 LLM 可忽略
- 景点、酒店、餐厅是必需数据：任一为空或请求失败 → `SEARCH_FAILED`
- 天气仍是非阻塞：失败只写提示，不让任务失败
- Job 保存三类候选，retry 不再搜索

### 3.3 LLM 规划

Prompt 增加：

- 酒店档次、餐饮档次
- 酒店候选列表（poi_id、名称、类型、参考评分）
- 餐厅候选列表（poi_id、名称、类型、人均、参考评分、标签）
- 要求：整趟选一家酒店；每天三餐选餐厅；只能使用候选 poi_id

后端合并：

- 酒店：候选名称/地址/坐标/类型/评分 + LLM 的 price_range、estimated_cost
- 距离：后端用 haversine 计算酒店到第一天第一个景点的直线距离，写成“距 X 约 N km”
- 餐厅：候选名称/地址/坐标/评分 + LLM 的 cost、description
- 住宿预算：`estimated_cost * nights`
- 0 晚时 `hotel` 可以为空；有夜晚但 LLM 没选酒店 → `PLAN_FAILED`
- 餐厅 poi_id 不存在或重复解析失败 → `PLAN_FAILED`

### 3.4 地图

- `TripPlan.hotel` 不为空时，MapView 增加一个 H 酒店标记
- 酒店标记：深色圆角方块 + 白字 H，旁边标签“酒店”
- 点击酒店标记：显示酒店信息卡片（名称、地址、价格、评分、距离、类型）
- 酒店标记没有“加入/移除”操作
- 餐厅不显示地图标记

## 4. API 变更

`POST /api/trips` 增加：

```json
{
  "hotel_level": "舒适型",
  "dining_level": "舒适"
}
```

`GET /api/trips/{id}` 的 `plan` 增加 `hotel`、`budget.hotels`。路径、状态码、错误码不变。

## 5. 前端 delta

- 表单：酒店档次、餐饮档次 Select
- 结果页：
  - 酒店卡片
  - 每日三餐餐厅地址/描述/费用
  - 预算住宿行
- 地图：酒店 H 标记 + 点击卡片；餐厅不落图
- 类型：`Hotel`、`Restaurant`、`Meal`、`Budget.hotels`、`TripPlan.hotel`
- E2E：mock 酒店/餐厅数据，断言酒店卡片、住宿预算；地图仍屏蔽 AMap

## 6. 测试 delta

后端：

- 酒店/餐厅 POI 解析（rating/cost/type）
- 景点/酒店/餐厅任一为空 → SEARCH_FAILED
- LLM 选择酒店/餐厅、预算住宿 = cost × nights
- 0 晚时 hotel 为空
- 酒店距离计算
- 候选 poi_id 不存在 → PLAN_FAILED

前端：

- 档次选择进入请求
- 酒店卡片、餐厅详情、预算住宿
- 酒店标记存在/点击卡片（组件层可测）
- 现有测试和 E2E 更新

## 7. 性能与风险

- 0.3 增加两次高德搜索和更长的 prompt/输出；真实上海 3 天 2 晚两次运行分别 331.4 秒和 240.6 秒，均高于 0.2 的 176.8 秒，且波动明显
- LLM 单次超时提高到 600 秒，前端整体等待同步为 10 分钟；关闭 SDK 自动重试，避免超时后再等一遍
- 性能优化选项：缩短 prompt/输出、减少候选、换更快模型或拆分；在 0.3 验收时决定
- 酒店价格字段常缺失，`estimated_cost` 是 LLM 参考价，UI 标注“参考”
- 餐厅距离不保证靠近景点；0.3 先用 LLM 选择，距离优化放后续
- 酒店标记只有一个，不构成拥挤

## 8. 实施顺序

1. 后端 schema / Hotel / Restaurant / Job 候选
2. AmapService 酒店/餐厅搜索与解析
3. LLM prompt、选择和合并、住宿预算、距离
4. API 和前端类型
5. 表单档次、酒店卡片、餐厅详情、预算、H 标记
6. 更新 pytest / Vitest / E2E
7. 真实 API 验收 0.3

确认后再开始改代码。
