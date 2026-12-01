# 部署与运行手册：Docker Compose

- 日期：2026-11-30
- 适用版本：0.5.3
- 目标：用 Docker Compose 启动前端和后端，所有方案数据仍保存在用户浏览器

本机面试演示请使用 [demo-runbook.md](demo-runbook.md) 和 `scripts/start-demo.sh`，不要让面试依赖公网部署。

## 1. 拓扑

```text
浏览器 → frontend:80 (Nginx)
           ├─ /       静态文件 / SPA fallback
           └─ /api/*  → backend:8000
```

- 只映射前端端口，默认 `http://localhost:8080`
- 后端只在 Compose 内部网络访问
- 后端单 worker；JobStore 在内存中

## 2. 前置条件

- Docker Desktop 或 Docker Engine + Compose v2
- 可访问 LLM 端点和高德 API
- 已在高德控制台配置 Web 服务 Key、Web 端 JS Key、安全密钥

## 3. 准备环境变量

### 3.1 后端密钥

```bash
cd trip-planner-v2
cp backend/.env.example backend/.env
```

编辑 `backend/.env`：

```dotenv
LLM_MODEL_ID=
LLM_API_KEY=
LLM_BASE_URL=
LLM_TIMEOUT=600
AMAP_API_KEY=
CORS_ORIGINS=http://localhost:8080
JOB_TTL_MINUTES=30
```

- `AMAP_API_KEY` 是 Web 服务 Key，用于景点/酒店/餐厅搜索、天气和静态地图
- `LLM_*` 只存在后端

### 3.2 Compose 与前端构建变量

```bash
cp .env.example .env
```

编辑根 `.env`：

```dotenv
APP_PORT=8080
IMAGE_TAG=0.5.3
CORS_ORIGINS=http://localhost:8080
PYTHON_IMAGE=python:3.11-slim
NODE_IMAGE=node:22-alpine
NGINX_IMAGE=nginx:1.27-alpine
VITE_API_BASE_URL=/api
VITE_AMAP_WEB_JS_KEY=
VITE_AMAP_SECURITY_CODE=
```

- `VITE_AMAP_WEB_JS_KEY` 是 Web 端 JS Key
- `VITE_AMAP_SECURITY_CODE` 是安全密钥
- 这两个值会进入前端 JS bundle，属于公开信息；请在 AMap 控制台限制域名
- 修改前端 Key 后必须重新 build
- Docker Hub 不可达时，把三个 `*_IMAGE` 改成镜像站地址，例如 `docker.m.daocloud.io/library/python:3.11-slim`

## 4. 启动

```bash
docker compose config
IMAGE_TAG=0.5.3 docker compose up -d --build
```

- `docker compose config` 不启动容器，只检查变量和配置
- 首次构建会下载 Python、Node、Nginx 基础镜像
- 前端会等待后端 healthcheck 通过后启动

打开：

```text
http://localhost:8080
```

## 5. 健康检查

```bash
docker compose ps
curl http://localhost:8080/api/health
```

期望：

```json
{"status":"ok"}
```

后端容器内部健康检查：

```bash
docker compose exec backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/health').read())"
```

## 6. 日志

```bash
docker compose logs -f backend
docker compose logs -f frontend
```

后端业务日志为单行 JSON，包含：

- `job_id`
- `stage`
- `duration_ms`
- `status`
- `error_code`

## 7. 停止与重启

```bash
docker compose stop
docker compose start
docker compose down
```

- `stop` 保留容器
- `down` 删除容器和网络，不删除代码
- 重启后 JobStore 内存任务丢失；浏览器中的方案不受影响

## 8. 更新版本

```bash
git pull
IMAGE_TAG=0.5.4 docker compose up -d --build
```

- 每次发布使用新的 `IMAGE_TAG`
- 前端构建参数变化时必须重新 build

## 9. 回滚

镜像按 `IMAGE_TAG` 保存。回滚到上一版本：

```bash
IMAGE_TAG=0.5.3 docker compose up -d
```

如果本地没有上一版镜像：

```bash
git checkout <上一版 commit 或 tag>
IMAGE_TAG=<上一版> docker compose up -d --build
```

回滚后检查：

```bash
curl http://localhost:8080/api/health
docker compose ps
```

## 10. 数据说明

- 方案存在浏览器 IndexedDB，不存服务器
- 不同 origin（端口）数据不共享：`localhost:5173` 和 `localhost:8080` 是两个独立存储
- 清缓存、换浏览器、无痕窗口关闭会丢失方案
- 换设备不会同步方案

## 11. 常见错误

| 现象 | 原因 | 处理 |
|---|---|---|
| `backend/.env` 不存在 | Compose 需要 env_file | 按第 3.1 节创建 |
| 前端构建报 `VITE_AMAP_WEB_JS_KEY` 缺失 | 根 `.env` 未填写 | 填写 JS Key 后重新 build |
| 页面打开但地图空白 | JS Key/安全密钥错误或域名限制 | 检查两个值，重新 build |
| 8080 被占用 | 本机已有服务 | 修改根 `.env` 的 `APP_PORT` |
| `/api/health` 502 | 后端未健康 | `docker compose logs backend` |
| 方案列表为空 | 换了端口/浏览器或清了缓存 | 使用同一 origin，重新生成 |
| 规划失败 | LLM/高德 Key、额度或网络 | 看后端 JSON 日志的 error_code |
| 静态地图失败 | Web 服务 Key 无静态地图权限/额度 | 检查 `AMAP_API_KEY` |
| 构建时连不上 Docker Hub | 网络无法访问 registry-1.docker.io | 把根 `.env` 的三个 `*_IMAGE` 改成可用镜像站 |

## 12. 安全

- 不提交任何真实 `.env`
- 后端 `AMAP_API_KEY` 不进入前端
- 前端 JS Key 和安全密钥会进入 bundle，按域名限制
- Docker 镜像不包含 `backend/.env`
- 前端容器以 Nginx 默认方式运行；后端容器使用非 root 用户
- 不在反向代理层缓存 `/api/` 响应
