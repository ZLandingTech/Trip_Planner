# 架构 / API 增量 0.4：方案中心

- 日期：2026-11-30
- 状态：已确认（2026-11-30）
- 基线：0.3.0
- 原则：后端和 API 不改；方案持久化全部在前端 IndexedDB；不把用户方案上传服务器

## 1. 范围

对应 PRD-0.4：

- 顶部“新建行程 / 我的方案”双标签
- 生成完成后自动保存方案
- 结果页转为持久方案页 `/plans/{planId}`
- 方案列表：搜索、折叠/展开、打开、重命名、复制、删除
- 方案详情：继续增删景点、同一天内拖动排序、每天至少一个景点
- 刷新后方案仍在

不做：方案对比页、跨天拖动、导出/导入、跨设备同步、方案版本历史。

## 2. 前端信息架构

### 2.1 路由

```tsx
<Route element={<AppLayout />}>
  <Route path="/" element={<HomePage />} />
  <Route path="/plans" element={<PlansPage />} />
  <Route path="/plans/:planId" element={<PlanPage />} />
  <Route path="/trips/:jobId" element={<TripPage />} />
</Route>
```

- `AppLayout` 提供 56px 顶部栏和两个标签
- `/`：新建行程
- `/plans`、`/plans/:planId`：我的方案
- `/trips/:jobId`：生成中的任务，“新建行程”保持高亮
- 生成完成后 `navigate(`/plans/${jobId}`, { replace: true })`

### 2.2 顶部栏

新增 `src/components/AppHeader.tsx`：

- 左侧产品名
- 中间“新建行程 / 我的方案”两个链接
- 右侧“方案保存在当前浏览器”
- 新建高亮：`pathname === "/"` 或 `pathname.startsWith("/trips/")`
- 我的方案高亮：`pathname === "/plans"` 或 `pathname.startsWith("/plans/")`

HomePage 和 TripPage 去掉自己的品牌头，保留页面标题区；AppLayout 统一提供顶部栏。

## 3. IndexedDB 数据层

### 3.1 依赖

- 运行时：`idb`（Promise 化 IndexedDB，避免手写事务样板）
- 测试：`fake-indexeddb`（Vitest 环境）

### 3.2 数据库

```ts
const DB_NAME = "trip-planner";
const DB_VERSION = 1;
const PLAN_STORE = "plans";

interface PlanRecord {
  id: string;              // 首次保存用 jobId；复制时新 UUID
  schema_version: 1;
  title: string;
  created_at: number;
  updated_at: number;
  candidates: Attraction[];
  plan: TripPlan;
}
```

对象仓库：

- `plans`，`keyPath: "id"`
- 索引 `by_updated_at`，字段 `updated_at`
- 升级函数只创建仓库和索引；0.4 没有旧数据迁移

### 3.3 存储模块

新增 `src/storage/plans.ts`：

```ts
type PlanEntry =
  | { status: "ok"; record: PlanRecord }
  | { status: "incompatible"; id: string; title: string; reason: string };

listPlanEntries(): Promise<PlanEntry[]>          // 按 updated_at 倒序
getPlanRecord(id): Promise<PlanRecord>           // 不存在 / 不兼容时抛错
createPlanIfAbsent(record): Promise<PlanRecord>  // 已存在则原样返回
savePlan(record): Promise<void>                  // 整条覆盖
renamePlan(id, title): Promise<PlanRecord>
copyPlan(id): Promise<PlanRecord>
deletePlan(id): Promise<void>
```

错误类型：

- `PlanNotFoundError`
- `PlanIncompatibleError`：`schema_version !== 1` 或结构校验失败

校验只做最低限度：`id/title/created_at/updated_at` 存在，`schema_version === 1`，`plan.day_plans` 是数组，`candidates` 是数组。校验失败不猜测、不迁移。

### 3.4 标题规则

新增 `src/utils/planTitle.ts`：

```ts
defaultPlanTitle(plan): string
// nights > 0: "上海 3 天 2 晚"
// nights === 0: "上海 1 天"

copyPlanTitle(title): string
// "原标题 副本"；超过 60 字符时截断原标题部分，保留 " 副本"
```

标题去首尾空格，长度 1–60；空标题拒绝保存。

