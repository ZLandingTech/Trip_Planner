# API 契约 v0.1：AI 旅行规划助手

- 日期：2026-11-29
- 阶段：Checkpoint 4
- 约定：JSON 字段使用 snake_case；所有时间使用 ISO 8601；错误统一为 `{code, message}`

## 1. 通用约定

- Base URL：`http://localhost:8000/api`
- 请求头：
  - `Content-Type: application/json`
  - `X-User-Id: <uuid>`：匿名用户 ID，前端首次访问生成并存入 localStorage
- 响应编码：UTF-8
- 认证：MVP 不做登录，`X-User-Id` 只用于区分会话

## 2. 接口

### POST /api/trips

创建一次旅行规划任务，立即返回 `job_id`，不等待 LLM。

请求：

```json
{
  "city": "北京",
  "days": 2
}
```

响应 `202 Accepted`：

```json
{
  "job_id": "8f3c2a1e-4b7d-4f0a-9c2e-1d5a6b7c8d9e",
  "status": "queued"
}
```

校验规则：

- `city`：非空字符串，1–30 字符
- `days`：整数，1–30

### GET /api/trips/{job_id}

轮询任务状态。前端每 1 秒调用一次，单次请求超时 10 秒，整体最多 5 分钟。

响应 `200 OK`：

```json
{
  "job_id": "8f3c2a1e-4b7d-4f0a-9c2e-1d5a6b7c8d9e",
  "status": "planning",
  "progress": 70,
  "candidates": [
    {
      "poi_id": "B000A8UIN8",
      "name": "故宫博物院",
      "address": "景山前街4号",
      "lng": 116.397026,
      "lat": 39.918058,
      "ticket_price": 60,
      "reservation": "recommended",
      "duration_minutes": 180,
      "highlight": "中轴线"
    }
  ],
  "plan": null,
  "error": null
}
```

`status` 取值与 `progress`：

| status | progress | 含义 |
|---|---:|---|
| `queued` | 0 | 已创建，等待执行 |
| `searching` | 30 | 正在搜索候选景点 |
| `planning` | 70 | 正在生成行程 |
| `done` | 100 | 完成，`plan` 有值 |
| `failed` | 当前步 | 失败，`error` 有值，`candidates` 保留 |

### POST /api/trips/{job_id}/retry

规划失败时，用已有候选景点重新规划，不重新搜索。

- 仅当 `status == "failed"` 且 `candidates` 非空时可用
- 否则返回 `409 RETRY_NOT_ALLOWED`

响应 `202 Accepted`：

```json
{ "job_id": "...", "status": "planning" }
```

### GET /api/health

```json
{ "status": "ok" }
```

## 3. 数据结构

```ts
type Reservation = 'recommended' | 'not_required' | 'unknown';
type JobStatus = 'queued' | 'searching' | 'planning' | 'done' | 'failed';

interface Attraction {
  poi_id: string;
  name: string;
  address: string;
  lng: number;
  lat: number;
  ticket_price: number | null;
  reservation: Reservation;
  duration_minutes: number;
  highlight: string | null;
}

interface Meal {
  type: 'breakfast' | 'lunch' | 'dinner';
  name: string;
  cost: number;
}

interface Budget {
  tickets: number;
  meals: number;
  transport: number;
  total: number;
}

interface DayPlan {
  date: string;
  day_index: number;
  attractions: Attraction[];
  meals: Meal[];
  budget: Budget;
}

interface TripPlan {
  city: string;
  days: number;
  day_plans: DayPlan[];
  total_budget: Budget;
}

interface ErrorInfo {
  code: string;
  message: string;
}

interface JobResponse {
  job_id: string;
  status: JobStatus;
  progress: number;
  candidates: Attraction[];
  plan: TripPlan | null;
  error: ErrorInfo | null;
}
```

字段说明：

- `ticket_price`：参考价，可为 `null`；UI 标注“参考门票”
- `reservation`：建议值，不当作事实；UI 显示“建议预约/无需预约/未知”
- `highlight`：可为 `null`
- 候选景点与规划景点是同一类型；候选是搜索全集，规划是子集

## 4. 错误码

| code | HTTP | 场景 |
|---|---:|---|
| `VALIDATION_ERROR` | 422 | 城市为空、天数越界 |
| `SEARCH_FAILED` | 502 | 高德 POI 搜索失败 |
| `PLAN_FAILED` | 502 | LLM 调用失败或 JSON 校验失败 |
| `JOB_NOT_FOUND` | 404 | job_id 不存在或已过期 |
| `RETRY_NOT_ALLOWED` | 409 | 非失败状态或没有候选景点 |
| `INTERNAL_ERROR` | 500 | 未预期错误 |

错误响应：

```json
{
  "code": "PLAN_FAILED",
  "message": "行程生成失败，请重试"
}
```

## 5. 轮询与超时

- 前端 `GET` 轮询间隔：1000ms
- 单次请求 axios timeout：10s
- 整体超时：5 分钟；超时后展示“生成时间过长”，允许重试
- 收到 `done` 或 `failed` 停止轮询
- 失败后保留 `candidates`，前端可调用 `/retry`

## 6. 契约来源

- 后端 FastAPI 自动生成 OpenAPI：`/openapi.json`
- MVP 前端类型手动维护在 `frontend/src/types.ts`，与本文件保持一致
- 后续可引入 `openapi-typescript` 自动生成，不作为 MVP 必需项

## 7. 不在 API 范围内

- 添加/删除景点：按 PRD，在前端本地完成，不调用后端
- 用户登录、历史记录、支付：非 MVP
- 真实路线规划：第一版只返回经纬度，前端画简单连线
