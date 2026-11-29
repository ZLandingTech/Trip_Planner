# 测试与验收记录

- 日期：2026-11-29
- 阶段：Checkpoint 7 测试 + 验收
- 环境：macOS / Python 3.11.15 / Node 26.4.0

## 1. 自动化测试

### 后端

命令：

```bash
cd trip-planner-v2/backend
.venv/bin/python -m pytest -q
```

结果：`14 passed`。

覆盖：

- `/api/health`
- 缺少 `X-User-Id`、城市为空、天数越界 → `VALIDATION_ERROR`
- 创建任务返回 `job_id`，查询任务为 `queued`
- 不存在的任务 → `JOB_NOT_FOUND`
- 非失败状态重试 → `RETRY_NOT_ALLOWED`
- 规划成功：`searching → planning → done`
- 高德失败 → `SEARCH_FAILED`
- LLM 失败 → `PLAN_FAILED`，候选景点保留
- 失败后用已有候选重试
- LLM JSON 提取、未知 `poi_id` 校验、候选合并与预算计算

测试使用 FakeAmap / FakeLlm，不调用真实外部 API。

### 前端

命令：

```bash
cd trip-planner-v2/frontend
npm test
```

结果：`2 files, 7 tests passed`。

覆盖：

- `addAttractionToPlan`：新增景点、重算每日和总预算
- 重复景点不重复加入
- `removeAttractionFromPlan`：移除并重算
- `recalculatePlan`：汇总一致
- `Itinerary`：点击某一天触发 `onDayClick`
- `Itinerary`：当前天高亮
- `Itinerary`：门票、三餐正常渲染

### 前端 E2E

命令：

```bash
cd trip-planner-v2/frontend
npx playwright test
```

结果：`3 passed`（使用系统 Chrome）。

覆盖：

- 表单提交 → mock API 返回候选 → 结果页、总预算、Day 1 联动
- 规划失败 → 显示错误 → 重新生成 → 恢复
- 目标城市必填校验

说明：E2E 使用 mock API，屏蔽 AMap 网络，不依赖真实 LLM 和地图服务。

### 构建

```bash
cd trip-planner-v2/frontend
npm run build
```

结果：通过；仍有 Ant Design 造成的 914KB chunk 警告，MVP 接受。

## 2. 手工验收

真实任务：北京 2 天。

- 提交后约 2 秒出现 15 个候选景点
- 约 76 秒完成规划
- 结果页：地图、每日行程、参考门票、三餐、每日预算、总预算
- 地图：底图 POI 已隐藏，规划景点带名称标签，按天着色
- 点击 Day 1：地图缩放到当天景点，Day 1 区域高亮
- 点击候选标记：卡片出现并限制在地图边界内
- 添加景点：中山公园加入 Day 1，候选 9→8、规划 6→7，行程和预算更新
- 移除景点：从 Day 1 移除中山公园，候选 9、规划 6，行程和预算恢复

## 3. 未覆盖 / Backlog

- Playwright E2E 使用 mock API，未覆盖真实地图和真实 LLM；地图增删仍为手工验收
- 地图依赖有效的高德 Web 端 Key 和安全密钥
- 移动端布局不在 MVP
- 卡片随地图缩放改变大小、密集标签避让在 backlog
- 地图增删景点目前是手工验收，未自动化

## 4. 结论

- 自动化测试全部通过
- 真实链路和地图交互手工验收通过
- 进入验收 / 演示与复盘阶段
