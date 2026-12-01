# 架构增量 0.5.2：质量、故障与可观测性

- 日期：2026-11-30
- 状态：已确认（2026-11-30）
- 基线：0.5.1
- 目标：补齐地图 E2E、真实故障验证、结构化日志和前端按需加载

## 1. 范围

对应 PRD-0.5 的 0.5.2：

- Playwright 覆盖地图添加、移除、Day 聚焦和最后一个景点保护
- 真实验证高德超时、高德限流、LLM 非法 JSON
- 后端结构化日志：job_id、阶段、耗时、状态、错误码
- 前端路由和地图按需加载
- 保持现有测试全部通过

不做：新的用户功能、生产故障开关、外部监控平台、移动端。

## 2. 地图 E2E

### 2.1 策略

使用真实高德 JS API，而不是在产品代码里加入测试地图分支：

- Playwright 测试不调用现有 `blockMap`
- 允许 `webapi.amap.com` 和地图瓦片完整加载，保证 map complete 后 `setFitView` 生效
- 使用前端 `.env` 中的 `VITE_AMAP_WEB_JS_KEY` 和 `VITE_AMAP_SECURITY_CODE`
- E2E 依赖本机 `.env`；缺少 Key 时测试直接失败并说明原因，不跳过、不伪造地图

理由：

- 现有 MapView 已经有真实标记和点击处理
- 产品代码不引入测试专用渲染分支
- 瓦片被拦截不影响 DOM 标记和点击，测试更快

### 2.2 覆盖用例

新增 E2E 用例：

1. 生成方案并进入 `/plans/{id}`
2. 等待 `.map-marker.candidate` 和 `.map-marker.planned` 出现
3. 点击一个候选标记 → 选中卡片 → “加入行程”
   - 断言规划景点数量增加，地图出现新的 planned 标记
4. 点击一个 planned 标记 → “从行程移除”
   - 断言数量减少，候选标记恢复
5. 点击 Day 1/Day 2
   - 断言对应 `.day-block` 获得 active 状态
6. Day 2 只剩一个景点时，点击其 planned 标记
   - 移除被阻止，出现“每天至少保留 1 个景点”，数量不变

现有 E2E 已覆盖 Day 聚焦和行内移除按钮禁用，新用例补地图标记点击路径。

## 3. 故障注入

0.5.2 不引入生产环境故障开关。用真实服务代码 + 网络边界替身验证：

### 3.1 高德超时

- monkeypatch `app.services.amap.httpx.AsyncClient`
- 请求时抛 `httpx.ReadTimeout`
- 期望 `AmapError("高德请求失败: ...")`
- planner 将任务置为 `SEARCH_FAILED`

### 3.2 高德限流

- fake 响应 JSON：`{"status":"0","info":"CUQPS_HAS_EXCEEDED_THE_LIMIT"}`
- 期望 `AmapError` 包含限流信息
- planner 将任务置为 `SEARCH_FAILED`

### 3.3 LLM 非法 JSON

- fake `AsyncOpenAI` 客户端返回 `content="这不是 JSON"`
- 走真实 `plan_trip`、`_extract_json` 和 Pydantic 校验
- 期望 `LlmError`，planner 将任务置为 `PLAN_FAILED`
- 已有候选和天气保留

### 3.4 天气失败

- 继续使用现有天气测试：失败只写提示，不阻塞规划

### 3.5 E2E 失败路径

现有 E2E 已覆盖：
- 任务失败显示错误
- 重新生成后恢复
- 导出静态地图失败显示错误

0.5.2 不增加生产故障注入环境变量。

## 4. 可观测性

### 4.1 结构化日志

新增 `backend/app/logging_config.py`：

- `JsonFormatter` 输出单行 JSON
- `configure_logging()` 在 `main.py` 启动时配置根 logger
- `log_event(logger, message, **fields)` 通过 `extra` 带字段

字段：

```json
{
  "ts": "2026-11-30T15:00:00+00:00",
  "level": "INFO",
  "logger": "app.services.planner",
  "message": "stage",
  "job_id": "8b60...",
  "stage": "search_attractions",
  "duration_ms": 182,
  "status": "ok"
}
```

