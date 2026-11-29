# 架构设计 v0.1：AI 旅行规划助手

- 日期：2026-11-29
- 阶段：技术选型 + 架构设计
- 原则：MVP 只做最小闭环；旧代码只作行为参考；旧项目踩过的坑写成架构约束

## 1. 技术选型

| 层 | 选择 | 理由 |
|---|---|---|
| 前端 | React 18 + Vite + TypeScript | 稳定、生态成熟，符合“市场常用/AI 常用” |
| UI | Ant Design 5 | 表单、卡片、步骤条、弹窗齐全；与 React 18 兼容稳定 |
| 服务端状态 | TanStack Query 5 | 负责轮询、缓存、loading/error 状态 |
| 路由 | React Router 6 | 输入页和结果页可刷新、可分享 job 链接 |
| 地图 | @amap/amap-jsapi-loader + 高德 JS API | 旧前端已验证；按天绘制 Polyline 的行为可直接参考 |
| 后端 | FastAPI + Pydantic v2 | 接口清晰，自动生成 OpenAPI |
| HTTP | httpx.AsyncClient | 异步调用高德 Web 服务 |
| LLM | AsyncOpenAI | 直接调用工作区兼容端点，不走 hello_agents 框架 |
| 任务 | 进程内 JobStore + asyncio 后台任务 | MVP 不引入 Redis/Celery，先跑通 |
| 数据库 | 无 | 第一版不持久化，Job 存内存，TTL 30 分钟 |
| 测试 | pytest + Vitest + React Testing Library + Playwright | 留到测试 checkpoint；先写接口契约和一条 E2E |

第一版**不引入 hello_agents 框架**。旧项目的单例历史、MCP 重连、流式解析问题都来自这一层；MVP 只需要“一个 LLM + 一个工具”，直接用薄服务编排更简单。以后要多 Agent 再单独引入。

## 2. 系统架构

```text
React SPA
  /                 输入页
  /trips/:jobId     生成中 / 结果页（同一页面按 job 状态切换）
    MapView         候选景点 + 规划景点 + 按天 Polyline
    CandidateList   候选景点卡片
    Itinerary       每日行程 + 门票 + 预算
  services/api.ts   POST /api/trips, GET /api/trips/{id}

        │  POST /api/trips {city, days}
        ▼
FastAPI
  JobStore（内存，TTL 30 分钟）
  POST /api/trips         创建 job，立即返回 job_id
  GET  /api/trips/{id}    返回状态、进度、候选景点、计划、错误
  POST /api/trips/{id}/retry  规划失败时用已有候选取景重新规划
  GET  /api/health

  后台任务 runner：
    1. searching:  AMap Web 服务 POI 搜索 -> candidates
    2. planning:   AsyncOpenAI 生成行程 JSON -> Pydantic 校验
    3. done / failed
```

## 3. 长任务流程

1. 前端提交表单，`POST /api/trips` 立即返回 `job_id`，不等待 LLM。
2. 后端创建 job，状态 `queued`，启动后台任务。
3. `searching`：调用高德 POI，拿到候选景点后立即更新 job；前端轮询就能先看到地图标记和卡片。
4. `planning`：把候选景点和天数交给 LLM，要求返回 JSON；后端用 Pydantic 校验。
5. `done`：返回完整计划；`failed`：返回错误码和原因，候选景点保留。
6. 前端每 1 秒轮询一次；单次请求超时 10 秒；整体最多等 5 分钟。
7. 规划失败时，前端显示“景点已搜到但规划失败”，调用 `/retry` 用已有候选重新规划，不重新搜索。

## 4. 数据模型

```python
from typing import Literal
from pydantic import BaseModel, Field

Reservation = Literal["recommended", "not_required", "unknown"]

class Attraction(BaseModel):
    poi_id: str
    name: str
    address: str
    lng: float
    lat: float
    ticket_price: int | None = None       # 参考价，不是官方票价
    reservation: Reservation = "unknown"  # 建议值，不是事实
    duration_minutes: int
    highlight: str | None = None

class Meal(BaseModel):
    type: Literal["breakfast", "lunch", "dinner"]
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

class Job(BaseModel):
    id: str
    user_id: str
    status: Literal["queued", "searching", "planning", "done", "failed"]
    progress: int
    candidates: list[Attraction] = Field(default_factory=list)
    plan: TripPlan | None = None
    error: ErrorInfo | None = None
```

说明：

- `ticket_price` 由 LLM 参考生成，UI 标注“参考门票”；高德 POI 不一定提供票价。
- `reservation` 是建议值，UI 显示“建议预约/无需预约/未知”。
- 不做 fallback 计划。校验失败就 `failed`，前端给重试，不生成假数据。

