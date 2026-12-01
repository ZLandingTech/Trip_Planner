# 架构增量 0.5.3：Docker 发布准备

- 日期：2026-11-30
- 状态：已确认（2026-11-30）
- 基线：0.5.2
- 目标：用 Docker Compose 一键启动前后端，提供环境变量、密钥、runbook 和 1.0 发布清单

## 1. 部署拓扑

```text
浏览器
  │ http://localhost:8080
  ▼
frontend 容器（Nginx）
  ├─ /            → dist 静态文件，SPA fallback
  └─ /api/*       → proxy → backend:8000
                              │
                              ▼
                        backend 容器（uvicorn）
                          ├─ /api/trips
                          ├─ /api/map-snapshot
                          └─ /api/health
```

- 只暴露前端端口（默认 8080）
- 后端只在 Compose 内网暴露 8000
- 浏览器请求 `/api` 与页面同源，不依赖跨域
- 仍然是单实例 JobStore；不对后端做多 worker/多副本

## 2. 文件

新增：

```text
trip-planner-v2/
  docker-compose.yml
  .env.example                 # Compose 插值：端口、镜像标签、前端构建参数
  backend/
    Dockerfile
    .dockerignore
  frontend/
    Dockerfile
    nginx.conf
    .dockerignore
  docs/
    deployment.md              # 运行手册
    release-checklist.md       # 1.0.0 发布清单
```

- 根 `.env` 不提交；`.env.example` 提交
- `backend/.env` 继续保存后端密钥，不提交
- `frontend/.env` 继续用于本地开发，不参与 Docker 构建

## 3. 后端镜像

`backend/Dockerfile`：

```dockerfile
ARG PYTHON_IMAGE=python:3.11-slim
FROM ${PYTHON_IMAGE}

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN adduser --system --uid 10001 appuser

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

USER appuser

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

- `.dockerignore` 排除 `.env`、`.venv`、`tests`、`__pycache__`、`.pytest_cache`
- 不把 `.env` 打进镜像；运行时由 Compose 注入
- `uvicorn` 单 worker，与内存 JobStore 一致

## 4. 前端镜像

`frontend/Dockerfile`：

```dockerfile
ARG NODE_IMAGE=node:22-alpine
ARG NGINX_IMAGE=nginx:1.27-alpine
FROM ${NODE_IMAGE} AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_API_BASE_URL=/api
ARG VITE_AMAP_WEB_JS_KEY
ARG VITE_AMAP_SECURITY_CODE

ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_AMAP_WEB_JS_KEY=$VITE_AMAP_WEB_JS_KEY \
    VITE_AMAP_SECURITY_CODE=$VITE_AMAP_SECURITY_CODE

RUN npm run build

