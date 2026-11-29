# 文件结构与 Git 约定 v0.1

- 日期：2026-11-29
- 阶段：Checkpoint 4

## 1. 目录结构

```text
hello-agents/
  code/chapter13/helloagents-trip-planner/   # 旧项目，只作行为参考，不在这里开发
  trip-planner-v2/                            # 新项目（v2 分支）
    .gitignore
    docs/
      PRD.md
      architecture.md
      ui-style.md
      api.md
      file-structure.md
    prototype/
      lowfi.html                              # v0.1，保留对照
      lowfi-v0.2.html
      style-tile.html
    backend/
      .env.example
      requirements.txt
      app/
        main.py                               # FastAPI 入口、CORS、路由注册
        config.py                             # Settings + .env
        models/schemas.py                     # Pydantic 模型
        api/trips.py                          # POST / GET / retry
        services/amap.py                      # 高德 POI
        services/llm.py                       # AsyncOpenAI
        services/planner.py                   # 编排 searching -> planning
        jobs/store.py                         # 内存 JobStore + TTL
        jobs/runner.py                        # 后台任务
    frontend/
      .env.example
      package.json
      vite.config.ts
      tsconfig.json
      index.html
      src/
        main.tsx
        App.tsx
        pages/HomePage.tsx
        pages/TripPage.tsx
        components/MapView.tsx
        components/CandidateList.tsx
        components/Itinerary.tsx
        components/BudgetPanel.tsx
        hooks/useTripJob.ts
        services/api.ts
        types.ts
        theme.ts
        styles/global.css
```

## 2. 模块职责

- `api/trips.py`：只做 HTTP 参数校验、调用 planner、返回 job 状态。
- `services/amap.py`：封装高德 Web 服务 POI 搜索，输出 `Attraction` 候选。
- `services/llm.py`：封装 AsyncOpenAI，要求 JSON 输出，Pydantic 校验。
- `services/planner.py`：编排搜索和规划，更新 job 状态；不处理 HTTP。
- `jobs/store.py`：内存字典 + TTL；单 worker 使用。
- `jobs/runner.py`：`asyncio.create_task` 启动后台任务。
- 前端 `services/api.ts`：只放 HTTP 调用；不写业务规则。
- 前端 `hooks/useTripJob.ts`：轮询、状态机、错误处理。
- 前端 `components/MapView.tsx`：地图、标记、路线、点击回调。

## 3. Git 约定

- `main`：旧项目参考代码，不再开发新功能。
- `v2`：新项目开发分支，从 `main` 创建。
- 每个 checkpoint 一个 commit，前缀：
  - `docs:` 文档、原型、契约
  - `feat:` 新功能
  - `fix:` 修复
  - `chore:` 脚手架、依赖、配置
- 提交信息使用中文，一句话说明做了什么。
- 不在 `v2` 分支修改旧项目目录 `code/chapter13/...`；旧项目只读。

## 4. 环境与忽略

- 真实 `.env` 不提交；只提交 `.env.example`。
- 后端 `.env`：LLM、AMAP、CORS、JOB_TTL。
- 前端 `.env`：`VITE_API_BASE_URL`、`VITE_AMAP_WEB_JS_KEY`，如需安全密钥再补 `VITE_AMAP_SECURITY_CODE`。
- 忽略：`node_modules/`、`.venv/`、`dist/`、`__pycache__/`、`.DS_Store`、`*.log`。

## 5. 命名约定

- Python：`snake_case`；Pydantic 字段与 JSON 字段保持一致。
- TypeScript：接口字段使用 `snake_case`，与 API 对齐，避免映射层。
- React 组件：`PascalCase`；文件与组件同名。
- CSS：全局 token 用 `--kebab-case`；组件样式用 CSS Modules 或 AntD 主题，不混用 Tailwind。

## 6. Checkpoint 提交计划

1. `docs: 初始化 trip-planner-v2 需求、原型、架构与接口文档`（本阶段）
2. `chore: 初始化前后端脚手架`
3. `feat: 实现创建任务与轮询接口`
4. `feat: 实现景点搜索与行程生成`
5. `feat: 实现地图、行程与预算页面`
6. `test: 补充接口与 E2E 验收`
7. `docs: 演示与复盘记录`
