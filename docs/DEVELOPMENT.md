# 开发文档

面向要修改或二次开发本项目的人。使用方式见 [README](../README.md)。

## 一、分层架构

```
┌─ 配置   config/constants.js       接口参数、分页、限速、TTL、选择器、着色分档、取色配置
├─ 数据   data/normalizer.js        接口字段归一化（发布时间取值规则在此）
│         data/api-client.js        同源 fetch、非 JSON 熔断、冷却
│         data/fetcher.js           首屏 / 全量 / 增量抓取调度
│         data/aggregator.js        按天聚合、空档段、连续更新、最近断更
├─ 存储   storage/cache-store.js    localStorage 读写、schema 版本、bvid 去重合并
├─ 状态   state/store.js            极简发布订阅（setState 广播）
├─ 视图   ui/*                      日格 / 月网格 / tooltip / 图例 / 统计栏 / 明细 / 头部 / 协调层
├─ 主题   theme/host-palette.js     采样宿主底色 → 派生令牌 → 注入 Shadow DOM
├─ 注入   inject/mount.js           Shadow DOM 宿主挂载、样式注入、watchdog 自愈
│         inject/list-bridge.js     ?page= 监听、日期高亮、卡片联动
└─ 样式   styles/tokens.css         默认兜底令牌与非颜色变量
          styles/calendar.css       组件布局与外观
```

## 二、数据流

```
app.js 启动
  ├─ inject/mount.js        在 .article-list_wrap 前插入 Shadow DOM 宿主
  ├─ ui/calendar-view.js    构建面板骨架
  ├─ storage/cache-store.js 读缓存 → 有则立刻渲染（不等网络）
  ├─ data/fetcher.js        GET /x/web/archives?pn=..&ps=50&status=pubed,is_pubing,not_pubed
  │                         第 1 页到达 → 立即渲染；其余页串行 +150ms 补齐（带进度条）
  └─ data/aggregator.js     按天聚合 → 日历 / 统计栏 / 空档纹理
```

## 三、必须遵守的两条数据规则

### 1. 发布时间取值

```js
publishTs = dtime > 0 ? dtime : ptime
```

`dtime` 是定时发布时间（可能是未来时间），`ptime` 是投稿提交时间。混用会把所有定时稿错标到投稿那天。
实现位置：`src/data/normalizer.js`。

### 2. 定时与待发判定

- 设定了定时：`isScheduled = dtime > 0 && dtime >= ptime`
- 仍未发出（未来时间）：`isPending = publishTs * 1000 > Date.now()`

只有 `isPending` 的日格才显示橙色角标与半透明遮罩。

### 状态码文案

`0` 开放浏览、`-40` 等待发布、`-2` 退回仅自见、`-4` 已锁定、`-30/-100` 审核中。
映射表在 `normalizer.js` 的 `STATE_TEXT`，遇到新状态码补一行即可。

## 四、风控与降级（这部分不要随意放宽）

`/x/web/archives` 属于高频敏感接口，短时高并发会返回 **HTTP 412 拦截页**（HTML 而非 JSON），拦截期间页面自身也加载不出数据，恢复约需 5 分钟。插件采取四道防线：

1. **严格串行**：一次只发一个请求，页间固定 `PAGE_INTERVAL_MS = 150ms`
2. **非 JSON 即熔断**：`api-client.js` 解析失败即写冷却标记并抛 `RiskControlError`，**绝不重试**
3. **冷却期静默**：冷却（默认 10 分钟）内任何同步请求直接跳过，界面展示缓存
4. **缓存优先**：12 小时 TTL 内只做前 2 页增量合并，不做全量；全量只在缓存缺失或过期时触发

面板会显示「触发 B 站风控，已停止请求，展示缓存（冷却约 N 分钟）」。此时不要反复点「同步数据」。

## 五、配色机制：自动跟随宿主页面

日历**不写死配色**。运行时采样宿主页面真实底色后派生整组令牌，宿主将来改色时自动跟随，无需改代码。