### 3.5 复制规则

- 新 `id = crypto.randomUUID()`
- `title = copyPlanTitle(原标题)`
- `created_at = updated_at = Date.now()`
- `plan`、`candidates` 使用 `structuredClone`，副本和原方案完全独立
- 插入后按 `updated_at` 排在最前

### 3.6 方案列表读取

- `listPlanEntries` 读取所有记录，按 `updated_at` 倒序
- 0.4 方案数量有限，列表直接读整条记录；暂不做单独的元数据仓库
- 不兼容记录保留在列表中，显示标题和“方案数据不兼容”，只提供删除
- 搜索在前端内存中按标题过滤，不建搜索索引

## 4. 自动保存与跳转

TripPage 在任务 `done` 且有 `plan` 时执行：

```text
done
  → 组装 PlanRecord（id = jobId，title = defaultPlanTitle）
  → createPlanIfAbsent
  → 已存在：直接打开已有方案，不覆盖
  → 不存在：写入后打开
  → navigate(/plans/{id}, { replace: true })
```

细节：

- `savedJobRef` 记录已处理的 jobId，防止轮询和 React StrictMode 重复触发
- `createPlanIfAbsent` 在同一个读写事务里先 `get` 再 `put`，保证幂等
- 保存失败：停留在结果页，显示“方案保存失败”与“重试保存”；不跳转
- 重试成功后仍跳转到 `/plans/{jobId}`
- 候选景点随方案保存，方案页刷新后仍可添加景点

## 5. 方案列表 `/plans`

新增 `src/pages/PlansPage.tsx` 和 `src/hooks/usePlans.ts`。

读取：

- `usePlans` 在挂载时调用 `listPlanEntries`
- 返回 `entries`、`loading`、`error`、`reload`
- 不使用 TanStack Query；IndexedDB 是本地数据，避免和服务器缓存混用

列表：

- 搜索框受控，按标题包含匹配，大小写不敏感
- `expandedIds: Set<string>`，默认全部折叠，可同时展开多个
- 每条方案头部：标题、日期、天数/夜数、总预算、操作
- 操作：打开、重命名、复制、删除
- 展开区：城市、酒店名、每日景点数、创建/更新时间
- 空状态、搜索无结果、加载失败分别展示
- 页面底部提示：数据只存在当前浏览器，清理浏览器数据会丢失

操作：

- 打开：`navigate(/plans/{id})`
- 重命名：Ant Design Modal + Input，确认后 `renamePlan`，刷新列表
- 复制：`copyPlan`，刷新列表并提示
- 删除：`Modal.confirm` 二次确认，`deletePlan`，刷新列表
- 不兼容记录：只显示标题和删除，不能打开

## 6. 方案详情 `/plans/{planId}`

新增 `src/pages/PlanPage.tsx` 和 `src/hooks/usePlan.ts`。

### 6.1 加载

- 通过 `getPlanRecord(planId)` 读取
- `PlanNotFoundError` / `PlanIncompatibleError`：显示错误和“返回我的方案”
- 读取成功后，本地状态保存 `record`，页面使用 `record.plan` 和 `record.candidates`

### 6.2 页面结构

复用 0.3 结果页：

- 页面标题：方案标题、日期、行程编号
- 右上：保存状态、总预算
- 左：地图、候选标记、酒店 H、Day N
- 右：总体建议、天气、酒店卡片、添加景点、每日行程、预算

与 TripPage 的区别：

- 不轮询任务
- 方案标题来自 `PlanRecord.title`，详情页只读
- 显示保存状态：`保存中` / `已保存` / `保存失败，重试`
- 每日景点支持拖动排序和行内移除

### 6.3 编辑与保存

每次编辑都立即写入，拖动只在放下时触发一次：

```ts
async function persist(next: PlanRecord) {
  const seq = ++saveSeq.current;
  setRecord(next);
  setSaveStatus("saving");
  try {
    await savePlan(next);
    if (seq === saveSeq.current) setSaveStatus("saved");
  } catch {
    if (seq === saveSeq.current) setSaveStatus("error");
  }
}
```

- 修改 `updated_at = Date.now()`
- 保存失败保留本地状态，显示重试；重试写入当前 `record`
- 保存状态用序号防止旧请求覆盖新状态