失败时增加 `error_code`，不记录 Key、prompt、方案全文。

### 4.2 阶段耗时

`planner.py` 增加计时 helper：

- `search_attractions`
- `search_hotels`
- `search_restaurants`
- `weather`
- `planning`
- `job_done` 总耗时

规则：

- 成功：`status="ok"`，记录 `duration_ms`
- 失败：`status="failed"`，记录 `duration_ms` 和 `error_code`
- 天气失败不中断，记录 `status="degraded"`（有 note 时）
- `retry_job` 记录 `planning` 和总耗时
- 每个阶段都带 `job_id`

### 4.3 健康检查

保留 `GET /api/health`，不新增监控系统。

### 4.4 测试

- `JsonFormatter` 输出可解析 JSON，字段正确
- 一次成功任务产生包含各阶段和 `job_id` 的日志记录
- 失败任务日志包含 `error_code`
- 日志不含 API Key

## 5. 前端按需加载

### 5.1 路由懒加载

`App.tsx`：

```tsx
const HomePage = lazy(() => import('./pages/HomePage'));
const PlansPage = lazy(() => import('./pages/PlansPage'));
const PlanPage = lazy(() => import('./pages/PlanPage'));
const TripPage = lazy(() => import('./pages/TripPage'));
```

- `Suspense` fallback 使用简单骨架，不引入新依赖
- `AppLayout`、`AppHeader` 保持同步加载

### 5.2 地图懒加载

`PlanPage` 和 `TripPage`：

```tsx
const MapView = lazy(() => import('../components/MapView'));
```

- 地图和 `@amap/amap-jsapi-loader` 进入独立 chunk
- 方案列表、表单首屏不加载地图依赖
- MapView 加载中显示现有 `.map-placeholder`

### 5.3 Vite 分包

`vite.config.ts` 只把 `@amap` 固定为 `amap` chunk，其余交给 Rollup 自动拆分：

- 尝试过 react/antd/vendor 手动分组，会产生 circular chunk，已回退
- 路由懒加载后，共享依赖自动进入共享 chunk

实测：

- 入口 `index`：18.03KB
- `MapView`：6.13KB，`amap`：4.98KB
- `HomePage`：228.14KB
- 最大共享 chunk：465.81KB
- 构建无超过 500KB 的警告，地图不在首屏主入口

## 6. 测试 delta

后端：

- 高德超时、限流
- LLM 非法 JSON
- 日志 JSON 字段
- 阶段日志和 job_id

前端：

- 现有 Vitest 全过
- 路由懒加载后页面组件测试保持可用

E2E：

- 现有 4 条通过
- 新增地图添加、移除、Day 聚焦、最后景点保护
- 导出下载和失败用例保持

构建：

- 输出各 chunk 大小
- 主入口 <500KB 或给出明确拆分结论

## 7. 风险

- 真实地图 E2E 依赖网络和本地 `.env`；Key 缺失时测试失败
- 拦截瓦片可能影响地图视觉，但不影响 DOM 标记点击；测试只断言交互状态
- `manualChunks` 可能引入循环依赖警告；以构建结果为准调整分组
- Ant Design vendor 可能超过 500KB；0.5.2 不强行拆组件级 chunk
- 根 logger 配置需避免重复输出；uvicorn 自己的 logger 保持独立
- 日志字段不能包含 Key、prompt 或方案全文

## 8. 实施顺序

1. 日志配置、planner 阶段计时和测试
2. 高德超时/限流和 LLM 非法 JSON 测试
3. 路由和地图懒加载、Vite 分包
4. 地图 E2E 添加/移除/保护
5. 全量测试、构建、真实检查

## 9. 确认

已确认（2026-11-30）。实现中补充：MapView 的标记点击改为 DOM 事件绑定并支持键盘，`setFitView` 改为立即执行，保证真实地图和 E2E 都能稳定聚焦；manualChunks 只固定 amap，避免循环 chunk。