**为什么必须读祖先**：面板挂在 `#cc-body .article-v2-wrap.content` 内，该容器自身是 `background: rgba(0,0,0,0)` 的透明包装层，真实不透明底色来自祖先 `.cc-content-body.upload-manage.pos-center` 的 `rgb(255,255,255)`。直接读目标元素只会拿到透明色，配色逻辑必然失效。

**三步流水线**（全部在 `src/theme/host-palette.js`，单一职责）

| 步骤 | 做法 |
| --- | --- |
| 采样 | 从 `COLOR.TARGET_SELECTORS` 命中的容器出发，沿祖先链向上取 `backgroundColor`；遇到 `alpha ≥ 0.9` 即作为基准色源，途中半透明层按 alpha 自下而上合成；一路全透明则按白底兜底 |
| 派生 | 中性色沿用基准色相、饱和度向灰靠拢（`min(baseS × GRAY_PULL, MAX_NEUTRAL_SAT)`）；亮度沿宿主深浅方向偏移 `PANEL_STEP`：浅色宿主调暗一档、深色宿主调亮一档；日格三档用语义绿与派生面板底混合；每档文字按 WCAG 对比度自动选深浅 |
| 注入 | 以 `:host{--bpc-*: ...}` 写入 Shadow DOM 内 `<style id="bpc-host-palette">`，排在 `tokens.css` 的 `<link>` 之后，天然覆盖默认兜底值 |

**自动重采样时机**：页面类名 / 行内样式 / `data-theme` 属性变化（MutationObserver）、系统主题变化、窗口尺寸变化、挂载点结构变化、宿主节点被 SPA 移除后重插。重采样 200ms 节流，基准色未变时不重写样式；颜色切换走 `calendar.css` 的 180ms 过渡。

**实测效果**

| 宿主真实底色 | 派生面板 | ΔL | 主文字 | 日格 1 / 2 / 3 档 |
| --- | --- | --- | --- | --- |
| `#ffffff`（当前页面） | `#f7f7f7` | −3.1 | `#242424`（14.5:1） | `#e2eee7` / `#9dd2b5` / `#36a96a` |
| `#121212`（深色宿主） | `#1a1a1a` | +3.1 | `#c7c7c7`（10.3:1） | `#1c2e24` / `#1f4831` / `#237548` |

即面板始终比宿主底色「近似、略灰一档」：白底得到近白偏灰的面板，深色底反向得到略亮一档的面板。

## 六、各模块职责与修改入口

| 想改什么 | 改哪里 |
| --- | --- |
| 每页条数、页间间隔、超时、冷却时长 | `src/config/constants.js` → `API` |
| 缓存有效期（默认 12 小时） | `src/config/constants.js` → `STORAGE.TTL_MS` |
| 着色分档阈值（0 / 1 / 2-3 / 4+） | `src/config/constants.js` → `CALENDAR.BUCKETS` |
| 空档判定阈值（默认 3 天） | `src/config/constants.js` → `CALENDAR.GAP_THRESHOLD_DAYS` |
| 取色目标容器、语义色相、派生强度 | `src/config/constants.js` → `COLOR` |
| 配色派生算法 | `src/theme/host-palette.js` |
| 默认兜底颜色、圆角、字号 | `src/styles/tokens.css` |
| 面板布局与组件外观 | `src/styles/calendar.css` |
| 日格角标 / 遮罩 / 文案 | `src/ui/day-cell.js` + `calendar.css` 的 `.bpc-day*` 段 |
| tooltip 展示哪些字段 | `src/ui/day-cell.js` → `buildDayTooltip` |
| 统计栏指标与文案 | `src/ui/stats-bar.js`；算法在 `src/data/aggregator.js` → `stats()` |
| 发布时间取哪个字段 | `src/data/normalizer.js` → `normalizeArchive` |
| 抓取策略（首屏 / 全量 / 增量） | `src/data/fetcher.js`；调度顺序在 `src/app.js` |
| B 站改版导致挂载失败 | `src/config/constants.js` → `SELECTORS` |
| 与列表联动的方式 | `src/inject/list-bridge.js` |

## 七、缓存与数据结构

