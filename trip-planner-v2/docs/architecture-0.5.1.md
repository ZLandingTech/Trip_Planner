# 架构 / API 增量 0.5.1：导出图片

- 日期：2026-11-30
- 状态：已确认（2026-11-30）
- 基线：0.4.0
- 目标：在方案详情导出“地图 + 行程摘要”的 PNG；导出在浏览器本地完成，方案文本不上传

## 1. 技术 spike 结论

### 1.1 候选方案

| 方案 | 结果 |
|---|---|
| AMap JS API 地图画布 | `.amap-layer` canvas 存在，`toDataURL` 不报跨域，但导出内容为空白；底图瓦片并不在这个 canvas 里，放弃 |
| DOM 截图库（html-to-image / html2canvas） | 地图由 DOM 瓦片、canvas 和自定义覆盖物组成，跨域和字体依赖不可控，不选 |
| 高德静态地图 API | `GET /v3/staticmap` 返回 `image/png`，实测 200；响应带 `Access-Control-Allow-Origin: *`；支持 markers、paths、scale |
| 静态地图 + 前端 Canvas 拼图 | 选定：底图用静态地图 API，文字、酒店、每日摘要和 Day 标签由前端 Canvas 绘制 |

### 1.2 实测记录

- 静态地图请求：`600*400`、`scale=2`，返回 1200×800 PNG，约 285KB
- 地图路径和标记可以使用 `paths`、`markers`
- 静态地图 marker 的 label 不能为空，空 label 返回 `UNKNOWN_ERROR`；前端用 Day 序号作为 label
- 前端 JS canvas 地址为空白，不可用于导出
- 静态地图使用后端 `AMAP_API_KEY`（Web 服务 Key）；该 Key 不暴露到前端

### 1.3 结论

采用 **后端静态地图代理 + 前端 Canvas 海报拼图**：

- 后端只接收地图参数（中心、缩放、尺寸、点、线），调用高德静态地图，返回 PNG
- 前端把静态底图、标题、日期、预算、酒店、每日景点/餐厅和 Day 标签画进一张 Canvas
- 方案标题、餐厅名等文本不发送到后端
- 导出不经过方案保存接口

## 2. 后端变更

### 2.1 API

新增：

```http
POST /api/map-snapshot
Content-Type: application/json
Response: image/png
```

请求：

```json
{
  "width": 528,
  "height": 280,
  "scale": 2,
  "center": { "lng": 121.4737, "lat": 31.2304 },
  "zoom": 12,
  "markers": [
    { "lng": 121.475, "lat": 31.229, "color": "0x2E5E8C", "label": "1" }
  ],
  "paths": [
    {
      "color": "0x2E5E8C",
      "weight": 5,
      "points": [
        { "lng": 121.475, "lat": 31.229 },
        { "lng": 121.49, "lat": 31.24 }
      ]
    }
  ]
}
```

约束：

- `width` 200–1024，`height` 150–1024
- `scale` 只允许 1 或 2
- `zoom` 3–18
- `markers` 最多 130 个，`paths` 最多 30 条，每条 path 最多 30 个点；marker 的 label 为 1–2 个字符，不能为空
- 经纬度在合法范围
- 请求体不包含方案标题、描述、餐厅名等文本

响应：

- 成功：`image/png`
- 高德失败：`502 MAP_SNAPSHOT_FAILED`
- 参数错误：`422 VALIDATION_ERROR`

### 2.2 服务

在 `AmapService` 增加：

```python
async def get_static_map(request: MapSnapshotRequest) -> bytes
```

- 调用 `https://restapi.amap.com/v3/staticmap`
- `key` 使用后端 `AMAP_API_KEY`
- 将 markers/paths 转成高德参数格式
- 超时 15 秒
- 高德返回 JSON 错误或非图片时抛 `AmapError`，由 API 转成 `MAP_SNAPSHOT_FAILED`
- 不缓存、不落盘

新增 `app/api/map_snapshot.py`，只做请求校验、调用服务、返回 `Response`。

### 2.3 类型

新增 Pydantic 模型：

```python
class MapPoint(BaseModel):
    lng: float
    lat: float

class MapMarker(MapPoint):
    color: str = "0x176B5B"
    label: str  # 1–2 个字符，静态地图要求非空

class MapPath(BaseModel):
    color: str = "0x176B5B"
    weight: int = 5
    points: list[MapPoint]

class MapSnapshotRequest(BaseModel):
    width: int
    height: int
    scale: Literal[1, 2] = 2
    center: MapPoint
    zoom: int
    markers: list[MapMarker] = []
    paths: list[MapPath] = []
```

## 3. 前端导出流程

### 3.1 入口

`PlanPage` 头部增加“导出图片”按钮：

- `idle`：可点击“导出图片”
- `generating`：按钮禁用，显示“生成中”
- `error`：按钮恢复，面板显示错误和重试
- 导出只在 `/plans/{planId}` 提供；列表页不提供

