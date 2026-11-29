# 架构 / API 增量 0.2：输入与天气

- 日期：2026-11-29
- 状态：已确认（2026-11-29）
- 基线：MVP 0.1（`7b2a9ad`）
- 原则：在现有架构上增量扩展，不重写 Job、API 和地图组件

## 1. 范围

对应 PRD-0.2：

- 日期范围替代手动天数
- 高德天气
- 交通方式
- 景点分类
- 底部自由文本
- 总体建议、每日描述/交通、景点描述/分类/参考评分
- 地图 Day N 标签

不做：酒店/饭店、方案持久化、导出、图片。

## 2. 数据模型 delta

### TripRequest

```python
class TripRequest(BaseModel):
    city: str
    start_date: date
    end_date: date
    transportation: Literal["公共交通", "自驾", "步行", "混合"]
    preferences: list[str] = []
    free_text_input: str = ""

    @property
    def days(self) -> int:
        return (self.end_date - self.start_date).days + 1

    @property
    def nights(self) -> int:
        return self.days - 1
```

校验：

- `end_date >= start_date`
- `days <= 30`
- `preferences` 只允许：历史文化、自然风光、美食、购物、艺术、休闲
- `free_text_input` 最长 500 字

### Job

`Job` 从 `city + days` 改为保存 `request: TripRequest` 和计算后的 `days/nights`。任务状态机不变。

### TripPlan

```python
class TripPlan(BaseModel):
    city: str
    start_date: str
    end_date: str
    days: int
    nights: int
    day_plans: list[DayPlan]
    weather_info: list[WeatherInfo]
    overall_suggestions: str
    total_budget: Budget
```

### DayPlan / Attraction / WeatherInfo

```python
class DayPlan(BaseModel):
    date: str
    day_index: int
    description: str
    transportation: str
    attractions: list[Attraction]
    meals: list[Meal]
    budget: Budget

class Attraction(BaseModel):
    ...  # 现有字段
    description: str | None = None
    category: str | None = None
    rating: float | None = None      # 参考评分

class WeatherInfo(BaseModel):
    date: str
    day_weather: str
    night_weather: str
    day_temp: int | None
    night_temp: int | None
    wind_direction: str
    wind_power: str
```

### LLM 输出 delta

`LlmPlan` 增加 `overall_suggestions`；`LlmDay` 增加 `description`、`transportation`；`LlmAttractionChoice` 增加 `description`、`category`、`rating`。

## 3. 服务 delta

### 3.1 WeatherService

新增 `app/services/weather.py`：

```python
class WeatherResult:
    items: list[WeatherInfo]
    note: str  # 天气暂不可用 / 部分日期超出预报范围
```

- 调用高德 `https://restapi.amap.com/v3/weather/weatherInfo`
  - `city=<目标城市>`
  - `extensions=all`
- 实测返回 **4 天**（今天 + 3 天），字段：日期、白天/夜间天气、白天/夜间温度、风向、风力
- 只返回与计划日期匹配的 `WeatherInfo`
- 超出预报范围的日期不伪造；`note` 写“部分日期超出高德预报范围，请随时关注天气”
- 天气接口失败不阻塞规划：`items=[]`，`note=“天气暂不可用”`，任务继续
- 不新增天气工具，不引入 Open-Meteo

### 3.2 AmapService 分类

`search_attractions(city)` 仍只做一次“景点”搜索；从 POI 的 `type` 字段提取 `category`，用于结果展示和 LLM 参考。

选择分类时：

- 不额外发起多次高德请求，避免工具膨胀和时延
- 分类作为 LLM prompt 的偏好/排序约束
- 验收时用真实 API 验证分类覆盖；如果覆盖不足，0.3 再评估按类型搜索，不在 0.2 加

### 3.3 LLM prompt delta

Prompt 增加：

- 日期范围、天数、夜数
- 交通方式
- 偏好分类
- 额外要求自由文本
- 高德天气（只放可用日期，并标注缺失日期）

要求返回：

- `overall_suggestions`（后端会追加天气提示）
- 每日 `description`、`transportation`
- 景点 `description`、`category`、`rating`
- 仍只能使用候选 `poi_id`，不能编造景点
- 天气不能由 LLM 编造，来自 WeatherService

## 4. 任务流程与 API

流程：

```text
queued
  → searching（30）：高德 POI + 高德天气（并发）
  → planning（70）：LLM + 合并候选 + 追加天气提示
  → done / failed
```

- 状态枚举不变；天气不单独占一个状态，进度从 30 到 70
- 天气失败不导致任务失败；只有 POI 或 LLM 失败才 `failed`
- Job 仍是内存任务，0.2 不做持久化

API：

- `POST /api/trips` 请求体改为：

```json
{
  "city": "上海",
  "start_date": "2026-12-01",
  "end_date": "2026-12-03",
  "transportation": "公共交通",
  "preferences": ["历史文化", "美食"],
  "free_text_input": "不想走太多路"
}
```

- `GET /api/trips/{id}` 的 `plan` 增加新字段
- 路径、状态码、错误码不变

## 5. 前端 delta

- 表单：
  - `DatePicker.RangePicker`，提交时格式化为 `YYYY-MM-DD`
  - 自动展示“X 天 X 晚”
  - 交通方式、分类 chips、底部 TextArea
- 类型：
  - `TripRequest`、`TripPlan`、`WeatherInfo` 更新
- 结果页：
  - 总体建议
  - 天气表：覆盖日期显示天气，缺失日期显示“暂无预报”
  - 每日描述/交通
  - 景点描述/分类/参考评分
- 地图：
  - 在每天路线中点放 `AMap.Text` 显示 `Day N`
  - 保持现有候选/规划标记和 Day 颜色
- 测试：
  - E2E mock 数据和表单字段更新
  - Vitest 更新 plan 类型和展示
  - pytest 新增日期校验、天气映射、天气失败不阻塞、分类进入 prompt

## 6. 测试 delta

后端：

- 日期校验：结束早于开始、超过 30 天
- 天数/夜数计算
- 天气映射：覆盖日期、缺失日期、接口失败
- 分类/偏好/自由文本进入 prompt（可用 FakeLlm 捕获）
- 计划包含 overall_suggestions、每日 description/transportation

前端：

- 表单日期范围、交通、分类、自由文本
- 天气区覆盖/缺失
- Day N 标签存在（可做组件/字符串测试）
- E2E 正常生成、失败重试、日期校验

## 7. 风险与决策

- 高德天气只有 4 天；长日期行程大部分日期无天气，这是数据源限制
- 分类只作为 prompt 约束，不保证硬过滤；真实 API 验收时确认覆盖
- Prompt 变长，LLM 耗时可能增加；120 秒目标继续实测
- 参考评分/描述/门票是 LLM 估计，UI 标注“参考”
- 0.2 直接改 API 请求结构，不兼容旧 `days` 字段（没有老用户）
- 不做 fallback；天气失败是“缺失数据 + 提示”，不是伪造计划

## 8. 实施顺序

1. 后端 schema / TripRequest / Job / 天气服务
2. Amap category 提取、LLM prompt 和合并
3. API 路由和前端类型
4. 表单、结果页、Day N 标签
5. 更新 pytest / Vitest / E2E
6. 真实 API 验收 0.2

确认后再开始第 1 步，不直接改代码。
