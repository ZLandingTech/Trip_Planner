# 验收记录 0.5.2：质量与故障

- 版本：0.5.0（未提交）
- 日期：2026-11-30
- 验收人：客户（已确认）
- 环境：macOS / Python 3.11.15 / Node 26.4.0

## 1. 验收范围

PRD-0.5 的 0.5.2：

- 地图 E2E：添加、移除、Day 聚焦、最后一个景点保护
- 故障注入：高德超时、高德限流、LLM 非法 JSON
- 后端结构化日志：job_id、阶段、耗时、状态、错误码
- 前端路由和地图按需加载
- 现有测试保持通过

## 2. 验收结果

| 验收标准 | 结果 | 证据 |
|---|---|---|
| 地图添加候选景点 | 通过 | 真实高德地图 E2E，planned 3 → 4 |
| 地图移除规划景点 | 通过 | planned 4 → 3，候选恢复 |
| Day 聚焦 | 通过 | 点击 Day 2，列表 active |
| 最后一个景点保护 | 通过 | 地图移除被阻止，提示“每天至少保留 1 个景点” |
| 高德超时 | 通过 | 网络替身抛 `ReadTimeout`，映射 `SEARCH_FAILED` |
| 高德限流 | 通过 | `CUQPS_HAS_EXCEEDED_THE_LIMIT` 映射 `SEARCH_FAILED` |
| LLM 非法 JSON | 通过 | 真实 `plan_trip` + `_extract_json`，映射 `PLAN_FAILED` |
| 结构化日志字段 | 通过 | JSON 含 job_id、stage、duration_ms、status、error_code |
| 阶段耗时 | 通过 | 景点/酒店/餐厅/天气/planning/job 均有记录 |
| 失败日志 | 通过 | 失败阶段和 job 记录对应错误码 |
| 路由按需加载 | 通过 | 入口 18.03KB；页面独立 chunk |
| 地图按需加载 | 通过 | MapView 6.13KB、amap 4.98KB，独立于入口 |
| 构建大小 | 通过 | 最大共享 chunk 465.81KB，无超过 500KB 警告 |
| 现有测试 | 通过 | 后端 41、前端 34、E2E 5 |

真实日志样例：

```json
{"ts":"2026-11-30T08:32:56.448400+00:00","level":"INFO","logger":"app.services.planner","message":"job_done","job_id":"56689680-3b7a-47fa-a49a-12084a513c75","stage":"job","duration_ms":1,"status":"done"}
```

## 3. 地图稳定性修复

- `setFitView` 从动画改为立即执行，避免 headless 或地图加载时序下标记跑出视口
- 自定义标记从 AMap marker click 改为 DOM click + 键盘 Enter/Space，增加焦点环
- 地图 E2E 使用真实高德 JS API 和本地 `.env` 的 Key/安全密钥

## 4. 风险与限制

- 地图 E2E 依赖网络和本地 `.env`；缺少 Key 时测试直接失败
- 地图 E2E 本次 5 条共约 12.7 秒
- 最大共享 chunk 465.81KB，接近 500KB，后续新增依赖需要重新检查
- 路由懒加载会增加一次异步 chunk 加载，弱网下短暂显示“加载中”
- 故障注入使用网络替身，不是实际断开外网；不引入生产故障开关
- 0.5.3 Docker 发布准备尚未开始
- 0.3 至 0.5.2 的改动仍在工作区，尚未提交

## 5. 验收结论

0.5.2 地图 E2E、故障注入、结构化日志和按需加载均通过，构建不再有超过 500KB 的警告。

客户确认：已确认（2026-11-30）。地图 E2E 的 Key/网络依赖、chunk 接近 500KB、故障注入使用网络替身，记录为已知风险。
