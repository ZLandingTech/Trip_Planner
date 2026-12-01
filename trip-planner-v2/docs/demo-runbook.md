# 本机面试演示手册

- 日期：2026-12-01
- 适用版本：1.0.0-rc.1
- 场景：MacBook 本机 Docker，屏幕共享演示
- 地址：`http://localhost:8080`

## 1. 一次性设置

1. 安装并登录 Docker Desktop。
2. Docker Desktop → Settings → General，勾选启动时自动启动 Docker。
3. 准备环境文件：
   - `backend/.env`：LLM、高德 Web 服务 Key
   - 根 `.env`：`APP_PORT=8080`、`IMAGE_TAG=1.0.0-rc.1`、前端高德 Key
4. 确认 `docker compose ps` 两个容器 healthy。
5. 在准备演示的浏览器中打开 `http://localhost:8080`，提前生成 2–3 个方案。

环境文件不提交 Git；如果需要换电脑或重装，请单独安全备份 `.env` 和 `backend/.env`。

## 2. 面试前启动

在项目根目录执行：

```bash
./scripts/start-demo.sh
```

脚本会：

- 检查 `.env` 和 `backend/.env`
- Docker 未运行时启动 Docker Desktop 并等待
- `docker compose up -d`
- 等待 `/api/health`
- 输出 `http://localhost:8080`

然后打开浏览器访问该地址。

## 3. 保持电脑不休眠

面试期间在另一个终端执行：

```bash
caffeinate -dimsu
```

保持终端窗口打开，直到面试结束。不要合上 MacBook 盖子，保持电源和网络连接。

也可以用系统设置临时关闭睡眠，但面试后记得恢复。

## 4. 演示数据

- 方案存在浏览器 IndexedDB，不在 Docker 里
- 必须使用提前生成方案的那个浏览器和 profile
- 不要清缓存、换浏览器、换端口
- `localhost:8080` 和 `localhost:5173` 是两个不同的数据空间
- Docker 重启不会丢方案；换 origin/浏览器会丢
- 提前验证方案列表、地图、拖动排序、导出图片

## 5. 演示顺序

1. 方案列表：多个方案、搜索、折叠
2. 方案详情：地图、Day N、酒店 H、预算
3. 编辑：拖动排序、复制/重命名
4. 导出图片
5. 需要时展示架构、测试和验收文档

真实生成仍有 1–5 分钟，面试时优先使用预生成方案；如果面试官要求，用 1 天方案现场演示异步状态。

## 6. 结束后停止

```bash
./scripts/stop-demo.sh
```

停止容器不会删除浏览器中的方案。

## 7. 常见问题

| 现象 | 处理 |
|---|---|
| 8080 被占用 | 修改根 `.env` 的 `APP_PORT`；但会换 origin，原有方案看不到，演示前不要改 |
| Docker 未启动 | 先打开 Docker Desktop，再执行启动脚本 |
| 页面打不开 | `docker compose ps` 看容器是否 healthy |
| 方案列表为空 | 是否用了另一个浏览器/profile 或清过缓存 |
| 地图空白 | 检查前端高德 JS Key 和安全密钥 |
| 生成失败 | 看 `docker compose logs backend` 的 `error_message` |
| 导出失败 | 检查后端 `AMAP_API_KEY` 和高德静态地图额度 |

## 8. 备用方案

提前录制一段真实 3 天生成的录屏，并保存导出图片。网络、LLM 或高德异常时直接播放录屏，不在现场排查。
