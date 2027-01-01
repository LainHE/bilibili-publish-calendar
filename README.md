# 哔哩哔哩创作中心 · 发布日历

[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

在哔哩哔哩创作中心「上传管理」页顶部插入一块日历面板，按天展示你**全部投稿**（已发布 + 定时待发的未来稿件）的发布时间。日格深浅即当日更新数量，连续多日没更新的空档会打上斜纹，一眼就能看出自己的更新频率、哪天漏发了。

![发布日历面板预览](docs/images/calendar-preview.png)

## 安装

### 方式一：用户脚本（推荐）

装一次即可，不需要长期占用本地目录。

1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)
2. 下载脚本：到 [Releases](https://github.com/LainHE/bilibili-publish-calendar/releases/latest) 取最新的 `.user.js`，或直接使用仓库内的 [dist/bilibili-publish-calendar-1.0.0.user.js](./dist/bilibili-publish-calendar-1.0.0.user.js)
3. 把这个 `.user.js` 文件直接拖进浏览器窗口，Tampermonkey 会弹出安装页，点「安装」
4. 打开 <https://member.bilibili.com/platform/upload-manager/article>

升级：把 `package.json` 与 `manifest.json` 的版本号一起改掉，推一个 `v*` tag，GitHub Actions 会自动构建并把新的 `.user.js` 挂到 Release 附件；下载后拖进浏览器覆盖即可。发版细节见 [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md)。

### 方式二：浏览器扩展

适合想自己改代码、边调边看的场景。

1. 地址栏打开 `edge://extensions`（Chrome 用 `chrome://extensions`）
2. 打开「开发人员模式」
3. 点「加载解压缩的扩展」，选择本仓库目录（含 `manifest.json` 的那一层）
4. 打开或刷新创作中心的上传管理页

> 扩展方式需要一直保留这个目录，移动或删除它扩展就会失效。

## 功能

- **日格着色**：按当日发布条数分四档 —— 0 篇 / 1 篇 / 2-3 篇 / 4 篇以上，深浅即更新密度
- **定时稿件标记**：未来才发布的稿件单独加橙色角标与半透明遮罩，排期一目了然
- **空档检测**：连续 3 天以上无发布自动打斜纹，悬停显示距上次发布已过多少天
- **四项指标**：今日发布 / 本月合计 / 连续更新 / 最近断更
- **悬停详情**：展示当日稿件封面、标题、发布时间，点标题直接跳转稿件页
- **点击反查**：点击日格展开当日全部稿件；若稿件就在当前列表页，对应卡片自动高亮
- **配色自动跟随**：运行时采样宿主页面底色派生配色，B 站改版换色也不用手动改
- **样式隔离**：面板跑在 Shadow DOM 内，既不污染宿主样式，也不被宿主样式影响

## 使用

| 操作 | 效果 |
| --- | --- |
| `←` / `→` | 上一个月 / 下一个月（焦点在输入框时不触发） |
| `T` 或「本月」按钮 | 回到当前月份 |
| 鼠标悬停日格 | tooltip 展示当日稿件（封面 / 标题 / 时刻 / 定时标记） |
| 点击日格 | 面板内展开当日全部稿件，并高亮列表中对应卡片 |
| 「同步数据」 | 增量拉取前 2 页，与缓存按 bvid 合并 |
| 宿主列表翻页 | 日历用虚线框标出当前页涉及的日期 |

## 数据与缓存

- 稿件数据缓存在 `localStorage`，key 为 `bpc}`，按账号隔离，有效期 12 小时
- 过期后先展示旧数据，再在后台静默刷新，不会卡界面
- 需要清空时在控制台执行：

  ```js
  Object.keys(localStorage).filter(k => k.startsWith('bpc:')).forEach(k => localStorage.removeItem(k))
  ```

- 插件全程走同源 `fetch`，登录态由浏览器自动携带；不读取、不存储任何登录凭据

## 常见问题

**首次打开要等很久？**
全量稿件需要翻页抓取（约 63 页），受 150ms 请求间隔限制约 15~20 秒。首屏会先渲染第 1 页数据，其余在后台补齐并显示进度。12 小时内再打开是秒开的。

**提示触发风控怎么办？**
说明短时间请求过多，B 站返回了 412 拦截页。插件会立刻停止请求并进入冷却，改用缓存展示。此时不要反复点「同步数据」，等冷却结束（约 5~10 分钟）会自动恢复。

**日历没有出现？**
1. 确认地址是 `member.bilibili.com/platform/upload-manager/article`
2. 扩展方式确认已点「重新加载」；用户脚本方式确认 Tampermonkey 图标显示脚本已启用
3. 打开 F12 控制台，看是否有带 `[BPC]` 前缀的报错

**日历颜色和页面不搭？**
正常情况会自动匹配。若 B 站改用渐变或背景图承载主区域底色，需要把 `COLOR.TARGET_SELECTORS` 指到新的不透明容器，详见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 自定义

| 想改什么 | 改哪里 |
| --- | --- |
| 每页条数、请求间隔、冷却时长 | `src/config/constants.js` → `API` |
| 缓存有效期（默认 12 小时） | `src/config/constants.js` → `STORAGE.TTL_MS` |
| 着色分档阈值 | `src/config/constants.js` → `CALENDAR.BUCKETS` |
| 空档判定天数（默认 3 天） | `src/config/constants.js` → `CALENDAR.GAP_THRESHOLD_DAYS` |
| 取色目标容器、派生强度 | `src/config/constants.js` → `COLOR` |
| 兜底颜色、圆角、字号 | `src/styles/tokens.css` |
| 面板布局与组件外观 | `src/styles/calendar.css` |
| B 站改版导致挂载失败 | `src/config/constants.js` → `SELECTORS` |

改完源码后重新构建用户脚本：

```bash
npm run build
```

扩展方式不需要构建，直接点「重新加载」即可生效。

## 项目结构

```
bilibili-publish-calendar/
├── manifest.json            # Edge / Chrome MV3 扩展清单
├── src/                     # 22 个 JS 模块 + 2 个 CSS，扩展与用户脚本共用
├── scripts/
│   └── build-userscript.js  # 把 src 打包成单文件用户脚本
├── dist/                    # 构建产物
└── docs/
    ├── DEVELOPMENT.md       # 架构、数据流、风控、配色机制
    └── images/
```

## 开发

页面控制台可直接查看运行状态：

```js
__BPC_APP__.store.getState()              // 当前状态与稿件数据
__BPC_APP__.mounted.palette.getState()    // 配色采样结果
```

架构分层、数据流、风控策略与配色派生算法见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 已知限制

1. 只覆盖「视频投稿管理」页，图文稿件走另一套接口，未纳入
2. 全量首刷约 15~20 秒，期间日历先显示最近 50 条
3. 点击日格不会改动宿主列表的筛选，只做明细展示与当前页卡片高亮
4. 页面改版会导致挂载或 bvid 提取失效，改 `SELECTORS` 可恢复
5. 取色只识别**纯色**背景，渐变或背景图需调整取色目标容器

## 许可证

本项目采用 [MIT + No Capture License 1.1（MITNC-1.1）](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)，完整条款见 [LICENSE](./LICENSE)。

- **NC 指「No Capture」，不是 NonCommercial**：个人使用、修改、fork、分发、商用、转售均完全自由
- 唯一限制：对同时满足「用公开作品训练通用 AI 模型」与「对公众施加不对称研究限制，或将前沿模型 VIP 门控给少数人」的主体，不授予本许可项下任何权利；该主体停止此类行为并公开可验证满 30 日后，权利自动恢复
- 属于 source-available 许可，非 OSI 开源许可，与 GPL/AGPL 等 copyleft 许可不兼容
- 把自己的代码粘贴进任意 AI 工具供个人使用，不受本限制

## 免责

纯前端工具，只在你自己的浏览器里读取你自己的稿件列表，无后端、不向任何第三方发送数据。
接口字段与风控策略取决于 B 站侧实现，若接口变更请按上文「自定义」自行适配。
本项目与哔哩哔哩官方无关。