- key：`localStorage["bpc:v1:"]`，按账号 mid 隔离（mid 取自可读 cookie `DedeUserID`）
- 结构：`{ schemaVersion, mid, fetchedAt, total, items[] }`
- 有效期：12 小时；过期后先展示旧数据再后台全量刷新
- 风控冷却标记放在 `sessionStorage["bpc:v1:risk-cooldown"]`，关闭标签页即清除

> `SESSDATA` 是 HttpOnly，插件既读不到也不需要读；`fetch` 走同源请求，浏览器自动带上登录态。

## 八、构建用户脚本

```bash
npm run build
```

`scripts/build-userscript.js` 会按依赖顺序合并 `src` 下全部模块，内联两个 CSS，生成带 UserScript 头部的单文件产物到 `dist/`。头部 `@grant` 必须保持 `none`，否则无法用同源 `fetch` 携带登录态。

## 九、CI 与发布流程

仓库自带两个 GitHub Actions 工作流，配合 `npm run verify` 做发布前把关。

### 工作流

| 文件 | 触发条件 | 作用 |
| --- | --- | --- |
| `.github/workflows/ci.yml` | push / PR 到 `main`，或手动触发 | 语法检查 → 构建 → 校验一致性 → 上传产物 |
| `.github/workflows/release.yml` | 推送 `v*` tag，或手动指定 tag | 构建 → 校验 tag 与版本一致 → 发布 Release 并附 `.user.js` |

两个工作流都不依赖第三方发布 Action，发布用的是 runner 自带的 `gh` CLI 和仓库内置 `GITHUB_TOKEN`，不需要往仓库里放 PAT。

构建是**可复现**的：产物头部不写构建时间，同样的 `src/` 一定生成逐字节相同的 `dist/`。因此 CI 会用 `git status --porcelain dist/` 检查提交上来的产物是否与源码同步——如果改了 `src/` 却忘了重新构建提交，CI 会直接失败。

### 发版步骤

```bash
# 1. 改版本号（package.json 与 manifest.json 必须同步）
# 2. 构建并本地校验
npm run build
npm run verify -- --tag=v1.0.1

# 3. 提交并打 tag
git add -A
git commit -m "chore: release v1.0.1"
git tag v1.0.1
git push origin main --tags
```

推送 tag 后，Release 会自动创建并挂上 `dist/bilibili-publish-calendar-<version>.user.js`。如果 tag 与 `package.json` 版本不一致，工作流会在校验步骤直接失败，不会发出错版附件。

想重跑某次发布，在 Actions 里手动触发 `发布用户脚本` 并填同一个 tag，会对已存在的 Release 覆盖附件（`gh release upload --clobber`）。

### verify 脚本校验了什么

`scripts/verify.js` 零依赖，本地和 CI 执行的是同一份逻辑：

1. `package.json` 与 `manifest.json` 版本一致
2. `manifest` 声明的 JS 与 `src/` 磁盘文件双向一一对应，且 `src/app.js` 必须排在最后
3. `host-palette.js` 早于 `mount.js`（取色先于挂载）
4. `web_accessible_resources` 声明的 CSS 与 `src/styles/` 一致
5. `dist` 产物存在，UserScript 头部字段齐全，`@grant` 必须是 `none`
6. 产物内已内联全部 22 个模块和 2 个 CSS
7. 传入 `--tag=` 时校验 tag 与版本号匹配

工作流另外用 `git status --porcelain dist/` 校验已提交产物与源码同步（构建可复现，此项才能成立）。

任何一项不通过都会返回非零退出码，CI 随之失败。

## 十、已知限制

1. 只覆盖「视频投稿管理」页，图文稿件走另一套接口，未纳入
2. 全量首刷约 63 页、15~20 秒（受 150ms 限速约束），期间日历只显示最近 50 条
3. 点击日格不会改动宿主列表筛选，只做明细展示 + 当前页卡片高亮
4. 页面改版会导致挂载或 bvid 提取失效，改 `SELECTORS` 即可恢复
5. 取色只识别**纯色**背景。若宿主改用渐变或背景图承载主区域底色，采样会退到更上层或白底兜底，此时需把 `COLOR.TARGET_SELECTORS` 指到新的不透明容器
