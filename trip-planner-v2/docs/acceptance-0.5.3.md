# 验收记录 0.5.3：Docker 发布准备

- 版本：0.5.3（未提交）
- 日期：2026-11-30
- 验收人：客户（已确认）
- 环境：macOS / Docker 29.9.3 / Docker Compose v5.7.0

## 1. 验收范围

PRD-0.5 的 0.5.3：

- Docker Compose 一键启动前后端
- 前端 Nginx 提供静态文件并代理 `/api`
- 后端密钥与前端构建 Key 分开
- 启动、健康检查、日志、停止/重启、回滚 runbook
- 1.0.0 发布清单

## 2. 验收结果

| 验收标准 | 结果 | 证据 |
|---|---|---|
| `docker compose config` | 通过 | 配置检查无错误 |
| 镜像构建 | 通过 | `trip-planner-backend:0.5.3`、`trip-planner-frontend:0.5.3` |
| 容器健康 | 通过 | backend、frontend 均 healthy |
| `/api/health` 经 Nginx 代理 | 通过 | `http://localhost:8080/api/health` 返回 200 |
| 前端首页 | 通过 | `/` 返回 SPA HTML |
| SPA 路由回退 | 通过 | `/plans/demo` 返回 index |
| 真实任务 | 通过 | 1 天任务 75.3 秒完成，预算 403，0 晚无酒店 |
| 方案自动保存 | 通过 | Docker 前端 `/trips/{job}` → `/plans/{job}` |
| 导出图片 | 通过 | `/api/map-snapshot` 200，planImage chunk 加载，无错误 |
| 镜像不含 `.env` | 通过 | backend `/app/.env`、frontend html 目录均无 `.env` |
| 后端非 root | 通过 | 容器 `uid=10001(appuser)` |
| 后端密钥不进入前端 | 通过 | 前端 bundle 未检出 `AMAP_API_KEY`、`LLM_API_KEY` |
| 停止/重启 | 通过 | `docker compose stop` → `start`，健康检查恢复 |
| 镜像标签回滚 | 通过 | `0.5.2` 标签启动成功，切回 `0.5.3` 正常 |
| 部署 runbook | 通过 | `docs/deployment.md` 步骤可执行 |
| 1.0 清单 | 部分完成 | Docker/测试/密钥项完成；AMap 域名限制、1.0 验收、版本 tag 待完成 |

## 3. 环境与密钥

- 根 `.env`：端口、镜像标签、基础镜像、前端构建 Key
- `backend/.env`：LLM、高德 Web 服务 Key、Job TTL
- 真实 `.env` 均被 `.gitignore` 忽略
- 后端 `AMAP_API_KEY` 只存在后端环境
- 前端 JS Key/安全密钥构建时进入 bundle，属于公开信息
- 本机 Docker Hub 不可达，使用根 `.env` 的 `*_IMAGE` 镜像站参数完成构建

## 4. 运行说明

- 访问地址：`http://localhost:8080`
- 后端不映射宿主端口
- 方案存浏览器 IndexedDB，换端口/浏览器/清缓存会丢失
- JobStore 单实例，容器重启丢任务，方案不受影响
- 日志：`docker compose logs -f backend`

## 5. 风险与待办

- 基础镜像默认 Docker Hub；受限网络需改 `PYTHON_IMAGE`、`NODE_IMAGE`、`NGINX_IMAGE`
- 前端 Key 修改后必须重新 build
- AMap 控制台域名限制尚未人工确认
- 1.0.0 版本号、tag 和最终客户验收尚未执行
- 最大共享 chunk 465.81KB，仍接近 500KB
- 规划耗时：Docker 1 天真实任务 75.3 秒；3 天仍为 240–331 秒
- 0.3 至 0.5.3 的改动仍在工作区，尚未提交

## 6. 验收结论

0.5.3 Docker 发布准备通过：镜像、Compose、代理、真实任务、方案保存、导出、密钥隔离、重启和镜像标签回滚均验证成功。

客户确认：已确认（2026-11-30）。Docker Hub 镜像依赖、前端 Key 需重新构建、JobStore 单实例和 AMap 域名限制，记录为已知风险。
