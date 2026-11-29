# PRD 增量 0.2：输入与天气

- 版本：0.2.0
- 日期：2026-11-29
- 状态：已确认（2026-11-29）
- 基线：MVP 0.1（`957d2fd`）
- 目标：补齐日期、天气、偏好、景点分类、交通方式、总体建议、景点描述/评分、Day N 标签

## 1. 目标与非目标

### 目标

1. 表单支持开始日期、结束日期，自动计算几天几夜
2. 用高德天气展示规划日期内的天气；超出预报范围给建议
3. 表单底部保留自由文本输入（倾向、爱好、厌恶）
4. 景点分类多选（可多选，也可不选）
5. 交通方式：公共交通、自驾、步行、混合
6. 结果页补总体建议、每日描述、每日交通方式
7. 景点补描述、分类、参考评分
8. 地图路线旁标注 Day N

### 非目标（0.2 不做）

- 酒店、饭店推荐（0.3）
- 表单/方案双标签页、方案持久化（0.4）
- 导出图片、PDF（0.5 / 1.x）
- 景点图片（1.x）
- 出发地、真实路线、雨伞/穿衣指数、指令微调、高德账号同步（1.x）
- 移动端

## 2. 表单变更

| 字段 | 类型 | 规则 |
|---|---|---|
| 目标城市 | 文本 | 必填，1–30 字 |
| 开始日期 | 日期 | 必填，不早于今天 |
| 结束日期 | 日期 | 必填，不早于开始日期 |
| 天数 | 只读 | 自动计算：结束日期 - 开始日期 + 1 |
| 夜数 | 只读 | 天数 - 1 |
| 交通方式 | 单选 | 公共交通 / 自驾 / 步行 / 混合 |
| 景点分类 | 多选 | 历史文化 / 自然风光 / 美食 / 购物 / 艺术 / 休闲；可为空 |
| 额外要求 | 多行文本 | 可选，对应旧版 `free_text_input` |

校验：

- 结束日期不能早于开始日期
- 最多 30 天
- 0.2 直接使用新请求结构，不兼容旧的 `days` 字段（没有老用户）

## 3. 数据模型变更

### TripRequest

```python
class TripRequest(BaseModel):
    city: str
    start_date: str          # YYYY-MM-DD
    end_date: str            # YYYY-MM-DD
    transportation: str
    preferences: list[str] = []
    free_text_input: str = ""
```

服务端计算：

- `days = (end_date - start_date).days + 1`
- `nights = days - 1`

### TripPlan

新增：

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

### DayPlan

新增：

```python
description: str
transportation: str
```

### Attraction

新增：

```python
description: str | None = None
category: str | None = None
rating: float | None = None   # 参考评分，不是官方数据
```

### WeatherInfo

```python
class WeatherInfo(BaseModel):
    date: str
    day_weather: str
    night_weather: str
    day_temp: int | None
    night_temp: int | None
    wind_direction: str
    wind_power: str
```

## 4. API 变更

`POST /api/trips` 请求体改为：

```json
{
  "city": "上海",
  "start_date": "2026-12-01",
  "end_date": "2026-12-02",
  "transportation": "公共交通",
  "preferences": ["历史文化", "美食"],
  "free_text_input": "不想走太多路"
}
```

`GET /api/trips/{job_id}` 返回的 `plan` 增加上述字段。接口路径和状态机不变。

## 5. 天气

- 继续使用高德天气 Web 服务，不引入 Open-Meteo 或其他天气工具
- 用目标城市查询未来天气，匹配规划日期
- 高德只覆盖约 3–4 天：
  - 覆盖到的日期：`weather_info` 正常返回
  - 未覆盖的日期：不伪造天气；`weather_info` 缺省
  - `overall_suggestions` 追加“出行前请随时关注天气”
- 天气接口失败不阻塞规划：`weather_info` 为空，并记录天气不可用说明
- 未来的“主动提醒关注天气”设置不进入 0.2

## 6. LLM 规划提示变更

Prompt 增加：

- 日期范围、天数、夜数
- 交通方式
- 景点分类（作为筛选/排序约束，不是硬过滤）
- 额外要求自由文本
- 要求生成：每日描述、每日交通方式、总体建议
- 景点描述、分类、参考评分由 LLM 补充；门票仍为参考价

约束：

- 只能使用候选景点，不能编造 `poi_id`
- 天气不由 LLM 编造，来自高德
- 每天 2–3 个景点；每天三餐；预算由后端汇总

## 7. 结果页与地图

结果页新增：

- 顶部/概览：日期范围、天数、夜数、总体建议
- 天气区：按日期展示白天/夜间天气、温度、风向、风力；缺失日期显示“暂无预报”
- 每日：描述、交通方式
- 景点：描述、分类、参考评分
- 预算：保持门票 + 餐饮 + 市内交通；酒店预算在 0.3 再加

地图：

- 每天路线中点显示 `Day N` 文本
- 保持候选/规划标记、按天着色、点击标记卡片、每日联动
- 不新增地图图层

## 8. 验收标准

- 表单：日期校验、天数/夜数自动计算正确
- 天气：覆盖日期有天气；超出范围显示暂无预报并有“随时关注天气”建议
- 偏好与额外要求：能在计划中体现
- 分类：计划景点符合所选分类（允许 LLM 排序偏好）
- 交通方式：每日计划和预算体现
- 总体建议、每日描述、每日交通、景点描述/分类/参考评分存在
- 地图：Day N 标签可见
- 现有 E2E 更新通过；后端 pytest 更新通过
- 不出现伪造天气或伪造景点；不引入 fallback 计划

## 9. 风险与待确认

- 高德天气覆盖范围只有 3–4 天，长日期行程大部分日期没有天气；这是数据源限制
- 分类到高德关键词/类型的映射需要一次真实验证
- Prompt 变长，模型耗时可能增加；继续以 120 秒为目标
- 参考评分/门票是 LLM 估计，UI 必须标注“参考”
- 旧版“手动排序/每天至少一个景点”放到 0.4，不在 0.2
