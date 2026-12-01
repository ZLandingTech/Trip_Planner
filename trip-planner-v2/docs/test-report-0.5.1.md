# 测试与验收记录 0.5.1：导出图片

- 日期：2026-11-30
- 版本：0.5.0
- 环境：macOS / Python 3.11.15 / Node 26.4.0

## 1. 技术 spike

| 方案 | 结果 |
|---|---|
| AMap JS 地图 canvas | `.amap-layer` 可 `toDataURL`，但导出为空白，底图不在 canvas 中，放弃 |
| DOM 截图库 | 依赖跨域瓦片和字体，未采用 |
| 高德静态地图 API | 返回 `image/png`，200，CORS `*`，支持 markers/paths/scale，选定 |
| 静态地图 + 前端 Canvas | 用后端代理隐藏 Key，前端绘制标题、酒店、每日摘要和 Day 标签，选定 |

补充实测：

- 静态地图 marker 的 label 不能为空，空 label 返回 `UNKNOWN_ERROR`
- 真实静态地图 `528*280`、`scale=2` 返回 1056×560 PNG
- 前端导出海报宽 1200px，高度按天数计算

## 2. 自动化测试

### 后端

```bash
cd trip-planner-v2/backend
.venv/bin/python -m pytest -q
```

结果：`34 passed`。

0.5.1 新增：

- 静态地图参数构造：marker/path 格式、label、颜色、点数
- `POST /api/map-snapshot` 成功返回 `image/png`
- 高德失败返回 `502 MAP_SNAPSHOT_FAILED`
- 参数校验：过大的 marker 数量返回 `422 VALIDATION_ERROR`

### 前端

```bash
cd trip-planner-v2/frontend
npm test
```

结果：`8 files, 34 tests passed`。

新增：

- 地图范围：景点和酒店参与边界、单点默认 zoom、中心点投影到图片中心
- 快照请求：每日 path、marker 颜色、Day label、酒店 H
- 导出文件名和非法文件名字符处理

### E2E

```bash
npm run test:e2e
```

结果：`4 passed`。

新增：

- mock 静态地图 PNG，点击“导出图片”捕获 download
- 校验文件名 `trip-planner-上海-2026-12-01.png`、PNG 签名和文件大小
- 校验快照请求只包含地图参数，包含 4 个 marker 和 1 条 path
- 静态地图失败时显示“导出图片失败”

### 构建

`npm run build` 通过；`planImage` 被拆成独立 chunk（约 6.72KB），没有进入首屏主包。

## 3. 真实导出

方案：上海周末行程（原“上海 2 天 1 晚”），2026-12-01 至 2026-12-02。

- 真实任务编号：`8b60172a-ea6a-4d15-9187-30def9f2320a`
- 导出文件：`trip-planner-上海-2026-12-01.png`
- 文件大小：607,781 字节（约 594KB）
- 图片尺寸：1200×1312
- 内容：标题、日期、总预算 ¥962、静态地图、Day 1/2 标签、酒店 H、每日景点和餐厅、每日预算、生成说明
- 浏览器内导出耗时约 1.4 秒
- 后端静态地图接口实测 200，返回约 184KB PNG
- 方案文本不发送到后端，只发送中心点、zoom、marker 和 path

## 4. 问题与风险

- 静态地图 zoom 由景点边界计算，短行程地图会比较聚焦，地图标签可能较密
- 静态地图 marker label 必须非空，当前使用 Day 序号；30 天以上行程的 marker 数量接近上限
- 静态地图 Key 与 JS Key 共用 `AMAP_API_KEY`，需要确认配额
- 长行程海报高度增加，最多 30 天；Canvas 尺寸仍在浏览器限制内
- 静态地图失败时不提供无地图降级
- 导出在浏览器本地完成，但地图底图请求经过后端；方案标题、餐厅名等文本不经过后端
- E2E 的静态地图是 mock；真实地图内容通过本次真实导出验证

## 5. 结论

0.5.1 导出图片实现完成，自动化测试、E2E 和真实导出通过；导出的 PNG 可在图片查看器中正常打开。

验收结果：已通过（2026-11-30）。
