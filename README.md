# 哔哩哔哩创作中心 · 发布日历（Edge / Chrome MV3 扩展）

在 `https://member.bilibili.com/platform/upload-manager/article` 页面顶部新增一块**发布日历面板**，
按天展示你全部投稿（已发布 + 定时待发的未来稿件）的发布时间，用日格深浅表示当日更新量，
并自动标出连续 3 天以上的漏发空档，同时给出「今日发布 / 本月合计 / 连续更新 / 最近断更」四项指标。

![发布日历面板预览](docs/images/calendar-preview.png)

[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

---

## 一、安装与加载

### Edge
1. 地址栏输入 `edge://extensions`，打开扩展管理页
2. 打开左下角（或右侧栏）的 **开发人员模式**
3. 点击 **加载解压缩的扩展**，选择本目录（含 `manifest.json` 的那一层）
4. 打开或刷新 `https://member.bilibili.com/platform/upload-manager/article`
5. 列表顶部出现「发布日历」面板即为成功

### Chrome
步骤同上，地址为 `chrome://extensions`，按钮为 **加载已解压的扩展程序**。

### 调试
- 页面控制台（F12）里输入 `__BPC_APP__.store.getState()` 可查看当前状态
- 日志统一带 `[BPC]` 前缀
- 修改任何文件后，在扩展管理页点一次本扩展的「重新加载」，再刷新页面即可生效

---

## 二、目录结构

```
bilibili-publish-calendar/
├── manifest.json                  扩展清单（content_scripts 按依赖顺序加载，勿随意调换）
├── README.md
└── src/
    ├── config/
    │   └── constants.js           全局配置常量（接口、分页、TTL、选择器、着色分档）
    ├── utils/
    │   ├── logger.js              统一日志出口
    │   ├── date.js                日期键 / 月份网格 / 格式化（全部本地时区）
    │   └── dom.js                 DOM 构建工具、https 升级、bvid 提取
    ├── data/
    │   ├── normalizer.js          原始接口数据 → 日历最小结构（发布时间取值规则在此）
    │   ├── api-client.js          同源 fetch、非 JSON 熔断、风控冷却
    │   ├── fetcher.js             串行全量抓取 / 增量抓取（限速在此）
    │   └── aggregator.js          DayIndex：按天聚合 + 空档 / 连续更新 / 断更计算
    ├── storage/
    │   └── cache-store.js         localStorage 按 mid 隔离、schema 版本、12h TTL、增量合并
    ├── state/
    │   └── store.js               极简发布订阅状态容器
    ├── ui/
    │   ├── tooltip.js             悬停浮层（单例、视口边界避让）
    │   ├── day-cell.js            单个日格渲染 + 当日 tooltip 内容
    │   ├── month-grid.js          月份网格布局 + 事件委托
    │   ├── legend.js              图例
    │   ├── stats-bar.js           顶部统计栏
    │   ├── detail-panel.js        点击日格后的当日稿件明细
    │   ├── panel-header.js        标题 / 月份切换 / 刷新按钮 / 进度条
    │   └── calendar-view.js       视图协调：组装以上组件 + 键盘交互
    ├── theme/
    │   └── host-palette.js        宿主取色 → 配色派生 → 令牌注入（跟随宿主改色）
    ├── inject/
    │   ├── mount.js               Shadow DOM 挂载、样式注入、取色接线、宿主节点自愈
    │   └── list-bridge.js         URL ?page= 监听、当前页 bvid 反查、宿主卡片高亮
    ├── styles/
    │   ├── tokens.css             设计令牌：默认兜底值 + 圆角 / 字号（颜色运行时被覆盖）
    │   └── calendar.css           面板与组件样式
    └── app.js                     入口：装配各层 + 加载策略 + 错误降级
```

---

## 三、配色机制：自动跟随宿主页面

日历**不写死配色**。运行时采样宿主页面真实底色后派生整组令牌，宿主将来改色时自动跟随，无需改代码。

**为什么必须读祖先**：面板挂在 `#cc-body .article-v2-wrap.content` 内，该容器自身 `background: rgba(0,0,0,0)`（透明包装层），
真实不透明底色来自祖先 `.cc-content-body.upload-manage.pos-center` 的 `rgb(255,255,255)`。
直接读目标元素只会拿到透明色，配色逻辑必然失效。

**三步流水线**（全部在 `src/theme/host-palette.js`，单一职责）

| 步骤 | 做法 |
| --- | --- |
| 采样 | 从 `COLOR.TARGET_SELECTORS` 命中的容器出发，沿祖先链向上取 `backgroundColor`；遇到 `alpha ≥ 0.9` 即作为基准色源，途中半透明层按 alpha 自下而上合成；一路全透明则按白底兜底 |
| 派生 | 中性色沿用基准色相、饱和度向灰靠拢（`min(baseS × GRAY_PULL, MAX_NEUTRAL_SAT)`）；亮度沿宿主深浅方向偏移 `PANEL_STEP`：浅色宿主调暗一档、深色宿主调亮一档；日格三档用语义绿与派生面板底混合；每档文字按 WCAG 对比度自动选深浅 |
| 注入 | 以 `:host{--bpc-*: ...}` 写入 Shadow DOM 内 `<style id="bpc-host-palette">`，排在 `tokens.css` 的 `<link>` 之后，天然覆盖默认兜底值 |

**自动重采样时机**：页面类名 / 行内样式 / `data-theme` 属性变化（MutationObserver）、系统主题变化、窗口尺寸变化、
挂载点结构变化、宿主节点被 SPA 移除后重插。重采样 200ms 节流，基准色未变时不重写样式；颜色切换走 `calendar.css` 的 180ms 过渡。

**实测效果**

| 宿主真实底色 | 派生面板 | ΔL | 主文字 | 日格 1 / 2 / 3 档 |
| --- | --- | --- | --- | --- |
| `#ffffff`（当前页面） | `#f7f7f7` | −3.1 | `#242424`（对比度 14.5:1） | `#e2eee7` / `#9dd2b5` / `#36a96a` |
| `#121212`（深色宿主） | `#1a1a1a` | +3.1 | `#c7c7c7`（对比度 10.3:1） | `#1c2e24` / `#1f4831` / `#237548` |

即面板始终比宿主底色「近似、略灰一档」：白底得到近白偏灰的面板，深色底反向得到略亮一档的面板。

**调试**：控制台执行 `__BPC_APP__.mounted.palette.getState()`，可看到 `applied / mode / baseHex / source`（`source` 是实际取到的不透明祖先）。

---

## 四、各模块职责与修改入口

| 想改什么 | 改哪里 |
| --- | --- |
| 每页条数、页间间隔、超时、冷却时长 | `src/config/constants.js` → `API` |
| 缓存有效期（默认 12 小时） | `src/config/constants.js` → `STORAGE.TTL_MS` |
| 着色分档阈值（0 / 1 / 2-3 / 4+） | `src/config/constants.js` → `CALENDAR.BUCKETS` |
| 空档判定阈值（默认 3 天） | `src/config/constants.js` → `CALENDAR.GAP_THRESHOLD_DAYS` |
| 取色目标容器、语义色相、派生强度 | `src/config/constants.js` → `COLOR` |
| 配色派生算法（灰化 / 亮度阶梯 / 对比度选字） | `src/theme/host-palette.js` |
| 默认兜底颜色、圆角、字号 | `src/styles/tokens.css` |
| 面板布局与组件外观 | `src/styles/calendar.css` |
| 日格里的角标 / 遮罩 / 文案 | `src/ui/day-cell.js` + `calendar.css` 的 `.bpc-day*` 段 |
| tooltip 里展示哪些字段 | `src/ui/day-cell.js` → `buildDayTooltip` |
| 统计栏指标与文案 | `src/ui/stats-bar.js`；指标算法在 `src/data/aggregator.js` → `stats()` |
| 发布时间取哪个字段 | `src/data/normalizer.js` → `normalizeArchive` |
| 抓取策略（首屏 / 全量 / 增量） | `src/data/fetcher.js`；调度顺序在 `src/app.js` |
| B 站改版导致挂载失败 | `src/config/constants.js` → `SELECTORS` |
| 与列表联动的方式 | `src/inject/list-bridge.js` |

---

## 五、数据流与关键规则

```
app.js 启动
  ├─ inject/mount.js        在 .article-list_wrap 前插入 Shadow DOM 宿主
  ├─ ui/calendar-view.js    构建面板骨架
  ├─ storage/cache-store.js 读缓存 → 有则立刻渲染（不等网络）
  ├─ data/fetcher.js        GET /x/web/archives?pn=..&ps=50&status=pubed,is_pubing,not_pubed
  │                         第 1 页到达 → 立即渲染；其余页串行 +150ms 补齐（带进度条）
  └─ data/aggregator.js     按天聚合 → 日历 / 统计栏 / 空档纹理
```

**必须遵守的两条数据规则**

1. **发布时间取值**
   ```js
   publishTs = dtime > 0 ? dtime : ptime
   ```
   `dtime` 是定时发布时间（未来时间），`ptime` 是投稿提交时间。混用会把定时稿全部错标到投稿那天。
   实现位置：`src/data/normalizer.js`。
2. **定时/待发判定**
   - 设定了定时：`isScheduled = dtime > 0 && dtime >= ptime`
   - 仍未发出（未来时间）：`isPending = publishTs * 1000 > Date.now()`
   只有 `isPending` 的日格才显示橙色角标与半透明遮罩。

**状态码文案**：`0` 开放浏览、`-40` 等待发布、`-2` 退回仅自见、`-4` 已锁定、`-30/-100` 审核中
（映射表在 `normalizer.js` 的 `STATE_TEXT`，遇到新状态码补一行即可）。

---

## 六、风控与降级（这部分不要随意放宽）

`/x/web/archives` 属于高频敏感接口，短时高并发会返回 **HTTP 412 拦截页**（HTML 而非 JSON），
且拦截期间页面自身也加载不出数据，恢复约需 5 分钟。插件采取四道防线：

1. **严格串行**：一次只发一个请求，页间固定 `PAGE_INTERVAL_MS = 150ms`
2. **非 JSON 即熔断**：`api-client.js` 解析失败就写冷却标记并抛 `RiskControlError`，**绝不重试**
3. **冷却期静默**：冷却（默认 10 分钟）内任何同步请求直接跳过，界面展示缓存
4. **缓存优先**：12 小时 TTL 内只做前 2 页增量合并，不做全量；全量只在缓存缺失或过期时触发

面板状态会显示「触发 B 站风控，已停止请求，展示缓存（冷却约 N 分钟）」。
此时不要反复点「同步数据」，等冷却结束即可。

---

## 七、交互一览

| 操作 | 效果 |
| --- | --- |
| `←` / `→` | 上一个月 / 下一个月（焦点在输入框时不触发） |
| `T` 或「本月」按钮 | 回到当前月份 |
| 鼠标悬停日格 | tooltip 展示当日稿件（封面 / 标题 / 时刻 / 定时标记），点标题跳转稿件页 |
| 点击日格 | 面板内展开当日全部稿件；若当日稿件就在当前列表页，对应卡片会被蓝框高亮 |
| 「同步数据」 | 增量拉取前 2 页并与缓存按 bvid 合并 |
| 宿主列表翻页 | 日历自动用虚线框标出当前页涉及的日期（监听 `?page=` 变化） |

---

## 八、缓存与数据存放

- key：`localStorage["bpc:v1:data:{mid}"]`，按账号 mid 隔离（mid 取自可读 cookie `DedeUserID`）
- 结构：`{ schemaVersion, mid, fetchedAt, total, items[] }`
- 有效期：12 小时；过期后先展示旧数据再后台全量刷新
- 清理（控制台执行，把 90286 换成你的 mid）：
  `localStorage.removeItem('bpc:v1:data:90286')`
- 风控冷却标记放在 `sessionStorage["bpc:v1:risk-cooldown"]`，关闭标签页即清除

> `SESSDATA` 是 HttpOnly，插件既读不到也不需要读；`fetch` 走同源请求，浏览器自动带上登录态。

---

## 九、已知限制

1. 只覆盖「视频投稿管理」页，图文稿件走另一套接口，未纳入
2. 全量首刷约 63 页、15~20 秒（受 150ms 限速约束），期间日历只显示最近 50 条，进度条会提示补齐进度
3. 点击日格不会改动宿主列表的筛选（页面本身不支持按日筛选），只做明细展示 + 当前页卡片高亮
4. 页面改版会导致挂载或 bvid 提取失效，改 `SELECTORS` 即可恢复
5. 取色只识别**纯色**背景。若宿主将来改用渐变或背景图承载主区域底色，采样会退到更上层或白底兜底，此时需要把 `COLOR.TARGET_SELECTORS` 指到新的不透明容器

---

## 十、许可与免责

### 许可证：MITNC-1.1

本项目采用 [MIT + No Capture License 1.1（MITNC-1.1）](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)，完整条款见仓库根目录的 `LICENSE` 文件。

- **NC 指「No Capture」，不是 NonCommercial**：个人使用、修改、fork、分发、商用、转售均完全自由
- 唯一限制：对同时满足「用公开作品训练通用 AI 模型」与「对公众施加不对称研究限制，或将前沿模型 VIP 门控给少数人」的主体，不授予本许可项下任何权利；该主体停止此类行为并公开可验证满 30 日后，权利自动恢复
- 属于 source-available 许可，非 OSI 开源许可，与 GPL/AGPL 等 copyleft 许可不兼容
- 把自己的代码粘贴进任意 AI 工具供个人使用，不受本许可限制

> 若要更换许可，直接替换 `LICENSE` 全文即可。`package.json` 的 `license` 字段已按 npm 对自定义许可的规范写法设为 `SEE LICENSE IN LICENSE`，用户脚本头部的 `@license` 同步标注为 MITNC-1.1。

### 免责

纯前端扩展，只在本地读取你自己的稿件列表数据，不向任何第三方发送信息，无后端。
接口字段与风控策略取决于 B 站侧实现，若接口变更需按上文「修改入口」自行适配。
