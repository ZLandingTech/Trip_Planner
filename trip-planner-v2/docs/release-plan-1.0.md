# 1.0.0 发布计划：先内测，后拆分帽子云

- 日期：2026-11-30
- 当前版本：0.5.3
- 目标：先在腾讯云轻量服务器完成 1.0 内测，再决定帽子云前端拆分
- 服务器：腾讯云轻量 2 核 4G / Ubuntu Server 24.04 LTS / 已运行 OpenClaw

## 1. 结论

面试演示采用：

- 屏幕共享
- 提前生成 2–3 个方案
- 本机 Docker Compose 运行 `http://localhost:8080`
- 不依赖腾讯云、帽子云、域名或 HTTPS

腾讯云单机作为后续可选部署；帽子云拆分等到有域名/HTTPS、SPA 回退确认之后。

理由：

- 方案在浏览器 IndexedDB，面试官的浏览器没有你的方案；屏幕共享最直接
- 真实 3 天生成需要 240–331 秒，现场等待风险高；提前生成更稳
- 本机 Docker 已验证，避免 OpenClaw 端口、防火墙、混合内容和 CORS
- 腾讯云部署仍可作为“生产部署设计”在讲解中展示，但不作为面试现场依赖

## 2. 服务器预检

在腾讯云服务器执行：

```bash
ss -ltnp
free -h
df -h
docker --version
docker compose version
```

需要记录：

- OpenClaw 监听的端口；如果占用 8080，Trip Planner 改用 18080
- 可用内存；Docker 构建 Node/Python 镜像会短时占用内存
- 磁盘剩余空间
- Docker 和 Compose 是否已安装
- 腾讯云防火墙/安全组是否允许内测端口

如果 Docker 未安装，先安装 Docker Engine 和 Compose 插件；不要在服务器上同时运行两套容器编排。

## 3. 内测部署参数

根 `.env`：

```dotenv
APP_PORT=18080
IMAGE_TAG=1.0.0-rc.1
CORS_ORIGINS=http://<腾讯公网IP>:18080
VITE_API_BASE_URL=/api
VITE_AMAP_WEB_JS_KEY=<Web端JS Key>
VITE_AMAP_SECURITY_CODE=<安全密钥>
```

`backend/.env`：

```dotenv
LLM_MODEL_ID=<模型>
LLM_API_KEY=<Key>
LLM_BASE_URL=<Base URL>
LLM_TIMEOUT=600
AMAP_API_KEY=<Web服务Key>
JOB_TTL_MINUTES=30
```

- `APP_PORT` 先用 18080，确认 OpenClaw 端口后再定
- 腾讯云防火墙只对本人 IP 开放 18080 和 SSH
- 内测使用 HTTP；不要在上面输入真实敏感信息

## 4. 构建与启动

在服务器上构建（不要在 Apple Silicon Mac 上构建后直接搬到 x86 服务器）：

```bash
cd <项目目录>
git pull
docker compose config
IMAGE_TAG=1.0.0-rc.1 docker compose up -d --build
```

验证：

```bash
docker compose ps
curl http://127.0.0.1:18080/api/health
```

浏览器访问：

```text
http://<腾讯公网IP>:18080
```

内测内容：

- 生成行程
- 刷新方案
- 地图增删和拖动排序
- 导出图片
- 容器重启后健康检查

## 5. 内存与 OpenClaw

- 后端 uvicorn 常驻内存较小，主要风险是 Docker 构建阶段
- 构建时观察 `free -h`；如果内存不足，先停 OpenClaw 再构建，构建完成后再启动
- 不为 OpenClaw 和 Trip Planner 同时分配 80/443；内测用独立端口
- 不修改 OpenClaw 的现有端口，除非确认它当前没有对外服务

## 6. 帽子云拆分条件（内测后）

满足以下条件后再拆分：

1. 帽子云静态站确认支持把 `/plans/{id}` 等未匹配路径回退到 `index.html`
2. 后端有 HTTPS 域名（Caddy/Nginx + 证书），或帽子云能反向代理到后端
3. 前端 `VITE_API_BASE_URL` 指向后端 HTTPS 地址
4. 后端 `CORS_ORIGINS` 加入帽子云域名
5. 高德 Web 端 JS Key 的域名白名单加入帽子云域名
6. 访问范围确定；公开时加限流/防滥用，内测时限制来源 IP

如果帽子云不支持 SPA 回退，选择：

- 改用 hash 路由（URL 带 `#`）
- 或前端继续由腾讯云 Nginx 提供
- 或找支持 404 重写的托管

## 7. 公开发布条件

- 正式域名 + HTTPS：前端和 API 都要 HTTPS
- 公开访问需要每 IP 限流或访问白名单，避免 LLM/高德额度被刷
- 高德 Web 服务 Key 按腾讯公网出口 IP 限制
- 后端密钥只放服务器 `.env`
- Docker 镜像使用明确版本标签，保留上一版用于回滚

## 8. 版本与提交

- 当前 0.3 至 0.5.3 的改动仍在工作区
- 服务器部署前必须先提交并推送，否则 `git pull` 拿不到当前版本
- 内测镜像建议 `1.0.0-rc.1`；内测通过、公开条件具备后再打 `1.0.0`
- 服务器上不直接改代码；本地提交、推送、服务器拉取或重新构建

## 9. 下一步

1. 在服务器执行第 2 节预检，记录 OpenClaw 端口和内存
2. 提交并推送当前代码
3. 按第 3–4 节部署内测
4. 内测通过后再处理域名/HTTPS 和帽子云拆分

## 10. 面试演示准备

### 10.1 演示前

- 启动本机 Docker Compose，打开 `http://localhost:8080`
- 使用同一个浏览器 profile，提前生成 2–3 个方案
  - 上海 2 天 1 晚
  - 北京 2 天 1 晚
  - 一个可编辑的方案，用于展示拖动/复制/删除
- 验证方案列表、详情、地图、拖动排序、导出图片
- 准备一段真实 3 天生成的录屏或截图，作为网络/LLM 不稳定时的备用
- 不要现场清缓存；IndexedDB 数据会丢失

### 10.2 建议讲解顺序（8–10 分钟）

1. 背景：旧项目为什么失败（前端 120 秒、后端 5 分钟、单例 Agent、MCP 重连、缺少 env）
2. 重构方法：PRD → 原型 → 架构 → API → 脚手架 → 实现 → 测试 → 验收
3. 架构：React + FastAPI 异步 Job + 高德 POI/天气/静态地图 + LLM JSON + IndexedDB 方案
4. 演示：方案列表 → 详情地图/Day/H → 拖动排序 → 导出 PNG
5. 问题与解决：Key/安全密钥、高德 QPS、LLM 超时、性能、数据隐私、E2E 地图、Docker 镜像
6. 取舍与下一步：性能优化、1.x 功能、域名/HTTPS、限流

### 10.3 现场生成

如果面试官要求看生成过程：

- 用 1 天行程，约 75 秒
- 提前说明是异步 Job + 轮询，不阻塞请求
- 网络或额度不稳定时，直接切回预生成方案和录屏
