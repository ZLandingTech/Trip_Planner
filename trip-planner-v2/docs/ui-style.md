# UI 风格 + 组件约定 v0.1：AI 旅行规划助手

- 日期：2026-11-29
- 阶段：Checkpoint 3.5
- 设计方向：制图 / 导视（cartographic wayfinding）
- 适用范围：MVP 桌面端；移动端不在本期

## 1. 设计方向

地图是主线，行程是旁注。颜色来自交通导视和纸质地图：深绿松石作为行动色，Day 1 蓝、Day 2 砖橙只用于规划和路线。表面保持扁平，用细线和留白分隔，不用大面积阴影、渐变或玻璃效果。

一个记忆点：地图上的候选空心标记、规划实心标记和按天着色的路线。其他元素保持安静，不抢地图。

## 2. 颜色

| Token | 值 | 用途 |
|---|---|---|
| `--ink` | `#1B2421` | 主文字 |
| `--muted` | `#66736D` | 次要文字、候选标记描边 |
| `--paper` | `#F4F6F3` | 页面背景 |
| `--surface` | `#FFFFFF` | 地图框、面板、表单 |
| `--line` | `#D3DAD5` | 分隔线、边框 |
| `--primary` | `#176B5B` | 主按钮、链接、选中态、焦点环 |
| `--day-1` | `#2E5E8C` | Day 1 标记、路线、日期分隔线 |
| `--day-2` | `#B0602A` | Day 2 标记、路线、日期分隔线 |
| `--success` | `#2F7D4F` | “无需预约”、成功提示 |
| `--warning` | `#A66A1E` | “建议预约”、提醒 |
| `--error` | `#B23A32` | 错误状态、失败提示 |

使用规则：

- 主色只用于“可操作”的元素，不用来装饰。
- Day 颜色只出现在地图标记、路线和每日分隔线上，不用于按钮。
- 文字对比度至少 4.5:1；不要用浅灰写正文。
- 不使用 emoji。

## 3. 字体

- 中文与界面：`-apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`
- 数字：同一字体，开启 `font-variant-numeric: tabular-nums`，预算和耗时右对齐
- 不在 MVP 引入外部 Web Font，避免加载不稳定

| 层级 | 字号 / 行高 | 字重 |
|---|---|---|
| 页面标题 | 24 / 32 | 600 |
| 区块标题 | 18 / 26 | 600 |
| 正文 | 14 / 22 | 400 |
| 辅助文字 | 12 / 18 | 400 |
| 数字强调 | 16 / 24 | 600，tabular-nums |

避免：全大写标签、给每个标题加眉标、给单个词换色强调。

## 4. 间距与布局

- 间距刻度：4 / 8 / 12 / 16 / 24 / 32 / 48
- 页面最大宽度：1280px；页面内边距 24px
- 顶部栏高度：56px
- 桌面双栏：12 列网格，地图 7 列（最小 560px），右侧面板 5 列（最小 360px），列间距 24px
- 地图高度：`calc(100vh - 56px - 48px)`，最小 560px
- 结果面板是连续列表，不用一叠相同卡片；每日用 3px 的 Day 颜色左线分隔
- 输入页：居中 480px 表单，背景用 `--paper`，不加装饰纹理

## 5. 组件约定

### 按钮

- 主按钮：实心 `--primary`，白字，圆角 6，高 40；不使用阴影
- 次按钮：白底、`--ink` 描边、`--ink` 文字
- 文字按钮：只用于“移除”“返回修改”等低优先级操作
- 按钮文案使用动词，和结果提示保持一致

### 表单

- 标签在输入框上方，不用 placeholder 代替标签
- 输入框高 40，圆角 6，边框 `--line`
- 错误信息在输入框下方，用 `--error`
- 主操作只有一个：“生成行程”

### 卡片与列表

- 景点卡片：白底、1px `--line`、圆角 6、内边距 12；不使用阴影
- 行程列表：连续行 + 细分隔线；每日标题右侧放当天预算
- 预算：简单表格，数字右对齐、tabular-nums，总计行上方加一条 `--ink` 线

### 标签

- “建议预约”：`--warning` 文字 + 浅色底
- “无需预约”：`--success` 文字 + 浅色底
- “未知”：`--muted` 文字 + 中性底
- 门票价格用正文数字，不做标签

### 地图

- 候选景点：12px 空心圆，2px `--muted` 描边，白底
- 规划景点：14px 实心圆，Day 颜色，2px 白色外环
- 选中景点：18px，3px `--primary` 焦点环
- 路线：3px，Day 颜色，透明度 0.85，显示方向箭头
- 点击标记弹出信息卡：名称、参考门票、建议游玩时间、重点景观、加入/移除操作
- 地图框：1px `--line`，圆角 8；地图内部不加卡片阴影

### 状态条

- 位置：地图左上角，悬浮胶囊，宽约 320px
- 内容：`已找到 N 个景点 · 已用时 mm:ss` + 三步状态
- 规划完成后淡出并移除，不占布局、不推挤地图
- 颜色：白底、1px `--line`、文字 `--ink`；当前步骤用 `--primary`

### 加载 / 空 / 错误

- 加载：AntD Skeleton，保持地图和面板骨架
- 空结果：说明原因 + 一个行动（返回修改）
- 规划失败：说明“已找到 N 个景点，但行程生成失败” + “重新生成”
- 错误文案不道歉、不模糊，直接说发生了什么和下一步

## 6. Ant Design 主题

```ts
export const theme = {
  token: {
    colorPrimary: '#176B5B',
    colorInfo: '#176B5B',
    colorSuccess: '#2F7D4F',
    colorWarning: '#A66A1E',
    colorError: '#B23A32',
    colorBgLayout: '#F4F6F3',
    colorBgContainer: '#FFFFFF',
    colorBorder: '#D3DAD5',
    colorText: '#1B2421',
    colorTextSecondary: '#66736D',
    borderRadius: 6,
    fontFamily:
      '-apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
    fontSize: 14,
    controlHeight: 40,
  },
  components: {
    Button: { primaryShadow: 'none', defaultShadow: 'none' },
    Card: { borderRadiusLG: 6 },
    Layout: { headerBg: '#FFFFFF', bodyBg: '#F4F6F3' },
  },
};

export const dayColors = ['#2E5E8C', '#B0602A'];
```

## 7. 可访问性与动效

- 所有可交互元素有可见焦点环：2px `--primary`，外偏移 2px
- 地图标记可用键盘聚焦时，用 tooltip 或 aria-label 读出名称
- 支持 `prefers-reduced-motion`：关闭标记入场动画
- 动效只用于“候选标记到达地图”这一处，150–200ms 淡入；不做每个卡片的悬浮动画

## 8. 不要做的事

- 不用渐变、玻璃拟态、重阴影
- 不把所有内容都放进相同的圆角卡片
- 不用超过两套强调色（主色 + Day 颜色）
- 不用全大写英文标签、装饰性编号、emoji
- 不在 MVP 做暗色模式、移动端布局和复杂插画

## 9. 落地清单

- [ ] AntD `ConfigProvider` 使用上面的 theme
- [ ] 全局 CSS 变量使用第 2 节 token
- [ ] 地图组件统一使用 `dayColors` 和标记规则
- [ ] 状态条使用悬浮胶囊，不占布局
- [ ] 表单、按钮、卡片按第 5 节实现