### 6.4 添加 / 移除

- 添加：沿用地图选择候选标记；`addAttractionToPlan` 后保存
- 移除：
  - 行内“移除”按钮和地图信息卡都可以移除
  - 当天只剩一个景点时阻止移除并提示“每天至少保留 1 个景点”
  - 行内按钮在该状态下禁用
- 移除后预算和地图同步更新

### 6.5 拖动排序

新增 `src/utils/plan.ts` 函数：

```ts
reorderAttractions(plan, dayIndex, fromIndex, toIndex): TripPlan
```

- 只允许同一天内拖动
- 越界、同位置、跨天返回原 plan
- 只改变 `attractions` 顺序，预算不变
- 保存后刷新仍保持顺序

Itinerary 扩展可选属性：

```ts
onRemove?: (attraction, dayIndex) => void
onReorder?: (dayIndex, fromIndex, toIndex) => void
editable?: boolean
```

- `onRemove` 存在时显示行内移除按钮
- `onReorder` 存在时显示拖动条，使用 HTML5 drag and drop
- 拖动状态：`{ dayIndex, fromIndex }`；drop 目标为同一天的行
- 拖动手柄有 `aria-label="拖动调整顺序"`；0.4 不做键盘排序

## 7. 错误与边界

- IndexedDB 打不开：列表和详情显示“本地存储不可用”，不假装保存成功
- 写入失败 / 配额不足：保留当前页面内容，显示保存失败和重试
- 方案不存在：详情页显示“方案不存在或已被删除”，返回我的方案
- 版本不兼容：列表显示不可打开记录，详情显示不兼容错误；不迁移
- 多标签页同时编辑同一方案：0.4 不做实时同步，最后一次写入生效
- 清缓存 / 换浏览器 / 无痕关闭：方案丢失，页面已有提示
- 不使用 localStorage 兜底；IndexedDB 失败就是失败

## 8. 测试 delta

### 8.1 前端单元测试

`src/storage/plans.test.ts`（`fake-indexeddb`）：

- 首次创建、读取、列表按更新时间倒序
- `createPlanIfAbsent` 第二次不覆盖已有标题
- 重命名、空标题拒绝
- 复制生成新 id 和标题，修改副本不影响原方案
- 删除后列表为空
- 不兼容 `schema_version` 被标记且 `getPlanRecord` 抛错

`src/utils/plan.test.ts`：

- `defaultPlanTitle` 的 0 晚和正常情况
- `copyPlanTitle` 超长截断
- `reorderAttractions` 同日重排、跨天/越界不变
- 移除最后一个景点的保护（如果抽成工具函数）

### 8.2 组件测试

- PlansPage：搜索过滤、折叠/展开、空状态
- Itinerary：行内移除按钮在只剩一个景点时禁用

### 8.3 E2E

更新现有生成流程：

- 生成完成 → URL 变为 `/plans/job-e2e` → 方案页显示
- 刷新后方案仍在
- `/plans` 列表显示方案、搜索、折叠、展开
- 重命名、复制、删除生效

补充：

- 拖动排序（如果 Playwright 的 dragTo 稳定）或由单元测试覆盖
- Day 2 只剩一个景点时移除被阻止

### 8.4 后端

后端不改，现有 30 个 pytest 应继续通过。

## 9. 性能与隐私

- 方案记录包含 `plan` 和 `candidates`，单条约几十 KB；0.4 不做容量管理
- 列表读取全部记录；方案数量到数百条时再拆分元数据和详情
- 数据只存在当前浏览器，不上传后端；没有跨设备同步
- 复制使用 `structuredClone`，避免两个方案共享可变对象

## 10. 实施顺序

1. 安装 `idb`、`fake-indexeddb`；新增 `PlanRecord` 类型和 `storage/plans.ts`
2. 新增 `AppLayout`、`AppHeader`，调整路由和现有页面头部
3. TripPage 自动保存与跳转
4. PlansPage：列表、搜索、折叠、重命名、复制、删除
5. PlanPage：加载、保存状态、添加/移除保护
6. Itinerary 拖动排序和行内移除
7. 单元测试、组件测试、E2E、构建
8. 真实浏览器验收 0.4

## 11. 确认

已确认（2026-11-30）。