## 5. API 契约

### POST /api/trips

请求头：`X-User-Id: <uuid>`

```json
{ "city": "北京", "days": 2 }
```

响应：

```json
{ "job_id": "uuid", "status": "queued" }
```

### GET /api/trips/{job_id}

```json
{
  "job_id": "uuid",
  "status": "planning",
  "progress": 70,
  "candidates": [],
  "plan": null,
  "error": null
}
```

`status`：`queued | searching | planning | done | failed`。

### POST /api/trips/{job_id}/retry

只在 `failed` 且 `candidates` 非空时可用；用已有候选重新调用 LLM，不重新搜索。

### GET /api/health

```json
{ "status": "ok" }
```

错误统一为：

```json
{ "code": "PLAN_FAILED", "message": "行程生成失败，请重试" }
```

## 6. 模块边界

```text
backend/
  app/
    main.py             FastAPI 入口、CORS、路由注册
    config.py           Settings + .env 加载
    models/schemas.py   Pydantic 模型
    api/trips.py        POST/GET/retry 路由
    services/amap.py    高德 POI 搜索，返回 Attraction 候选
    services/llm.py     AsyncOpenAI 封装，JSON 输出 + 校验
    services/planner.py 编排 searching -> planning -> done/failed
    jobs/store.py       内存 JobStore + TTL
    jobs/runner.py      后台任务入口
frontend/
  src/
    main.tsx
    App.tsx
    pages/HomePage.tsx
    pages/TripPage.tsx
    components/MapView.tsx
    components/CandidateList.tsx
    components/Itinerary.tsx
    components/BudgetPanel.tsx
    hooks/useTripJob.ts
    services/api.ts
    types.ts
    theme.ts
docs/
  PRD.md
  architecture.md
prototype/
  lowfi.html
  lowfi-v0.2.html
```

## 7. 旧项目教训 -> 新架构约束

| 旧问题 | 新约束 |
|---|---|
| 前端 120 秒超时，后端 5 分钟 | POST 立即返回 job_id；前端轮询；单次请求 10 秒，整体 5 分钟 |
| 单例 Agent 的 `_history` 累积 | 每个 job 独立，无对话历史；不使用单例 Agent |
| 流式 `think()` 空 choices 崩溃 | MVP 用非流式 JSON 规划；以后流式必须判空 |
| MCP 每次重连、pydantic 冲突 | 不用 MCP/uvx，直接调用高德 Web 服务 HTTP API |
| 备用计划掩盖真实失败 | 不做 fallback；失败返回错误码，前端显示失败状态 |
| `.env` 依赖上层目录 | 前后端各自 `.env`，`.env.example` 只留键名 |
| 模型 132 秒 / 超时 | 选更快的模型或拆分生成；60/120 秒目标用真实 API 验证 |
| 字段口径不清 | 门票/预约明确标注为参考/建议 |

## 8. 配置

后端 `.env`：

```bash
LLM_MODEL_ID=
LLM_API_KEY=
LLM_BASE_URL=
LLM_TIMEOUT=180
AMAP_API_KEY=
CORS_ORIGINS=http://localhost:5173
JOB_TTL_MINUTES=30
```

前端 `.env`：

```bash
VITE_API_BASE_URL=http://localhost:8000
VITE_AMAP_WEB_JS_KEY=
# 如果高德 JS Key 要求安全密钥，再补：
# VITE_AMAP_SECURITY_CODE=
```

注意：高德“Web 服务 Key”和“Web 端 JS API Key”是两种 Key。后端 POI 用 `AMAP_API_KEY`，前端地图用 `VITE_AMAP_WEB_JS_KEY`。

## 9. 风险与前置条件

- 高德 JS Key 是否需要安全密钥，需要在工程初始化时验证；旧前端只传了 key，没有 security code。
- 60 秒 / 120 秒目标取决于模型速度；架构阶段先用真实 API 做一次时延验证。
- 进程内 JobStore 只适合单 worker；MVP 用 `uvicorn --workers 1`，不处理多实例共享。
- LLM 返回 JSON 可能不稳定；Pydantic 校验失败直接 `failed`，不做自动修补/fallback。
- 门票和预约是参考值，UI 必须标注，不当作事实。

## 10. 下一步

1. **Checkpoint 3.5：UI 风格 + 组件约定**（一页）：布局网格、颜色 token、字体层级、AntD 主题、按钮/卡片/状态样式。
2. **Checkpoint 4：API 契约 + 数据模型 + 文件结构 + Git v2 分支**：把本文件第 4-6 节固化成 OpenAPI/类型定义，创建 `v2` 分支并提交 PRD、原型、架构文档。
