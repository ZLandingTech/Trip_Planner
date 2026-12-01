# 测试与验收记录 0.5.2：质量与故障

- 日期：2026-11-30
- 版本：0.5.0
- 环境：macOS / Python 3.11.15 / Node 26.4.0

## 1. 自动化测试

### 后端

```bash
cd trip-planner-v2/backend
.venv/bin/python -m pytest -q
```

结果：`41 passed`。

新增覆盖：

- 高德请求超时 → `AmapError`
- 高德限流 `CUQPS_HAS_EXCEEDED_THE_LIMIT` → `AmapError`
- LLM 返回非法 JSON → `LlmError`，走真实 `plan_trip` 和 JSON 校验
- JSON 日志格式包含 `job_id`、`stage`、`duration_ms`、`status`、`error_code`
- 成功任务记录 searching 各阶段、weather、planning 和 job 总耗时
- 失败任务记录 `SEARCH_FAILED` 和 job 阶段

### 前端

```bash
cd trip-planner-v2/frontend
npm test
```

结果：`8 files, 34 tests passed`。

### E2E

```bash
npm run test:e2e
```

结果：`5 passed`。

新增地图用例：

- 使用真实高德 JS API，加载完整地图
- 点击候选“外滩”加入行程，planned 3 → 4
- 从地图移除一个计划景点，planned 4 → 3
- 点击 Day 2，列表获得 active 状态
- Day 2 只剩一个景点时从地图移除，被阻止并提示“每天至少保留 1 个景点”

地图用例依赖前端 `.env` 的高德 Key 和安全密钥。

### 构建

`npm run build` 通过，无超过 500KB 的 chunk 警告。

- 入口 `index`：18.03KB
- `MapView`：6.13KB
- `amap`：4.98KB
- `HomePage`：228.14KB
- 最大共享 chunk：465.81KB

## 2. 可观测性

`backend/app/logging_config.py`：

- 根 logger 使用 JSON formatter
- 字段：`ts`、`level`、`logger`、`message`、`job_id`、`stage`、`duration_ms`、`status`、`error_code`
- `planner.py` 记录 `search_attractions`、`search_hotels`、`search_restaurants`、`weather`、`planning`、`job_done`
- 失败时记录 `stage_failed` 和 `job_failed`
- 天气有缺失提示时记为 `degraded`
- 不记录 Key、prompt 或方案全文

## 3. 地图稳定性修复

真实地图 E2E 暴露出两个问题，已修复：

- `setFitView(..., false, ...)` 在 headless/瓦片加载场景下不会立即生效，改为 `true`，标记能正确落在视口内
- 自定义标记原先依赖 AMap marker 的 click 事件，改为 DOM click + 键盘 Enter/Space 绑定，标记可稳定点击并有焦点环

## 4. 风险

- 地图 E2E 依赖网络和本地 `.env`；缺少 Key 会失败
- 真实地图加载会增加 E2E 时间，但本次 5 条用例约 12.7 秒
- 最大共享 chunk 465.81KB 接近 500KB，后续新增依赖需要重新检查
- 路由懒加载后首屏需要一次异步 chunk 加载，弱网下会短暂显示“加载中”
- 故障注入使用网络替身，不引入生产故障开关
- 0.5.3 Docker 发布准备尚未开始

## 5. 结论

0.5.2 地图 E2E、故障注入、结构化日志和前端按需加载完成；测试与构建通过。

验收结果：已通过（2026-11-30）。