FROM ${NGINX_IMAGE}

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
```

- `.dockerignore` 排除 `node_modules`、`dist`、`.env`、`test-results`、`playwright-report`、`e2e`
- `VITE_*` 是构建期变量；修改 Key 需要重新 build
- 前端 Key 会进入 JS bundle，属于公开可见信息；在 AMap 控制台限制域名
- 后端 `AMAP_API_KEY` 不进入前端

## 5. Nginx

`frontend/nginx.conf`：

```nginx
server {
    listen 80;
    server_name _;

    root /usr/share/nginx/html;
    index index.html;

    client_max_body_size 1m;

    location /api/ {
        proxy_pass http://backend:8000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 30s;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|svg|woff2?)$ {
        expires 1d;
        add_header Cache-Control "public";
        try_files $uri =404;
    }
}
```

- `/api/` 反向代理到后端
- 其他路径回退 `index.html`，支持 `/plans/{id}` 刷新
- 静态资源缓存 1 天
- 导出图片请求 `/api/map-snapshot` 走同一个代理

## 6. Compose

`docker-compose.yml`：

```yaml
services:
  backend:
    image: trip-planner-backend:${IMAGE_TAG:-latest}
    build:
      context: ./backend
      args:
        PYTHON_IMAGE: ${PYTHON_IMAGE:-python:3.11-slim}
    env_file:
      - ./backend/.env
    environment:
      CORS_ORIGINS: ${CORS_ORIGINS:-http://localhost:8080}
    expose:
      - "8000"
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - python
        - -c
        - "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s

  frontend:
    image: trip-planner-frontend:${IMAGE_TAG:-latest}
    build:
      context: ./frontend
      args:
        NODE_IMAGE: ${NODE_IMAGE:-node:22-alpine}
        NGINX_IMAGE: ${NGINX_IMAGE:-nginx:1.27-alpine}
        VITE_API_BASE_URL: ${VITE_API_BASE_URL:-/api}
        VITE_AMAP_WEB_JS_KEY: ${VITE_AMAP_WEB_JS_KEY:?请在根目录 .env 设置 VITE_AMAP_WEB_JS_KEY}
        VITE_AMAP_SECURITY_CODE: ${VITE_AMAP_SECURITY_CODE:-}
    ports:
      - "${APP_PORT:-8080}:80"
    depends_on:
      backend:
        condition: service_healthy
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1/"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s
```

- 前端等后端健康后启动
- 两个容器 `restart: unless-stopped`
- 后端不映射宿主端口
- 数据全在浏览器 IndexedDB，不需要卷
- `backend/.env` 缺失时 Compose 直接报错

## 7. 环境变量与密钥

根 `.env.example`：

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

`backend/.env.example` 继续提供：

```dotenv
LLM_MODEL_ID=
LLM_API_KEY=
LLM_BASE_URL=
LLM_TIMEOUT=600
AMAP_API_KEY=
CORS_ORIGINS=http://localhost:5173
JOB_TTL_MINUTES=30
HOST=0.0.0.0
PORT=8000
```

| 变量 | 位置 | 用途 | 是否进入前端 |
|---|---|---|---|
| `LLM_*` | `backend/.env` | 模型调用 | 否 |
| `AMAP_API_KEY` | `backend/.env` | 搜索、天气、静态地图 | 否 |
| `VITE_AMAP_WEB_JS_KEY` | 根 `.env` → 构建参数 | 浏览器地图 | 是，公开 |
| `VITE_AMAP_SECURITY_CODE` | 根 `.env` → 构建参数 | 浏览器地图安全密钥 | 是，公开 |
| `VITE_API_BASE_URL` | 根 `.env` → 构建参数 | 默认 `/api` | 是 |
| `PYTHON_IMAGE` / `NODE_IMAGE` / `NGINX_IMAGE` | 根 `.env` → 构建参数 | 基础镜像；Docker Hub 不可达时指向镜像站 | 否 |
| `CORS_ORIGINS` | Compose environment | 同源部署仍保留 | 否 |
| `APP_PORT` | 根 `.env` | 宿主端口 | 否 |
| `IMAGE_TAG` | 根 `.env` | 镜像标签/回滚 | 否 |

- 真实 `.env` 都不提交
- 前端 Key 在 JS bundle 中可见，不能当作后端密钥；在 AMap 控制台按域名限制
- `AMAP_API_KEY` 只存在后端

## 8. 运行手册

`docs/deployment.md` 包含：

1. 前置条件：Docker Desktop / Compose v2
2. 复制 `backend/.env.example` 为 `backend/.env`，填 LLM 和高德 Web 服务 Key
3. 复制根 `.env.example` 为 `.env`，填前端 JS Key、安全密钥、端口
4. `docker compose config` 检查配置
5. `IMAGE_TAG=0.5.3 docker compose up -d --build`
6. 打开 `http://localhost:8080`
7. `curl http://localhost:8080/api/health`
8. `docker compose logs -f backend`
9. 停止：`docker compose down`
10. 回滚：
    - 保留上一版镜像标签
    - `IMAGE_TAG=<上一版> docker compose up -d`
    - 如果没有镜像，`git checkout <上一版> && IMAGE_TAG=<上一版> docker compose up -d --build`
11. 常见错误：后端 `.env` 缺失、Key 无效、8080 端口占用、地图空白（JS Key/安全密钥）、清缓存后方案丢失

## 9. 1.0.0 发布清单

`docs/release-checklist.md`：

- 需求：Mandatory + Important 故事全部完成（1、3、5、6、7、8、9、10、12、13、16、19）
- 自动化：后端、前端、E2E、构建全过
- E2E：表单、任务、方案、地图增删、导出下载
- 故障：高德超时、限流、LLM 非法 JSON
- 可观测性：JSON 日志、job_id、阶段耗时、健康检查
- 部署：Docker Compose 在干净环境可启动
- 密钥：仓库无真实 `.env`，前端/后端 Key 区分
- 回滚：上一镜像标签可启动
- 数据：方案只存浏览器，清缓存丢失说明清楚
- 限制：JobStore 单实例，重启丢任务；性能 240–331 秒；地图 E2E 依赖 Key/网络
- 客户验收

## 10. 验证计划

1. `docker compose config` 无错误
2. 构建 backend/frontend 镜像
3. 启动后 `/api/health` 通过代理可达
4. 前端首页、方案详情 SPA fallback 可访问
5. 真实创建任务、方案保存、导出图片
6. 检查镜像内没有 `.env`
7. `docker compose down` 后重新 `up`，健康检查正常
8. 用上一 `IMAGE_TAG` 验证回滚

## 11. 风险

- Docker 首次构建需要下载 Node/Python/Nginx 基础镜像
- 前端 Key 修改必须重新 build，不能只重启
- 端口 8080 可能被占用，需通过 `APP_PORT` 改
- 单 worker JobStore 不能水平扩容
- 后端 `.env` 缺失时容器启动失败；runbook 必须明确
- Nginx 静态资源缓存 1 天，发布后可能短暂加载旧资源；文件名带 hash，风险低
- 1.0.0 版本号和最终验收在 0.5.3 之后

## 12. 确认

已确认（2026-11-30）。实现验证：

- Docker 29.9.3 / Compose v5.7.0
- Docker Hub 不可达时通过根 `.env` 的 `PYTHON_IMAGE`、`NODE_IMAGE`、`NGINX_IMAGE` 指向镜像站构建
- backend/frontend 镜像构建成功，`docker compose config` 通过
- 两个容器 healthy，`/api/health` 经 Nginx 返回 200
- 真实 1 天任务经 Docker 完成，耗时 75.3 秒
- 地图快照经代理返回 200 PNG
- 镜像内无 `.env`，后端以 `appuser` 非 root 运行
- 后端 `AMAP_API_KEY`、`LLM_API_KEY` 未出现在前端 bundle
- `0.5.2` 模拟回滚标签可启动，再切回 `0.5.3` 正常
