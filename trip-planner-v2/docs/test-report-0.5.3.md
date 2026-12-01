# 测试与验收记录 0.5.3：Docker 发布准备

- 日期：2026-11-30
- 版本：0.5.3
- 环境：macOS / Docker 29.9.3 / Docker Compose v5.7.0

## 1. Compose 与镜像

```bash
docker compose config
IMAGE_TAG=0.5.3 docker compose build
IMAGE_TAG=0.5.3 docker compose up -d
```

结果：

- `docker compose config` 通过
- backend 镜像 `trip-planner-backend:0.5.3` 构建成功
- frontend 镜像 `trip-planner-frontend:0.5.3` 构建成功
- 两个容器均 healthy

本机 Docker Hub 不可达，使用根 `.env` 的 `PYTHON_IMAGE`、`NODE_IMAGE`、`NGINX_IMAGE` 指向 `docker.m.daocloud.io` 完成构建；默认配置仍指向 Docker Hub。

## 2. 运行验证

| 检查 | 结果 |
|---|---|
| `http://localhost:8080/api/health` | 200 `{"status":"ok"}` |
| 前端 `/` | 200，返回 SPA HTML |
| `/plans/demo` SPA fallback | 200，返回 index |
| `/api/map-snapshot` 经代理 | 200，约 183KB PNG |
| 真实 1 天任务 | done，75.3 秒 |
| 方案自动保存 | `/trips/{job}` → `/plans/{job}` 成功 |
| 导出图片 | `/api/map-snapshot` 200，planImage chunk 加载，无错误 |
| 后端日志 | JSON 含 job_id、planning 71146ms、job 73677ms |

## 3. 安全与镜像内容

- backend 镜像 `/app/.env` 不存在
- frontend 镜像 `/usr/share/nginx/html/.env` 不存在
- 后端容器以 `uid=10001(appuser)` 非 root 运行
- 前端 bundle 中未检出 `AMAP_API_KEY`、`LLM_API_KEY`
- 根 `.env`、`backend/.env`、`frontend/.env` 均不提交

## 4. 回滚

- 将当前镜像标记为 `0.5.2` 模拟上一版
- `IMAGE_TAG=0.5.2 docker compose up -d` 启动成功，health 200
- `IMAGE_TAG=0.5.3 docker compose up -d` 切回当前版本，health 200
- `docker compose stop` → `start` 后后端恢复 healthy
- 1.0 清单中除了 AMap 域名限制、最终验收和版本 tag，其余项已完成

## 5. 自动化与构建

- 后端 pytest：41 passed
- 前端 Vitest：34 passed
- Playwright E2E：5 passed
- 前端构建：入口 18.03KB，最大共享 chunk 465.81KB，无超过 500KB 警告

## 6. 风险

- 基础镜像通过 `*_IMAGE` 参数可切换镜像站；默认 Docker Hub 在受限网络不可用
- 前端 Key 在构建时写入 bundle，修改 Key 必须重新 build
- 后端单 worker JobStore，重启丢任务；方案在浏览器不受影响
- 根 `.env` 与 `backend/.env` 两个文件，部署时需要分别准备
- Nginx 静态资源缓存 1 天；文件名带 hash，风险低
- 1.0.0 版本号、最终客户验收和 tag 尚未执行

## 7. 结论

0.5.3 Docker Compose 发布准备完成：镜像构建、健康检查、真实任务、方案保存、导出、代理和镜像标签回滚均验证通过。

验收结果：已通过（2026-11-30）。