### 3.2 文件结构

```text
src/
  export/
    mapView.ts        # 从景点/酒店坐标计算静态地图 center/zoom
    snapshot.ts       # 构造地图请求、调用后端、返回 Blob
    poster.ts         # Canvas 海报布局与绘制
    planImage.ts      # 导出编排、文件名、下载
  hooks/
    useExportImage.ts # idle/generating/error 状态
```

导出模块在按钮点击时动态加载，避免进入首屏：

```ts
const { exportPlanImage } = await import('../export/planImage');
```

### 3.3 地图范围

`mapView.ts`：

- 收集规划景点和酒店坐标
- 转 Web Mercator，按目标地图区域（528×280）计算能容纳所有点的 zoom
- center 取边界中心，zoom 限制 3–18，单点时默认 14
- 返回 `center`、`zoom`，供静态地图请求使用

### 3.4 地图请求

`snapshot.ts`：

- 每天一条 path，颜色使用主题的 `dayColors` 循环
- 每个规划景点一个 marker 圆点，颜色按 Day；label 使用 Day 序号（1–9），静态地图要求非空
- 酒店一个 marker，黑色，label `H`
- 调用 `POST /api/map-snapshot`，`responseType: 'blob'`
- 失败抛 `ExportError`，保留可读错误信息

### 3.5 Canvas 海报

`poster.ts`：

- 宽度 1200px，高度按天数计算
- 顶部：品牌、标题、日期、天数/夜数、总预算
- 地图：静态 PNG，按 1056×560 绘制
- 酒店：名称、参考评分、参考价格、住宿预算
- 每日：两列网格；Day N、日期、当天预算、景点名称、三餐餐厅名
- 底部：生成说明和参考信息提示
- 中文使用系统字体；长名称截断或换行，不溢出
- 使用 `canvas.toBlob('image/png')`，失败时抛 `ExportError`

`planImage.ts`：

- 调用 `buildMapView`、`requestMapSnapshot`、`renderPoster`
- 文件名：`trip-planner-{城市}-{start_date}.png`
- 通过临时 `<a download>` 下载
- 不打开新页面，不写 IndexedDB

### 3.6 错误

- 地图请求失败、静态图不是 PNG、Canvas 生成失败：显示“导出图片失败”，不下载
- 方案不存在或数据不可用：不能导出
- 不用空白图或占位图兜底

## 4. 与 0.4 的关系

- 方案数据仍只存在 IndexedDB
- 导出只读当前方案，不更新 `updated_at`
- 导出后方案列表、详情和拖动顺序不变
- 导出流程不调用 `savePlan`、`renamePlan` 等存储写操作

## 5. 测试

### 5.1 后端

- 静态地图参数构造：markers/paths 格式、颜色、点数
- 请求校验：尺寸、scale、zoom、数量上限、经纬度
- 高德返回 JSON 错误 → `MAP_SNAPSHOT_FAILED`
- 高德成功 → `image/png`
- 不把 `AMAP_API_KEY` 写入响应或日志

### 5.2 前端

- `buildMapView`：单点、多点、酒店参与边界、zoom 限制
- `buildSnapshotRequest`：每日 path、marker 颜色、H 酒店
- 文件名：城市和开始日期
- 海报布局：2 天、3 天以上、长名称不溢出（可用纯函数测试尺寸和截断）

### 5.3 E2E

- mock `/api/map-snapshot` 返回一个小 PNG
- 点击“导出图片”，捕获 download，校验文件名和文件大小
- 导出中按钮禁用
- 地图请求失败显示错误，不产生下载
- 导出后刷新方案，方案内容不变

### 5.4 真实验证

- 真实方案导出 PNG，检查地图、Day 标签、酒店 H、每日景点和餐厅
- 检查图片宽 1200px、文件可打开
- 检查后端日志不出现 Key

## 6. 风险

- 静态地图 Key 与 JS Key 的权限/配额不同，需要确认 `AMAP_API_KEY` 已开通静态地图
- 静态地图的 center/zoom 与手绘 Day 标签需要投影一致；spike 中校验位置
- Canvas 中文依赖系统字体，跨平台可能有差异
- 长时间行程海报高度增加，需要限制最大天数（现有 30 天上限）
- 静态地图请求失败时不能导出；不提供无地图降级
- 后端新接口只接收坐标，不接收方案文本；仍需限制请求大小和频率
- 导出模块动态加载，首次点击可能有短暂加载时间

## 7. 实施顺序

1. 后端 `MapSnapshotRequest`、静态地图方法、`POST /api/map-snapshot`
2. 后端参数与错误测试
3. 前端 `mapView`、`snapshot`、`poster`、`planImage`
4. `PlanPage` 导出按钮和状态
5. 单元测试、E2E、构建
6. 真实方案导出验收

## 8. 确认

已确认（2026-11-30）。
