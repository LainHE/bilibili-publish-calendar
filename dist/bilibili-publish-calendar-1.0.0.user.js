// ==UserScript==
// @name         B站创作中心 · 发布日历
// @namespace    https://github.com/LainHE/bilibili-publish-calendar
// @version      1.0.0
// @description  在哔哩哔哩创作中心上传管理页新增发布日历视图，按日展示全部投稿（含定时待发）的发布时间，并提示漏发空档。
// @author       bilibili-publish-calendar
// @license      MITNC-1.1 (see LICENSE)
// @match        https://member.bilibili.com/platform/upload-manager/article*
// @run-at       document-idle
// @grant        none
// @noframes
// @compatible   chrome, edge, firefox
// ==/UserScript==

/*!
 * B站创作中心 · 发布日历 v1.0.0 · 单文件用户脚本（Tampermonkey / Violentmonkey）
 * 由 scripts/build-userscript.js 于 2027-01-01 20:37:39 自动生成
 * 源码在 src/ 下按功能分模块，请改 src/ 后重新构建，不要直接编辑本文件
 * 模块顺序与 manifest.json 的 content_scripts[0].js 完全一致（共 22 个）
 */

(function () {
  'use strict';

  // ---------- 重复注入保护：同一页面被重复执行时直接退出，避免两套日历抢同一个锚点 ----------
  if (globalThis.__BPC_APP__) {
    return;
  }

  // ---------- 内联样式（构建时嵌入，运行时写入 Shadow DOM，不发起任何外部请求）----------
  (globalThis.BPC = globalThis.BPC || {}).INLINE_STYLES = {
    "src/styles/tokens.css": "/* SPDX-License-Identifier: LicenseRef-MITNC-1.1\r\n * Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE */\r\n\r\n/**\r\n * 设计令牌（Design Tokens）\r\n *\r\n * 职责划分：\r\n * - 本文件只保留「默认兜底值」与非颜色令牌（字体 / 圆角 / 阴影 / 字号 / 行高）\r\n * - 颜色令牌的运行时真实值由 src/theme/host-palette.js 采样宿主底色后派生，\r\n *   以 :host{--bpc-*: ...} 注入 Shadow DOM，覆盖本文件的默认值\r\n * - 因此宿主页面将来改色时，日历自动跟随，通常不需要改本文件\r\n * - 完全取不到色（宿主环境无 getComputedStyle）时，回落到本文件的默认值\r\n *\r\n * 修改入口：\r\n * - 默认兜底色 / 圆角 / 字号 → 本文件\r\n * - 派生算法与语义色相       → src/theme/host-palette.js + config/constants.js 的 COLOR\r\n *\r\n * 不再使用 data-theme 硬编码深色：宿主页面实测不响应 prefers-color-scheme，\r\n * 深浅完全由采样到的真实底色决定，data-theme 仅作为调试标记保留。\r\n */\r\n\r\n:host {\r\n  all: initial;\r\n  display: block;\r\n}\r\n\r\n:host {\r\n  --bpc-font: -apple-system, BlinkMacSystemFont, \"Segoe UI\", \"Microsoft YaHei\", \"PingFang SC\",\r\n    \"Hiragino Sans GB\", Arial, sans-serif;\r\n  --bpc-font-mono: \"SFMono-Regular\", Consolas, \"Liberation Mono\", Menlo, monospace;\r\n\r\n  /* 面 / 边 / 线 —— 兜底为「比纯白略灰一档」的中性浅色 */\r\n  --bpc-bg: #f8f8f9;\r\n  --bpc-bg-soft: #f2f3f4;\r\n  --bpc-bg-softer: #f5f6f7;\r\n  --bpc-border: #e7e9ec;\r\n  --bpc-border-strong: #d8dbe0;\r\n  --bpc-divider: #eceef1;\r\n  --bpc-tooltip-bg: #fdfdfe;\r\n\r\n  /* 文字主次（三级） */\r\n  --bpc-text: #18191c;\r\n  --bpc-text-sub: #61666d;\r\n  --bpc-text-faint: #9499a0;\r\n\r\n  /* 品牌色：今日描边 / 悬停高亮 */\r\n  --bpc-brand: #00aeec;\r\n  --bpc-brand-weak: rgba(0, 174, 236, 0.12);\r\n\r\n  /* 日格分档着色：0 / 1 / 2-3 / 4+ */\r\n  --bpc-level-0: #f5f6f7;\r\n  --bpc-level-1: #e3f6ea;\r\n  --bpc-level-2: #a9e3c0;\r\n  --bpc-level-3: #48bd73;\r\n\r\n  --bpc-level-0-text: #9499a0;\r\n  --bpc-level-1-text: #1b7f47;\r\n  --bpc-level-2-text: #14663a;\r\n  --bpc-level-3-text: #ffffff;\r\n\r\n  /* 定时待发角标 / 空档与断更提示 */\r\n  --bpc-pending: #ff8f1f;\r\n  --bpc-pending-soft: rgba(255, 143, 31, 0.18);\r\n  --bpc-warn: #f04a4a;\r\n  --bpc-good: #21a05a;\r\n\r\n  /* 空档段纹理 */\r\n  --bpc-gap-line: rgba(148, 153, 160, 0.42);\r\n  --bpc-gap-bg: rgba(148, 153, 160, 0.1);\r\n\r\n  --bpc-radius-sm: 6px;\r\n  --bpc-radius: 10px;\r\n  --bpc-radius-lg: 14px;\r\n\r\n  --bpc-shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.05);\r\n  --bpc-shadow: 0 8px 28px rgba(0, 0, 0, 0.14);\r\n\r\n  --bpc-fs-xs: 11px;\r\n  --bpc-fs-sm: 12px;\r\n  --bpc-fs-md: 13px;\r\n  --bpc-fs-lg: 16px;\r\n\r\n  --bpc-day-height: 54px;\r\n\r\n  color: var(--bpc-text);\r\n  font-family: var(--bpc-font);\r\n  font-size: var(--bpc-fs-md);\r\n  line-height: 1.5;\r\n}",
    "src/styles/calendar.css": "/* SPDX-License-Identifier: LicenseRef-MITNC-1.1\r\n * Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE */\r\n\r\n/**\r\n * 面板结构与组件样式\r\n *\r\n * 仅在 Shadow DOM 内生效，不会影响宿主页面。\r\n * 布局：header → progress → grid → legend → stats → detail → footer\r\n *\r\n * 颜色全部走 tokens.css 的 --bpc-* 变量，其运行时真实值由\r\n * src/theme/host-palette.js 采样宿主底色后注入（本文件不写任何具体色值）。\r\n */\r\n\r\n[hidden] {\r\n  display: none !important;\r\n}\r\n\r\n*,\r\n*::before,\r\n*::after {\r\n  box-sizing: border-box;\r\n}\r\n\r\n/* 宿主改色 / 重采样时颜色平滑过渡（不含位移与尺寸，避免影响交互） */\r\n.bpc-panel,\r\n.bpc-day,\r\n.bpc-tooltip,\r\n.bpc-tag,\r\n.bpc-legend__swatch,\r\n.bpc-stats__item {\r\n  transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease;\r\n}\r\n\r\n.bpc-panel {\r\n  display: block;\r\n  width: 100%;\r\n  padding: 14px 16px 12px;\r\n  margin: 0;\r\n  background: var(--bpc-bg);\r\n  border: 1px solid var(--bpc-border);\r\n  border-radius: var(--bpc-radius-lg);\r\n  box-shadow: var(--bpc-shadow-sm);\r\n  color: var(--bpc-text);\r\n  font-family: var(--bpc-font);\r\n  font-size: var(--bpc-fs-md);\r\n}\r\n\r\n/* ------------------------------ 头部 ------------------------------ */\r\n\r\n.bpc-header {\r\n  display: flex;\r\n  align-items: center;\r\n  justify-content: space-between;\r\n  gap: 12px;\r\n  flex-wrap: wrap;\r\n}\r\n\r\n.bpc-header__brand {\r\n  display: flex;\r\n  align-items: center;\r\n  gap: 8px;\r\n  min-width: 0;\r\n}\r\n\r\n.bpc-header__dot {\r\n  width: 8px;\r\n  height: 8px;\r\n  border-radius: 50%;\r\n  background: var(--bpc-brand);\r\n  flex: none;\r\n}\r\n\r\n.bpc-header__title {\r\n  font-size: var(--bpc-fs-lg);\r\n  font-weight: 600;\r\n  letter-spacing: 0.2px;\r\n}\r\n\r\n.bpc-status {\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n  max-width: 340px;\r\n  overflow: hidden;\r\n  text-overflow: ellipsis;\r\n  white-space: nowrap;\r\n}\r\n\r\n.bpc-status[data-tone=\"warn\"] {\r\n  color: var(--bpc-warn);\r\n}\r\n\r\n.bpc-header__month {\r\n  display: flex;\r\n  align-items: center;\r\n  gap: 6px;\r\n}\r\n\r\n.bpc-header__label {\r\n  min-width: 108px;\r\n  text-align: center;\r\n  font-size: var(--bpc-fs-md);\r\n  font-weight: 600;\r\n  color: var(--bpc-text);\r\n  font-variant-numeric: tabular-nums;\r\n}\r\n\r\n.bpc-header__actions {\r\n  display: flex;\r\n  align-items: center;\r\n  gap: 8px;\r\n}\r\n\r\n.bpc-btn {\r\n  appearance: none;\r\n  border: 1px solid var(--bpc-border-strong);\r\n  background: var(--bpc-bg);\r\n  color: var(--bpc-text);\r\n  font-family: var(--bpc-font);\r\n  font-size: var(--bpc-fs-sm);\r\n  line-height: 1;\r\n  padding: 6px 10px;\r\n  border-radius: var(--bpc-radius-sm);\r\n  cursor: pointer;\r\n  transition: background-color 0.15s, border-color 0.15s, color 0.15s;\r\n}\r\n\r\n.bpc-btn:hover {\r\n  border-color: var(--bpc-brand);\r\n  color: var(--bpc-brand);\r\n}\r\n\r\n.bpc-btn:disabled {\r\n  opacity: 0.55;\r\n  cursor: default;\r\n  border-color: var(--bpc-border-strong);\r\n  color: var(--bpc-text-faint);\r\n}\r\n\r\n.bpc-btn--icon {\r\n  padding: 4px 9px;\r\n  font-size: 15px;\r\n  line-height: 1;\r\n}\r\n\r\n.bpc-btn--primary {\r\n  background: var(--bpc-brand);\r\n  border-color: var(--bpc-brand);\r\n  color: #fff;\r\n}\r\n\r\n.bpc-btn--primary:hover {\r\n  background: var(--bpc-brand);\r\n  color: #fff;\r\n  filter: brightness(1.06);\r\n}\r\n\r\n.bpc-btn--ghost {\r\n  background: transparent;\r\n  border-color: transparent;\r\n  color: var(--bpc-text-sub);\r\n}\r\n\r\n.bpc-btn--ghost:hover {\r\n  background: var(--bpc-brand-weak);\r\n  border-color: transparent;\r\n  color: var(--bpc-brand);\r\n}\r\n\r\n/* ------------------------------ 进度条 ------------------------------ */\r\n\r\n.bpc-progress {\r\n  display: flex;\r\n  align-items: center;\r\n  gap: 10px;\r\n  margin-top: 10px;\r\n}\r\n\r\n.bpc-progress__track {\r\n  flex: 1;\r\n  height: 4px;\r\n  border-radius: 999px;\r\n  background: var(--bpc-bg-soft);\r\n  overflow: hidden;\r\n}\r\n\r\n.bpc-progress__bar {\r\n  width: 0;\r\n  height: 100%;\r\n  border-radius: 999px;\r\n  background: var(--bpc-brand);\r\n  transition: width 0.2s ease;\r\n}\r\n\r\n.bpc-progress__text {\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n  font-variant-numeric: tabular-nums;\r\n  white-space: nowrap;\r\n}\r\n\r\n/* ------------------------------ 网格 ------------------------------ */\r\n\r\n.bpc-grid {\r\n  display: grid;\r\n  grid-template-columns: repeat(7, minmax(0, 1fr));\r\n  gap: 6px;\r\n  margin-top: 12px;\r\n}\r\n\r\n.bpc-grid__week {\r\n  display: contents;\r\n}\r\n\r\n.bpc-weekcell {\r\n  text-align: center;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n  padding: 2px 0 4px;\r\n  user-select: none;\r\n}\r\n\r\n.bpc-weekcell--weekend {\r\n  color: var(--bpc-text-sub);\r\n}\r\n\r\n.bpc-grid__placeholder {\r\n  grid-column: 1 / -1;\r\n  padding: 26px 0;\r\n  text-align: center;\r\n  font-size: var(--bpc-fs-sm);\r\n  color: var(--bpc-text-faint);\r\n}\r\n\r\n/* ------------------------------ 日格 ------------------------------ */\r\n\r\n.bpc-day {\r\n  position: relative;\r\n  min-height: var(--bpc-day-height);\r\n  padding: 4px 6px;\r\n  border-radius: var(--bpc-radius-sm);\r\n  background: var(--bpc-level-0);\r\n  border: 1px solid transparent;\r\n  cursor: pointer;\r\n  user-select: none;\r\n  overflow: hidden;\r\n  transition: transform 0.12s ease, border-color 0.15s ease, box-shadow 0.15s ease;\r\n}\r\n\r\n.bpc-day:hover {\r\n  border-color: var(--bpc-brand);\r\n  box-shadow: var(--bpc-shadow-sm);\r\n}\r\n\r\n.bpc-day__num {\r\n  display: block;\r\n  font-size: var(--bpc-fs-sm);\r\n  font-weight: 600;\r\n  color: var(--bpc-level-0-text);\r\n  font-variant-numeric: tabular-nums;\r\n  line-height: 1.2;\r\n}\r\n\r\n.bpc-day__count {\r\n  position: absolute;\r\n  right: 5px;\r\n  bottom: 3px;\r\n  font-size: var(--bpc-fs-xs);\r\n  font-weight: 700;\r\n  font-variant-numeric: tabular-nums;\r\n  color: var(--bpc-level-0-text);\r\n}\r\n\r\n.bpc-day--level-1 {\r\n  background: var(--bpc-level-1);\r\n}\r\n.bpc-day--level-1 .bpc-day__num,\r\n.bpc-day--level-1 .bpc-day__count {\r\n  color: var(--bpc-level-1-text);\r\n}\r\n\r\n.bpc-day--level-2 {\r\n  background: var(--bpc-level-2);\r\n}\r\n.bpc-day--level-2 .bpc-day__num,\r\n.bpc-day--level-2 .bpc-day__count {\r\n  color: var(--bpc-level-2-text);\r\n}\r\n\r\n.bpc-day--level-3 {\r\n  background: var(--bpc-level-3);\r\n}\r\n.bpc-day--level-3 .bpc-day__num,\r\n.bpc-day--level-3 .bpc-day__count {\r\n  color: var(--bpc-level-3-text);\r\n}\r\n\r\n.bpc-day--outside {\r\n  opacity: 0.4;\r\n}\r\n\r\n/* 今日：加粗边框 + 右上角圆点 */\r\n.bpc-day--today {\r\n  border-color: var(--bpc-brand);\r\n  box-shadow: inset 0 0 0 1px var(--bpc-brand);\r\n}\r\n\r\n.bpc-day--today .bpc-day__num {\r\n  color: var(--bpc-brand);\r\n}\r\n\r\n.bpc-day--today::after {\r\n  content: \"\";\r\n  position: absolute;\r\n  top: 4px;\r\n  right: 4px;\r\n  width: 5px;\r\n  height: 5px;\r\n  border-radius: 50%;\r\n  background: var(--bpc-brand);\r\n}\r\n\r\n/* 当前列表页涉及的日期：虚线描边 */\r\n.bpc-day--linked {\r\n  outline: 1.5px dashed var(--bpc-brand);\r\n  outline-offset: -2px;\r\n}\r\n\r\n/* 点击选中 */\r\n.bpc-day--selected {\r\n  border-color: var(--bpc-text);\r\n  box-shadow: inset 0 0 0 1.5px var(--bpc-text);\r\n}\r\n\r\n/* 定时待发：角标 + 半透明渐变遮罩 */\r\n.bpc-day--pending .bpc-day__veil {\r\n  position: absolute;\r\n  inset: 0;\r\n  border-radius: inherit;\r\n  pointer-events: none;\r\n  background: linear-gradient(180deg, rgba(255, 143, 31, 0) 38%, var(--bpc-pending-soft) 100%);\r\n}\r\n\r\n.bpc-day__flag {\r\n  position: absolute;\r\n  right: 0;\r\n  bottom: 0;\r\n  width: 0;\r\n  height: 0;\r\n  border-left: 10px solid transparent;\r\n  border-bottom: 10px solid var(--bpc-pending);\r\n  pointer-events: none;\r\n}\r\n\r\n/* 空档：斜线纹理（连续 N 天以上无发布） */\r\n.bpc-day--gap {\r\n  background-color: var(--bpc-bg-softer);\r\n  background-image: repeating-linear-gradient(\r\n    45deg,\r\n    var(--bpc-gap-line) 0,\r\n    var(--bpc-gap-line) 1px,\r\n    transparent 1px,\r\n    transparent 6px\r\n  );\r\n}\r\n\r\n.bpc-day__gapdot {\r\n  position: absolute;\r\n  left: 6px;\r\n  bottom: 1px;\r\n  font-size: 14px;\r\n  line-height: 1;\r\n  color: var(--bpc-text-faint);\r\n}\r\n\r\n/* ------------------------------ 图例 ------------------------------ */\r\n\r\n.bpc-legend {\r\n  display: flex;\r\n  flex-wrap: wrap;\r\n  align-items: center;\r\n  gap: 10px 14px;\r\n  margin-top: 12px;\r\n  padding-top: 10px;\r\n  border-top: 1px dashed var(--bpc-border);\r\n}\r\n\r\n.bpc-legend__item {\r\n  display: inline-flex;\r\n  align-items: center;\r\n  gap: 5px;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-sub);\r\n}\r\n\r\n.bpc-swatch {\r\n  width: 12px;\r\n  height: 12px;\r\n  border-radius: 3px;\r\n  border: 1px solid var(--bpc-border);\r\n  flex: none;\r\n}\r\n\r\n.bpc-swatch--level-0 {\r\n  background: var(--bpc-level-0);\r\n}\r\n.bpc-swatch--level-1 {\r\n  background: var(--bpc-level-1);\r\n}\r\n.bpc-swatch--level-2 {\r\n  background: var(--bpc-level-2);\r\n}\r\n.bpc-swatch--level-3 {\r\n  background: var(--bpc-level-3);\r\n}\r\n\r\n.bpc-swatch--today {\r\n  background: var(--bpc-bg);\r\n  border: 1.5px solid var(--bpc-brand);\r\n}\r\n\r\n.bpc-swatch--pending {\r\n  background: linear-gradient(180deg, var(--bpc-bg) 40%, var(--bpc-pending) 100%);\r\n  border-color: var(--bpc-pending);\r\n}\r\n\r\n.bpc-swatch--gap {\r\n  background-color: var(--bpc-bg-softer);\r\n  background-image: repeating-linear-gradient(\r\n    45deg,\r\n    var(--bpc-gap-line) 0,\r\n    var(--bpc-gap-line) 1px,\r\n    transparent 1px,\r\n    transparent 5px\r\n  );\r\n}\r\n\r\n.bpc-swatch--linked {\r\n  border: 1.5px dashed var(--bpc-brand);\r\n  background: var(--bpc-bg);\r\n}\r\n\r\n/* ------------------------------ 统计栏 ------------------------------ */\r\n\r\n.bpc-stats {\r\n  display: grid;\r\n  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));\r\n  gap: 8px;\r\n  margin-top: 12px;\r\n}\r\n\r\n.bpc-metric {\r\n  padding: 8px 10px;\r\n  border-radius: var(--bpc-radius-sm);\r\n  background: var(--bpc-bg-soft);\r\n}\r\n\r\n.bpc-metric__value {\r\n  display: flex;\r\n  align-items: baseline;\r\n  gap: 2px;\r\n  font-size: 20px;\r\n  font-weight: 700;\r\n  line-height: 1.1;\r\n  font-variant-numeric: tabular-nums;\r\n  color: var(--bpc-text);\r\n}\r\n\r\n.bpc-metric__unit {\r\n  font-size: var(--bpc-fs-xs);\r\n  font-weight: 500;\r\n  color: var(--bpc-text-sub);\r\n}\r\n\r\n.bpc-metric__label {\r\n  margin-top: 2px;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-sub);\r\n}\r\n\r\n.bpc-metric__extra {\r\n  margin-top: 1px;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n}\r\n\r\n.bpc-metric--good .bpc-metric__value {\r\n  color: var(--bpc-good);\r\n}\r\n\r\n.bpc-metric--warn .bpc-metric__value {\r\n  color: var(--bpc-warn);\r\n}\r\n\r\n/* ------------------------------ 明细面板 ------------------------------ */\r\n\r\n.bpc-detail {\r\n  margin-top: 12px;\r\n  border-top: 1px dashed var(--bpc-border);\r\n  padding-top: 10px;\r\n}\r\n\r\n.bpc-detail__head {\r\n  display: flex;\r\n  align-items: center;\r\n  justify-content: space-between;\r\n  gap: 10px;\r\n}\r\n\r\n.bpc-detail__title {\r\n  font-size: var(--bpc-fs-sm);\r\n  font-weight: 600;\r\n  color: var(--bpc-text);\r\n}\r\n\r\n.bpc-detail__empty,\r\n.bpc-detail__row {\r\n  font-size: var(--bpc-fs-sm);\r\n  color: var(--bpc-text-sub);\r\n}\r\n\r\n.bpc-detail__empty {\r\n  padding: 10px 0 2px;\r\n}\r\n\r\n.bpc-detail__list {\r\n  list-style: none;\r\n  margin: 8px 0 0;\r\n  padding: 0;\r\n  max-height: 220px;\r\n  overflow-y: auto;\r\n}\r\n\r\n.bpc-detail__row {\r\n  display: flex;\r\n  align-items: center;\r\n  gap: 8px;\r\n  padding: 5px 0;\r\n  border-bottom: 1px solid var(--bpc-border);\r\n}\r\n\r\n.bpc-detail__row:last-child {\r\n  border-bottom: none;\r\n}\r\n\r\n.bpc-detail__time {\r\n  flex: none;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n  font-variant-numeric: tabular-nums;\r\n  width: 40px;\r\n}\r\n\r\n.bpc-detail__link {\r\n  flex: 1;\r\n  min-width: 0;\r\n  color: var(--bpc-text);\r\n  text-decoration: none;\r\n  overflow: hidden;\r\n  text-overflow: ellipsis;\r\n  white-space: nowrap;\r\n}\r\n\r\n.bpc-detail__link:hover {\r\n  color: var(--bpc-brand);\r\n  text-decoration: underline;\r\n}\r\n\r\n.bpc-detail__state {\r\n  flex: none;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n}\r\n\r\n/* ------------------------------ 标签 ------------------------------ */\r\n\r\n.bpc-tag {\r\n  flex: none;\r\n  display: inline-block;\r\n  padding: 1px 6px;\r\n  border-radius: 999px;\r\n  font-size: var(--bpc-fs-xs);\r\n  line-height: 1.5;\r\n  color: var(--bpc-text-sub);\r\n  background: var(--bpc-bg-soft);\r\n  border: 1px solid var(--bpc-border);\r\n  white-space: nowrap;\r\n}\r\n\r\n.bpc-tag--pending {\r\n  color: #fff;\r\n  background: var(--bpc-pending);\r\n  border-color: var(--bpc-pending);\r\n}\r\n\r\n/* ------------------------------ tooltip ------------------------------ */\r\n\r\n.bpc-tooltip {\r\n  position: fixed;\r\n  z-index: 2147483000;\r\n  width: 300px;\r\n  max-width: 92vw;\r\n  padding: 10px 11px;\r\n  border-radius: var(--bpc-radius);\r\n  background: var(--bpc-tooltip-bg);\r\n  border: 1px solid var(--bpc-border);\r\n  box-shadow: var(--bpc-shadow);\r\n  color: var(--bpc-text);\r\n  font-family: var(--bpc-font);\r\n  font-size: var(--bpc-fs-sm);\r\n  pointer-events: auto;\r\n}\r\n\r\n.bpc-tooltip__head {\r\n  display: flex;\r\n  align-items: baseline;\r\n  justify-content: space-between;\r\n  gap: 8px;\r\n  padding-bottom: 6px;\r\n  border-bottom: 1px dashed var(--bpc-divider);\r\n}\r\n\r\n.bpc-tooltip__date {\r\n  font-weight: 600;\r\n  font-size: var(--bpc-fs-sm);\r\n}\r\n\r\n.bpc-tooltip__meta {\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n  white-space: nowrap;\r\n}\r\n\r\n.bpc-tooltip__note {\r\n  margin-top: 6px;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-sub);\r\n}\r\n\r\n.bpc-tooltip__note--gap {\r\n  color: var(--bpc-warn);\r\n}\r\n\r\n.bpc-tooltip__empty {\r\n  padding: 10px 0 2px;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n}\r\n\r\n.bpc-tooltip__list {\r\n  list-style: none;\r\n  margin: 6px 0 0;\r\n  padding: 0;\r\n  max-height: 260px;\r\n  overflow-y: auto;\r\n}\r\n\r\n.bpc-tipitem {\r\n  display: flex;\r\n  align-items: center;\r\n  gap: 6px;\r\n  padding: 4px 0;\r\n}\r\n\r\n.bpc-tipitem__link {\r\n  display: flex;\r\n  align-items: center;\r\n  gap: 7px;\r\n  flex: 1;\r\n  min-width: 0;\r\n  color: var(--bpc-text);\r\n  text-decoration: none;\r\n}\r\n\r\n.bpc-tipitem__link:hover .bpc-tipitem__title {\r\n  color: var(--bpc-brand);\r\n  text-decoration: underline;\r\n}\r\n\r\n.bpc-tipitem__cover {\r\n  flex: none;\r\n  width: 44px;\r\n  height: 28px;\r\n  object-fit: cover;\r\n  border-radius: 3px;\r\n  background: var(--bpc-bg-soft);\r\n}\r\n\r\n.bpc-tipitem__title {\r\n  flex: 1;\r\n  min-width: 0;\r\n  overflow: hidden;\r\n  text-overflow: ellipsis;\r\n  display: -webkit-box;\r\n  -webkit-line-clamp: 2;\r\n  -webkit-box-orient: vertical;\r\n  font-size: var(--bpc-fs-xs);\r\n  line-height: 1.35;\r\n}\r\n\r\n.bpc-tipitem__time {\r\n  flex: none;\r\n  display: flex;\r\n  align-items: center;\r\n  gap: 4px;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n  font-variant-numeric: tabular-nums;\r\n}\r\n\r\n.bpc-tooltip__more {\r\n  margin-top: 6px;\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n}\r\n\r\n/* ------------------------------ 页脚 ------------------------------ */\r\n\r\n.bpc-footer {\r\n  margin-top: 10px;\r\n  padding-top: 8px;\r\n  border-top: 1px dashed var(--bpc-border);\r\n  font-size: var(--bpc-fs-xs);\r\n  color: var(--bpc-text-faint);\r\n  line-height: 1.6;\r\n  word-break: break-all;\r\n}\r\n\r\n@media (max-width: 720px) {\r\n  .bpc-day {\r\n    min-height: 44px;\r\n  }\r\n  .bpc-header {\r\n    gap: 8px;\r\n  }\r\n}"
  };

  // ================ 以下为 src 模块，按依赖顺序原样拼接（每个模块自带 IIFE 作用域）================

  // ---------- [1/22] src/config/constants.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 全局配置常量（唯一需要改动参数的地方）
 *
 * 修改入口说明：
 * - 调整抓取节奏 / 分页大小 / 熔断冷却时间  → API
 * - 调整缓存有效期                          → STORAGE.TTL_MS
 * - 页面 DOM 变化导致挂载失败               → SELECTORS
 * - 调整日历着色分档 / 空档判定阈值          → CALENDAR
 * - 调整取色目标容器 / 语义色相 / 派生强度    → COLOR
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const HOST = 'https://member.bilibili.com';

  const CONFIG = {
    VERSION: '1.0.0',

    /* ------------------------------------------------------------------ */
    /* 数据接口                                                            */
    /* ------------------------------------------------------------------ */
    API: {
      // 稿件分页列表（核心数据源）
      ARCHIVES_URL: HOST + '/x/web/archives',
      // 每页条数：接口硬上限 50，超过会被静默降级为 10
      PAGE_SIZE: 50,
      // 需要的稿件状态：已发布 / 进行中（含定时待发）/ 未通过
      STATUS: 'pubed,is_pubing,not_pubed',
      // 页面固定携带的参数，保持与宿主页面一致
      EXTRA_PARAMS: { coop: '1', interactive: '1', client_type: '1' },
      // 串行抓取的页间间隔（毫秒）：低于 150ms 容易触发 412
      PAGE_INTERVAL_MS: 150,
      // 单次请求超时
      REQUEST_TIMEOUT_MS: 15000,
      // 分页安全上限，防止 count 异常导致无限翻页
      MAX_PAGES: 200,
      // 手动刷新时增量拉取的页数
      INCREMENTAL_PAGES: 2,
      // 触发风控后的冷却时长，冷却期内不再发起任何请求
      RISK_COOLDOWN_MS: 10 * 60 * 1000,
      RISK_STORAGE_KEY: 'bpc:v1:risk-cooldown'
    },

    /* ------------------------------------------------------------------ */
    /* 缓存                                                                */
    /* ------------------------------------------------------------------ */
    STORAGE: {
      SCHEMA_VERSION: 1,
      // localStorage key 前缀，最终形态：bpc:v1:data:{mid}
      DATA_PREFIX: 'bpc:v1:data',
      // 缓存有效期 12 小时
      TTL_MS: 12 * 60 * 60 * 1000
    },

    /* ------------------------------------------------------------------ */
    /* 宿主页面选择器（B 站改版时只需改这里）                                */
    /* ------------------------------------------------------------------ */
    SELECTORS: {
      // 日历面板的挂载参照点：插在列表容器之前
      LIST_WRAP: '.article-list_wrap',
      // 列表容器找不到时的备选参照点
      PAGINATION: '.bcc-pagination-container',
      // 列表卡片
      CARD: '.article-card',
      // 卡片内的稿件链接（href 内含 bvid）
      CARD_LINK: '.meta-title a.name, a.name'
    },

    /* ------------------------------------------------------------------ */
    /* 注入与样式                                                          */
    /* ------------------------------------------------------------------ */
    MOUNT: {
      HOST_ID: 'bpc-calendar-host',
      STYLE_FILES: ['src/styles/tokens.css', 'src/styles/calendar.css'],
      // 宿主节点被 SPA 重渲染移除后的自愈检测间隔
      WATCHDOG_MS: 1500
    },

    /* ------------------------------------------------------------------ */
    /* 宿主取色与配色派生（由 src/theme/host-palette.js 消费）              */
    /* ------------------------------------------------------------------ */
    COLOR: {
      // 采样目标容器：沿其祖先链向上找第一个背景不透明的节点作为基准色源
      // 注意：目标是透明包装层，直接读它自己的 backgroundColor 会拿到 rgba(0,0,0,0)
      TARGET_SELECTORS: [
        '#cc-body .article-v2-wrap.content',
        '.article-v2-wrap.content',
        '.cc-content-body',
        '#cc-body'
      ],
      // 语义色相：派生时保留色相，按宿主明暗重新定位亮度
      ACCENT: '#21a05a', // 已发布日格（绿）
      BRAND: '#00aeec', // 品牌蓝：今日描边 / 高亮
      PENDING: '#ff8f1f', // 定时待发角标
      WARN: '#f04a4a', // 空档 / 断更提示
      // 中性色向灰靠拢的力度：最终饱和度 = min(基准饱和度 * GRAY_PULL, MAX_NEUTRAL_SAT)
      GRAY_PULL: 0.3,
      MAX_NEUTRAL_SAT: 10,
      // 面板相对宿主底色的亮度偏移（浅色宿主向下压、深色宿主向上提）
      PANEL_STEP: 3,
      // 重采样节流：避免宿主频繁改样式时反复计算
      REFRESH_DEBOUNCE_MS: 200
    },

    /* ------------------------------------------------------------------ */
    /* 日历视图                                                            */
    /* ------------------------------------------------------------------ */
    CALENDAR: {
      WEEK_LABELS: ['日', '一', '二', '三', '四', '五', '六'],
      // 连续无发布达到该天数时判定为空档
      GAP_THRESHOLD_DAYS: 3,
      // 单日 tooltip 最多列出的稿件条数
      TOOLTIP_MAX_ITEMS: 8,
      // 按当日发布条数分档着色
      BUCKETS: [
        { level: 0, min: 0, max: 0, label: '无发布' },
        { level: 1, min: 1, max: 1, label: '1 篇' },
        { level: 2, min: 2, max: 3, label: '2-3 篇' },
        { level: 3, min: 4, max: Number.MAX_SAFE_INTEGER, label: '4 篇以上' }
      ]
    },

    /* ------------------------------------------------------------------ */
    /* 与宿主列表联动                                                      */
    /* ------------------------------------------------------------------ */
    BRIDGE: {
      // URL query 变化轮询间隔
      POLL_MS: 600,
      // 高亮宿主卡片使用的类名（仅作用于本插件添加的元素）
      HIGHLIGHT_CLASS: 'bpc-archive-hit',
      HIGHLIGHT_STYLE_ID: 'bpc-archive-hit-style',
      URL_PATTERN: /\/platform\/upload-manager\/article/
    },

    LOG_PREFIX: '[BPC]'
  };

  BPC.CONFIG = CONFIG;
})(globalThis);

  // ---------- [2/22] src/utils/logger.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 统一日志出口：所有模块通过 BPC.logger 输出，便于整体开关与排查。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const PREFIX = (BPC.CONFIG && BPC.CONFIG.LOG_PREFIX) || '[BPC]';

  let enabled = true;

  BPC.logger = {
    setEnabled(value) {
      enabled = !!value;
    },
    info(...args) {
      if (enabled) console.log(PREFIX, ...args);
    },
    warn(...args) {
      console.warn(PREFIX, ...args);
    },
    error(...args) {
      console.error(PREFIX, ...args);
    }
  };
})(globalThis);

  // ---------- [3/22] src/utils/date.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 日期工具：全部按浏览器本地时区处理。
 *
 * 日期键（dateKey）统一为 "YYYY-MM-DD" 字符串，字典序即时间序，
 * 因此聚合、区间比较都可以直接用字符串比较，避免时区换算误差。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const DAY_MS = 24 * 60 * 60 * 1000;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  /** Unix 秒（或 Date 对象）→ "YYYY-MM-DD"（本地时区） */
  function toDateKey(input) {
    const d = input instanceof Date ? input : new Date(Number(input) * 1000);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /** "YYYY-MM-DD" → 本地零点的 Date */
  function fromDateKey(key) {
    const parts = String(key).split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  }

  function todayKey() {
    return toDateKey(new Date());
  }

  function addDays(key, delta) {
    const d = fromDateKey(key);
    d.setDate(d.getDate() + delta);
    return toDateKey(d);
  }

  /** toKey - fromKey 的天数差，可正可负 */
  function diffDays(fromKey, toKey) {
    return Math.round((fromDateKey(toKey) - fromDateKey(fromKey)) / DAY_MS);
  }

  /**
   * 构建某月的日历格子（周日起始），返回长度 28/35/42 的数组。
   * 每项：{ key, day, inMonth, date }
   */
  function buildMonthCells(year, month) {
    const lead = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const rows = Math.ceil((lead + daysInMonth) / 7);
    const cells = [];
    for (let i = 0; i < rows * 7; i++) {
      const d = new Date(year, month, 1 - lead + i);
      cells.push({
        key: toDateKey(d),
        day: d.getDate(),
        inMonth: d.getMonth() === month && d.getFullYear() === year,
        date: d
      });
    }
    return cells;
  }

  /** 月份平移，返回 { year, month }（month 为 0-11） */
  function shiftMonth(year, month, delta) {
    const d = new Date(year, month + delta, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  }

  function monthLabel(year, month) {
    return year + ' 年 ' + pad2(month + 1) + ' 月';
  }

  /** 1798792840 → "2027年01月01日 16:40" */
  function formatDateTime(ts) {
    const d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '';
    return (
      d.getFullYear() +
      '年' +
      pad2(d.getMonth() + 1) +
      '月' +
      pad2(d.getDate()) +
      '日 ' +
      pad2(d.getHours()) +
      ':' +
      pad2(d.getMinutes())
    );
  }

  /** 1798792840 → "16:40" */
  function formatClock(ts) {
    const d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /** 4667 → "01:17:47" */
  function formatDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  }

  function isFutureTs(ts) {
    return Number(ts) * 1000 > Date.now();
  }

  /** 毫秒时间戳 → "刚刚 / 3 分钟前 / 2 小时前 / 2027-01-01 10:00" */
  function relativeFromNow(tsMs) {
    const ts = Number(tsMs) || 0;
    if (!ts) return '从未';
    const diff = Date.now() - ts;
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
    if (diff < 30 * DAY_MS) return Math.floor(diff / DAY_MS) + ' 天前';
    return toDateKey(new Date(ts));
  }

  BPC.date = {
    DAY_MS,
    pad2,
    toDateKey,
    fromDateKey,
    todayKey,
    addDays,
    diffDays,
    buildMonthCells,
    shiftMonth,
    monthLabel,
    formatDateTime,
    formatClock,
    formatDuration,
    isFutureTs,
    relativeFromNow
  };
})(globalThis);

  // ---------- [4/22] src/utils/dom.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 轻量 DOM 构建工具，避免引入任何框架依赖。
 * 所有 UI 模块都通过它创建节点，保证结构一致、便于替换。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});

  /**
   * el('div', { className, text, title, attrs, dataset, style, on }, children)
   * children 支持节点、字符串、null（自动跳过）
   */
  function el(tag, options, children) {
    const node = document.createElement(tag);
    const opt = options || {};

    if (opt.className) node.className = opt.className;
    if (opt.text !== undefined && opt.text !== null) node.textContent = String(opt.text);
    if (opt.title) node.title = opt.title;

    if (opt.attrs) {
      Object.keys(opt.attrs).forEach(function (key) {
        const value = opt.attrs[key];
        if (value === undefined || value === null || value === false) return;
        node.setAttribute(key, value === true ? '' : String(value));
      });
    }

    if (opt.dataset) {
      Object.keys(opt.dataset).forEach(function (key) {
        node.dataset[key] = String(opt.dataset[key]);
      });
    }

    if (opt.style) {
      Object.keys(opt.style).forEach(function (key) {
        node.style[key] = opt.style[key];
      });
    }

    if (opt.on) {
      Object.keys(opt.on).forEach(function (key) {
        node.addEventListener(key, opt.on[key]);
      });
    }

    if (children !== undefined && children !== null) {
      (Array.isArray(children) ? children : [children]).forEach(function (child) {
        if (child === null || child === undefined || child === false) return;
        node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
      });
    }

    return node;
  }

  function clear(node) {
    if (!node) return node;
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  function qs(selector, root) {
    return (root || document).querySelector(selector);
  }

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function toggleClass(node, className, force) {
    if (!node) return;
    if (force === undefined) node.classList.toggle(className);
    else node.classList.toggle(className, !!force);
  }

  /** 统一把 http 资源升级为 https，避免在 https 页面被按混合内容拦截 */
  function toHttps(url) {
    return String(url || '').replace(/^http:\/\//i, 'https://');
  }

  /** 从稿件链接中提取 bvid：//www.bilibili.com/video/BV1xx/ → BV1xx */
  function extractBvid(href) {
    const match = String(href || '').match(/\/video\/(BV[0-9A-Za-z]+)/);
    return match ? match[1] : '';
  }

  BPC.dom = { el, clear, qs, qsa, toggleClass, toHttps, extractBvid };
})(globalThis);

  // ---------- [5/22] src/data/normalizer.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 数据归一化层：把 /x/web/archives 的原始返回转换成日历可直接消费的最小结构。
 *
 * 关键规则（不可改动，否则定时稿件会错标日期）：
 *   publishTs = dtime > 0 ? dtime : ptime
 *   dtime 是定时发布时间（未来时间），ptime 是投稿提交时间。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;

  // state 码 → 文案（state 为数字，用字符串键访问）
  const STATE_TEXT = {
    0: '开放浏览',
    '-1': '待审核',
    '-2': '退回仅自见',
    '-4': '已锁定',
    '-30': '审核中',
    '-40': '等待发布',
    '-100': '审核中'
  };

  function stateText(state, fallback) {
    const key = String(state);
    return STATE_TEXT[key] || fallback || '状态 ' + key;
  }

  /**
   * 单条稿件归一化
   * @param {object} entry arc_audits 数组中的一项（含 Archive 与 stat）
   */
  function normalizeArchive(entry) {
    if (!entry) return null;
    const arc = entry.Archive || entry.archive || entry;
    const bvid = arc.bvid || '';
    if (!bvid) return null;

    const ptime = Number(arc.ptime) || 0;
    const dtime = Number(arc.dtime) || 0;
    const publishTs = dtime > 0 ? dtime : ptime;
    if (!publishTs) return null;

    const stat = entry.stat || {};

    return {
      bvid: bvid,
      aid: arc.aid || 0,
      title: arc.title || '(无标题)',
      cover: dom.toHttps(arc.cover || ''),
      duration: Number(arc.duration) || 0,
      publishTs: publishTs,
      // 是否设定了定时发布（dtime > ptime 才是真正的定时稿）
      isScheduled: dtime > 0 && dtime >= ptime,
      // 是否仍未发布（未来时间），用于角标与遮罩
      isPending: publishTs * 1000 > Date.now(),
      ptime: ptime,
      dtime: dtime,
      state: typeof arc.state === 'number' ? arc.state : Number(arc.state),
      stateDesc: arc.state_desc || stateText(arc.state),
      typename: entry.typename || arc.typename || '',
      view: Number(stat.view) || 0,
      url: 'https://www.bilibili.com/video/' + bvid + '/'
    };
  }

  /**
   * 单页响应归一化
   * @returns {{items:Array, total:number, classCounts:object, page:object}}
   */
  function normalizePage(json) {
    const data = (json && json.data) || {};
    const page = data.page || {};
    const list = Array.isArray(data.arc_audits) ? data.arc_audits : [];
    const items = [];

    for (let i = 0; i < list.length; i++) {
      const item = normalizeArchive(list[i]);
      if (item) items.push(item);
    }

    return {
      items: items,
      total: Number(page.count) || 0,
      classCounts: data.class || null,
      page: { pn: Number(page.pn) || 1, ps: Number(page.ps) || items.length, count: Number(page.count) || 0 }
    };
  }

  /** 数组批量归一化（用于缓存修复等场景） */
  function normalizeList(list) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach(function (entry) {
      const item = normalizeArchive(entry);
      if (item) out.push(item);
    });
    return out;
  }

  BPC.normalizer = {
    normalizeArchive,
    normalizePage,
    normalizeList,
    stateText,
    STATE_TEXT
  };
})(globalThis);

  // ---------- [6/22] src/data/api-client.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 接口访问层：唯一负责与 B 站接口通信的模块。
 *
 * 职责：
 * 1. 同源 fetch（content script 继承页面 origin，SESSDATA 自动携带，无需处理凭据）
 * 2. 非 JSON 响应 → 判定风控（412）→ 抛 RiskControlError 并写入冷却标记
 * 3. 冷却期内直接抛错，不发起任何请求（熔断降级，绝不重试）
 *
 * 修改入口：接口地址/参数在 config/constants.js 的 API 段。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;
  const logger = BPC.logger;

  /** 接口返回了合法 JSON 但 code !== 0 */
  class ApiError extends Error {
    constructor(message, code, status) {
      super(message);
      this.name = 'ApiError';
      this.code = code;
      this.status = status || 0;
    }
  }

  /** 风控拦截：412 / 非 JSON 响应，属于致命错误，不允许重试 */
  class RiskControlError extends Error {
    constructor(message, status) {
      super(message);
      this.name = 'RiskControlError';
      this.status = status || 412;
      this.fatal = true;
    }
  }

  /** 网络层错误：超时、断网、请求被取消 */
  class NetworkError extends Error {
    constructor(message, cause) {
      super(message);
      this.name = 'NetworkError';
      this.cause = cause || null;
    }
  }

  class ApiClient {
    constructor(config) {
      this.config = config || CONFIG;
      this.storage = this._safeSessionStorage();
    }

    _safeSessionStorage() {
      try {
        return global.sessionStorage;
      } catch (err) {
        return null;
      }
    }

    /* ---------------------------- 熔断状态 ---------------------------- */

    _readRisk() {
      if (!this.storage) return null;
      try {
        const raw = this.storage.getItem(this.config.API.RISK_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (err) {
        return null;
      }
    }

    /** 是否处于风控冷却期 */
    isRiskCooldown() {
      const risk = this._readRisk();
      if (!risk) return false;
      if (Date.now() - Number(risk.at || 0) >= this.config.API.RISK_COOLDOWN_MS) {
        this.resetRisk();
        return false;
      }
      return true;
    }

    /** 冷却剩余毫秒 */
    riskRemainMs() {
      const risk = this._readRisk();
      if (!risk) return 0;
      return Math.max(0, this.config.API.RISK_COOLDOWN_MS - (Date.now() - Number(risk.at || 0)));
    }

    tripRisk(status) {
      if (!this.storage) return;
      try {
        this.storage.setItem(
          this.config.API.RISK_STORAGE_KEY,
          JSON.stringify({ at: Date.now(), status: status || 0 })
        );
      } catch (err) {
        logger.warn('写入风控冷却标记失败', err);
      }
    }

    resetRisk() {
      if (!this.storage) return;
      try {
        this.storage.removeItem(this.config.API.RISK_STORAGE_KEY);
      } catch (err) {
        /* ignore */
      }
    }

    /* ---------------------------- 请求构建 ---------------------------- */

    buildArchivesUrl(pn) {
      const api = this.config.API;
      const params = new URLSearchParams();
      params.set('pn', String(pn));
      params.set('ps', String(api.PAGE_SIZE));
      params.set('status', api.STATUS);
      Object.keys(api.EXTRA_PARAMS || {}).forEach(function (key) {
        params.set(key, api.EXTRA_PARAMS[key]);
      });
      return api.ARCHIVES_URL + '?' + params.toString();
    }

    /* ---------------------------- 请求执行 ---------------------------- */

    /**
     * 拉取单页稿件
     * @param {number} pn 页码（1 起）
     * @param {{signal?:AbortSignal}} options
     * @returns {Promise<object>} 已通过 JSON 校验的响应体
     */
    async fetchArchivesPage(pn, options) {
      const opts = options || {};
      const api = this.config.API;

      if (this.isRiskCooldown()) {
        throw new RiskControlError(
          '风控冷却中，剩余 ' + Math.ceil(this.riskRemainMs() / 1000) + ' 秒，已跳过请求',
          412
        );
      }

      const text = await this._getText(this.buildArchivesUrl(pn), opts.signal);
      let json = null;
      try {
        json = JSON.parse(text);
      } catch (err) {
        json = null;
      }

      if (!json || typeof json !== 'object') {
        // 非 JSON = 被 412 拦截页替换，立刻熔断，不重试
        this.tripRisk(0);
        logger.warn('响应非 JSON，判定为风控拦截，已熔断并降级缓存');
        throw new RiskControlError('响应非 JSON（判定为 412 拦截），已停止请求并降级为缓存展示', 412);
      }

      if (Number(json.code) !== 0) {
        throw new ApiError(json.message || '接口返回 code=' + json.code, json.code, 200);
      }

      // 命中过风控但已恢复：清掉旧冷却标记，避免误伤后续请求
      if (this._readRisk()) this.resetRisk();
      return json;
    }

    async _getText(url, externalSignal) {
      const api = this.config.API;
      const controller = new AbortController();
      let timedOut = false;

      const timer = setTimeout(function () {
        timedOut = true;
        controller.abort();
      }, api.REQUEST_TIMEOUT_MS);

      const onExternalAbort = function () {
        controller.abort();
      };

      if (externalSignal) {
        if (externalSignal.aborted) {
          clearTimeout(timer);
          throw new NetworkError('请求已取消');
        }
        externalSignal.addEventListener('abort', onExternalAbort);
      }

      try {
        const res = await fetch(url, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { Accept: 'application/json, text/plain, */*' },
          signal: controller.signal
        });

        if (res.status === 412) {
          this.tripRisk(412);
          throw new RiskControlError('HTTP 412 风控拦截', 412);
        }

        const text = await res.text();
        if (!text) {
          throw new NetworkError('响应内容为空（HTTP ' + res.status + '）');
        }
        return text;
      } catch (err) {
        if (err instanceof RiskControlError || err instanceof NetworkError) throw err;
        if (timedOut) {
          throw new NetworkError('请求超时（' + api.REQUEST_TIMEOUT_MS + 'ms）', err);
        }
        if (err && err.name === 'AbortError') {
          throw new NetworkError('请求已取消', err);
        }
        throw new NetworkError('网络请求失败：' + (err && err.message ? err.message : String(err)), err);
      } finally {
        clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  BPC.ApiClient = ApiClient;
  BPC.ApiError = ApiError;
  BPC.RiskControlError = RiskControlError;
  BPC.NetworkError = NetworkError;
})(globalThis);

  // ---------- [7/22] src/data/fetcher.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 抓取调度层：负责「全量串行抓取」与「增量抓取」两种模式。
 *
 * 风控约束（务必保持）：
 * - 严格串行，禁止并发
 * - 页间固定间隔 PAGE_INTERVAL_MS（默认 150ms）
 * - 任何 RiskControlError 立即向上抛出，本层不做重试
 *
 * 修改入口：页数、间隔在 config/constants.js 的 API 段。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;
  const logger = BPC.logger;

  /** 可被 abort 打断的延时 */
  function delay(ms, signal) {
    return new Promise(function (resolve, reject) {
      if (signal && signal.aborted) {
        reject(new BPC.NetworkError('请求已取消'));
        return;
      }
      const timer = setTimeout(function () {
        cleanup();
        resolve();
      }, ms);
      function onAbort() {
        cleanup();
        reject(new BPC.NetworkError('请求已取消'));
      }
      function cleanup() {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
      }
      if (signal) signal.addEventListener('abort', onAbort);
    });
  }

  class ArchiveFetcher {
    constructor(apiClient, config) {
      this.api = apiClient || new BPC.ApiClient(config || CONFIG);
      this.config = config || CONFIG;
    }

    /** 按 bvid 去重合并，返回新增条数 */
    _mergeUnique(target, seen, items) {
      let added = 0;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item || !item.bvid || seen.has(item.bvid)) continue;
        seen.add(item.bvid);
        target.push(item);
        added++;
      }
      return added;
    }

    /**
     * 全量抓取（首屏优先：第 1 页到达即回调 onFirstPage，其余页后台补齐）
     * @param {{signal?:AbortSignal, onProgress?:Function, onFirstPage?:Function}} options
     * @returns {Promise<{items:Array, total:number, classCounts:object|null, pages:number}>}
     */
    async fetchAll(options) {
      const opts = options || {};
      const api = this.config.API;

      const firstJson = await this.api.fetchArchivesPage(1, { signal: opts.signal });
      const firstPage = BPC.normalizer.normalizePage(firstJson);

      const totalPages = Math.max(
        1,
        Math.min(api.MAX_PAGES, Math.ceil(firstPage.total / api.PAGE_SIZE) || 1)
      );

      const items = [];
      const seen = new Set();
      this._mergeUnique(items, seen, firstPage.items);

      const meta = {
        total: firstPage.total,
        classCounts: firstPage.classCounts,
        pages: totalPages
      };

      logger.info('全量抓取开始：共 ' + firstPage.total + ' 条，' + totalPages + ' 页');
      if (opts.onProgress) opts.onProgress({ done: 1, total: totalPages, phase: 'sync', fetched: items.length });
      // 首屏快速渲染
      if (opts.onFirstPage) opts.onFirstPage({ items: items.slice(), meta: meta, done: 1, total: totalPages });

      for (let pn = 2; pn <= totalPages; pn++) {
        await delay(api.PAGE_INTERVAL_MS, opts.signal);
        const json = await this.api.fetchArchivesPage(pn, { signal: opts.signal });
        const page = BPC.normalizer.normalizePage(json);

        if (page.items.length === 0) {
          logger.warn('第 ' + pn + ' 页返回为空，提前结束抓取');
          break;
        }
        this._mergeUnique(items, seen, page.items);

        if (opts.onProgress) {
          opts.onProgress({ done: pn, total: totalPages, phase: 'sync', fetched: items.length });
        }
      }

      logger.info('全量抓取完成：' + items.length + ' 条');
      return { items: items, total: meta.total, classCounts: meta.classCounts, pages: totalPages };
    }

    /**
     * 增量抓取：只拉前 N 页（默认 2 页），由调用方与缓存合并
     * @param {{signal?:AbortSignal, pages?:number, onProgress?:Function}} options
     */
    async fetchRecent(options) {
      const opts = options || {};
      const api = this.config.API;
      const pages = Math.max(1, opts.pages || api.INCREMENTAL_PAGES);

      const items = [];
      const seen = new Set();
      let total = 0;
      let classCounts = null;

      for (let pn = 1; pn <= pages; pn++) {
        if (pn > 1) await delay(api.PAGE_INTERVAL_MS, opts.signal);
        const json = await this.api.fetchArchivesPage(pn, { signal: opts.signal });
        const page = BPC.normalizer.normalizePage(json);
        if (pn === 1) {
          total = page.total;
          classCounts = page.classCounts;
        }
        this._mergeUnique(items, seen, page.items);
        if (opts.onProgress) opts.onProgress({ done: pn, total: pages, phase: 'incremental', fetched: items.length });
        if (page.items.length === 0) break;
      }

      return { items: items, total: total, classCounts: classCounts, pages: pages };
    }
  }

  BPC.ArchiveFetcher = ArchiveFetcher;
  BPC.fetchDelay = delay;
})(globalThis);

  // ---------- [8/22] src/data/aggregator.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 日期索引 / 聚合层：把「一堆稿件」变成「按天分组 + 统计指标」。
 *
 * 纯计算模块，不碰 DOM、不发请求，便于单独测试与替换。
 * 日历渲染只从这里取数，因此调整统计口径只需改本文件。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dateUtil = BPC.date;
  const CONFIG = BPC.CONFIG;

  const EMPTY_DAY = Object.freeze({
    key: '',
    count: 0,
    items: [],
    scheduledCount: 0,
    pendingCount: 0
  });

  class DayIndex {
    /**
     * @param {Array} items 归一化后的稿件数组（每项含 publishTs / bvid / title）
     */
    constructor(items) {
      this.items = Array.isArray(items) ? items : [];
      this.byDay = new Map();
      this.byBvid = new Map();
      this.sortedKeys = [];
      this._build();
    }

    _build() {
      const map = new Map();

      for (let i = 0; i < this.items.length; i++) {
        const item = this.items[i];
        if (!item || !item.publishTs) continue;
        const key = dateUtil.toDateKey(item.publishTs);
        if (!key) continue;

        let bucket = map.get(key);
        if (!bucket) {
          bucket = { key: key, count: 0, items: [], scheduledCount: 0, pendingCount: 0 };
          map.set(key, bucket);
        }
        bucket.items.push(item);
        bucket.count++;
        if (item.isScheduled) bucket.scheduledCount++;
        if (item.isPending) bucket.pendingCount++;
        if (item.bvid) this.byBvid.set(item.bvid, item);
      }

      // 同一天内按发布时间升序，方便 tooltip 与明细面板阅读
      map.forEach(function (bucket) {
        bucket.items.sort(function (a, b) {
          return a.publishTs - b.publishTs;
        });
      });

      this.byDay = map;
      this.sortedKeys = Array.from(map.keys()).sort();
    }

    /** 取某日数据，无发布时返回空结构（不返回 null，调用方可直接读字段） */
    getDay(key) {
      return this.byDay.get(key) || EMPTY_DAY;
    }

    isEmptyDay(key) {
      return !this.byDay.has(key);
    }

    get firstKey() {
      return this.sortedKeys.length ? this.sortedKeys[0] : '';
    }

    get lastKey() {
      return this.sortedKeys.length ? this.sortedKeys[this.sortedKeys.length - 1] : '';
    }

    /** 大于给定日期的第一个有发布的日期（二分查找），没有则返回 '' */
    nextPublishKey(key) {
      const keys = this.sortedKeys;
      let lo = 0;
      let hi = keys.length - 1;
      let found = '';
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (keys[mid] > key) {
          found = keys[mid];
          hi = mid - 1;
        } else {
          lo = mid + 1;
        }
      }
      return found;
    }

    /** 小于给定日期的最后一个有发布的日期（二分查找），没有则返回 '' */
    prevPublishKey(key) {
      const keys = this.sortedKeys;
      let lo = 0;
      let hi = keys.length - 1;
      let found = '';
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (keys[mid] < key) {
          found = keys[mid];
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      return found;
    }

    /**
     * 空档判定：某日无发布，且它所在的「无发布区间」总长度 >= 阈值时，整段都算空档。
     * 区间指上一次发布与下一次发布之间的连续空缺日。
     * @returns {{length:number, sinceLast:number, prevPublishKey:string, nextPublishKey:string}|null}
     */
    gapInfo(key) {
      if (this.byDay.has(key)) return null;
      if (!this.firstKey) return null;
      // 首个发布日之前不算漏发
      if (key <= this.firstKey) return null;
      // 未来日期不算漏发
      if (key > dateUtil.todayKey()) return null;

      const nextKey = this.nextPublishKey(key);
      if (!nextKey) return null;

      const prevKey = this.prevPublishKey(key);
      if (!prevKey) return null;

      const length = dateUtil.diffDays(prevKey, nextKey) - 1;
      const threshold = CONFIG.CALENDAR.GAP_THRESHOLD_DAYS;
      if (length < threshold) return null;

      return {
        length: length,
        sinceLast: dateUtil.diffDays(prevKey, key),
        prevPublishKey: prevKey,
        nextPublishKey: nextKey
      };
    }

    /** 某月的汇总：总发布数 / 有发布的天数 / 定时待发数 */
    monthSummary(year, month) {
      const cells = dateUtil.buildMonthCells(year, month);
      let total = 0;
      let activeDays = 0;
      let pending = 0;
      let gapDays = 0;

      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (!cell.inMonth) continue;
        const day = this.byDay.get(cell.key);
        if (day) {
          total += day.count;
          activeDays++;
          pending += day.pendingCount;
        } else if (this.gapInfo(cell.key)) {
          gapDays++;
        }
      }

      return { total: total, activeDays: activeDays, pending: pending, gapDays: gapDays };
    }

    todayDay() {
      return this.getDay(dateUtil.todayKey());
    }

    /**
     * 连续更新天数：从今天往前数连续有发布的天数。
     * 今天尚未发布时不立即判为断更，从昨天起算（当天仍有机会补上）。
     */
    streak() {
      let cursor = dateUtil.todayKey();
      if (!this.byDay.has(cursor)) cursor = dateUtil.addDays(cursor, -1);

      let days = 0;
      while (this.byDay.has(cursor)) {
        days++;
        cursor = dateUtil.addDays(cursor, -1);
      }
      return days;
    }

    /** 距今最近一次发布已过去的天数（0 = 今天已发布） */
    lastGapDays() {
      const last = this.lastKey;
      if (!last) return 0;
      const today = dateUtil.todayKey();
      if (last > today) {
        // 只有未来的定时稿时，回退到最近一个已发布日
        for (let i = this.sortedKeys.length - 1; i >= 0; i--) {
          if (this.sortedKeys[i] <= today) return dateUtil.diffDays(this.sortedKeys[i], today);
        }
        return 0;
      }
      return dateUtil.diffDays(last, today);
    }

    /** 给定 bvid 集合反查涉及的日期（用于与宿主列表分页联动） */
    dateKeysForBvids(bvids) {
      const keys = new Set();
      if (!bvids || !bvids.size) return keys;
      const self = this;
      bvids.forEach(function (bvid) {
        const item = self.byBvid.get(bvid);
        if (item) keys.add(dateUtil.toDateKey(item.publishTs));
      });
      return keys;
    }

    /** 当日稿件对应的 bvid 集合（用于点击日格后在宿主列表高亮） */
    bvidsForDate(key) {
      const day = this.byDay.get(key);
      if (!day) return new Set();
      return new Set(day.items.map(function (item) {
        return item.bvid;
      }));
    }

    /** 顶部统计栏所需的全部指标 */
    stats(year, month) {
      const summary = this.monthSummary(year, month);
      const today = this.todayDay();
      return {
        today: today.count,
        todayPending: today.pendingCount,
        monthTotal: summary.total,
        monthActiveDays: summary.activeDays,
        monthPending: summary.pending,
        monthGapDays: summary.gapDays,
        streak: this.streak(),
        gapDays: this.lastGapDays(),
        totalAll: this.items.length,
        activeDaysAll: this.sortedKeys.length
      };
    }
  }

  /** 按当日条数映射着色档位 */
  function levelForCount(count) {
    const buckets = CONFIG.CALENDAR.BUCKETS;
    for (let i = 0; i < buckets.length; i++) {
      const bucket = buckets[i];
      if (count >= bucket.min && count <= bucket.max) return bucket.level;
    }
    return 0;
  }

  BPC.DayIndex = DayIndex;
  BPC.levelForCount = levelForCount;
  BPC.EMPTY_DAY = EMPTY_DAY;
})(globalThis);

  // ---------- [9/22] src/storage/cache-store.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 缓存层：localStorage 按 mid 隔离存储，带 schema 版本与 TTL。
 *
 * 存储结构（key: bpc:v）：
 * {
 *   schemaVersion: 1,
 *   mid: "1234567",
 *   fetchedAt: 1798798200000,   // 毫秒
 *   total: 3131,
 *   items: [ { bvid, title, publishTs, isScheduled, isPending, ... } ]
 * }
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;
  const logger = BPC.logger;

  class CacheStore {
    constructor(mid, options) {
      const opts = options || {};
      this.config = opts.config || CONFIG;
      this.mid = mid ? String(mid) : 'anon';
      this.storage = opts.storage || this._safeStorage();
      // localStorage 不可用时的内存兜底，保证单次会话内功能不中断
      this._memory = new Map();
    }

    _safeStorage() {
      try {
        const ls = global.localStorage;
        const probe = '__bpc_probe__';
        ls.setItem(probe, '1');
        ls.removeItem(probe);
        return ls;
      } catch (err) {
        logger.warn('localStorage 不可用，缓存降级为内存', err);
        return null;
      }
    }

    get key() {
      return this.config.STORAGE.DATA_PREFIX + ':' + this.mid;
    }

    _rawGet() {
      if (this.storage) {
        try {
          return this.storage.getItem(this.key);
        } catch (err) {
          return null;
        }
      }
      return this._memory.has(this.key) ? this._memory.get(this.key) : null;
    }

    _rawSet(value) {
      if (this.storage) {
        try {
          this.storage.setItem(this.key, value);
          return true;
        } catch (err) {
          logger.warn('写入缓存失败（可能超出配额）', err);
          return false;
        }
      }
      this._memory.set(this.key, value);
      return true;
    }

    /** 读取缓存，结构不合法或 schema 版本不匹配时返回 null */
    read() {
      const raw = this._rawGet();
      if (!raw) return null;
      let payload = null;
      try {
        payload = JSON.parse(raw);
      } catch (err) {
        logger.warn('缓存解析失败，已忽略', err);
        return null;
      }
      if (!payload || typeof payload !== 'object') return null;
      if (Number(payload.schemaVersion) !== this.config.STORAGE.SCHEMA_VERSION) {
        logger.info('缓存 schema 版本不匹配，重新拉取');
        return null;
      }
      if (!Array.isArray(payload.items)) return null;
      return payload;
    }

    /** 缓存是否仍在有效期内 */
    isFresh(payload) {
      if (!payload || !payload.fetchedAt) return false;
      return Date.now() - Number(payload.fetchedAt) < this.config.STORAGE.TTL_MS;
    }

    ttlRemainMs(payload) {
      if (!payload || !payload.fetchedAt) return 0;
      return Math.max(0, this.config.STORAGE.TTL_MS - (Date.now() - Number(payload.fetchedAt)));
    }

    write(data) {
      const payload = {
        schemaVersion: this.config.STORAGE.SCHEMA_VERSION,
        mid: this.mid,
        fetchedAt: Number(data.fetchedAt) || Date.now(),
        total: Number(data.total) || (data.items ? data.items.length : 0),
        items: Array.isArray(data.items) ? data.items : []
      };
      payload.persisted = this._rawSet(JSON.stringify(payload));
      return payload;
    }

    /**
     * 增量合并：以缓存为底，用新数据按 bvid 覆盖，返回合并后的完整 payload。
     * 首次拉取（无缓存）时等价于直接写入。
     */
    merge(newItems, meta) {
      const current = this.read();
      const map = new Map();

      if (current) {
        current.items.forEach(function (item) {
          if (item && item.bvid) map.set(item.bvid, item);
        });
      }

      let added = 0;
      (Array.isArray(newItems) ? newItems : []).forEach(function (item) {
        if (!item || !item.bvid) return;
        if (!map.has(item.bvid)) added++;
        map.set(item.bvid, item);
      });

      const merged = Array.from(map.values()).sort(function (a, b) {
        return b.publishTs - a.publishTs;
      });

      const payload = this.write({
        items: merged,
        fetchedAt: Date.now(),
        total: (meta && meta.total) || (current && current.total) || merged.length
      });
      payload.added = added;
      payload.mergedFromCache = !!current;
      return payload;
    }

    clear() {
      if (this.storage) {
        try {
          this.storage.removeItem(this.key);
        } catch (err) {
          /* ignore */
        }
      } else {
        this._memory.delete(this.key);
      }
    }
  }

  BPC.CacheStore = CacheStore;
})(globalThis);

  // ---------- [10/22] src/state/store.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 应用状态容器：极简发布订阅，视图层只依赖它。
 *
 * state 字段：
 *   status      : init | loading | ready | degraded（降级为缓存） | error
 *   mid         : 当前账号 mid
 *   items       : 稿件数组
 *   dayIndex    : DayIndex 实例（由 app 在数据变化时构建）
 *   fetchedAt   : 数据时间戳（毫秒）
 *   total       : 接口给定的总条数
 *   fromCache   : 当前展示的是否来自缓存
 *   error       : 错误文案
 *   riskRemainMs: 风控冷却剩余毫秒
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});

  class AppStore {
    constructor(initial) {
      this.state = Object.assign(
        {
          status: 'init',
          mid: null,
          items: [],
          dayIndex: null,
          fetchedAt: 0,
          total: 0,
          fromCache: false,
          error: '',
          riskRemainMs: 0,
          syncing: false,
          persistFailed: false
        },
        initial || {}
      );
      this.listeners = new Set();
    }

    getState() {
      return this.state;
    }

    /** 浅合并更新并广播 */
    setState(patch, options) {
      const opts = options || {};
      this.state = Object.assign({}, this.state, patch);
      if (opts.silent) return this.state;

      // 修复要点：广播时不能把 this 带进回调。
      // 之前写法 this.listeners.forEach(function (listener) { listener(this.state); })
      // 中回调是普通函数，严格模式下 this === undefined，读 this.state 会抛
      // TypeError，异常又被 catch 吞掉，于是所有订阅者从未被真正调用，界面一直停在初始化态。
      // 这里先把状态与监听器快照取到局部变量，再用索引循环，彻底不依赖 this。
      const nextState = this.state;
      const listeners = Array.from(this.listeners);
      for (let i = 0; i < listeners.length; i++) {
        const listener = listeners[i];
        try {
          listener(nextState);
        } catch (err) {
          console.error('[BPC] state listener 执行出错', err);
        }
      }
      return nextState;
    }

    subscribe(listener) {
      this.listeners.add(listener);
      const self = this;
      return function () {
        self.listeners.delete(listener);
      };
    }
  }

  BPC.AppStore = AppStore;
})(globalThis);

  // ---------- [11/22] src/ui/tooltip.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * Tooltip 组件：单例浮层，悬停日格时展示当日稿件明细（封面 + 标题 + 跳转链接）。
 *
 * 浮层挂在 shadow root 内，position: fixed 相对视口定位，
 * 支持从日格移入浮层继续点击标题（两者之间有 180ms 宽限期）。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;

  class TooltipManager {
    constructor(root, config) {
      this.root = root;
      this.config = config || BPC.CONFIG;
      this.node = null;
      this.anchor = null;
      this.hideTimer = null;

      // 页面滚动/缩放后位置会失真，直接收起，避免浮层错位
      this._onViewportChange = this.hideNow.bind(this);
      global.addEventListener('scroll', this._onViewportChange, true);
      global.addEventListener('resize', this._onViewportChange);
    }

    /** @param {Element} anchor 触发元素 @param {Function} build (container) => void */
    show(anchor, build) {
      this.cancelHide();
      this._remove();

      const node = dom.el('div', { className: 'bpc-tooltip', attrs: { role: 'tooltip' } });
      build(node);

      node.addEventListener('mouseenter', this.cancelHide.bind(this));
      node.addEventListener('mouseleave', this.hideSoon.bind(this, 120));

      this.root.appendChild(node);
      this.node = node;
      this.anchor = anchor;
      this.position();
    }

    position() {
      if (!this.node || !this.anchor) return;
      const anchorRect = this.anchor.getBoundingClientRect();
      const rect = this.node.getBoundingClientRect();
      const pad = 8;

      let left = anchorRect.left + anchorRect.width / 2 - rect.width / 2;
      left = Math.max(pad, Math.min(left, global.innerWidth - rect.width - pad));

      let top = anchorRect.top - rect.height - pad;
      let placement = 'top';
      if (top < pad) {
        top = anchorRect.bottom + pad;
        placement = 'bottom';
      }
      if (top + rect.height > global.innerHeight - pad) {
        top = Math.max(pad, global.innerHeight - rect.height - pad);
      }

      this.node.style.left = Math.round(left) + 'px';
      this.node.style.top = Math.round(top) + 'px';
      this.node.dataset.placement = placement;
    }

    hideSoon(delayMs) {
      this.cancelHide();
      const self = this;
      this.hideTimer = setTimeout(function () {
        self._remove();
      }, delayMs === undefined ? 180 : delayMs);
    }

    cancelHide() {
      if (this.hideTimer) {
        clearTimeout(this.hideTimer);
        this.hideTimer = null;
      }
    }

    _remove() {
      if (this.node && this.node.parentNode) this.node.parentNode.removeChild(this.node);
      this.node = null;
      this.anchor = null;
    }

    hideNow() {
      this.cancelHide();
      this._remove();
    }

    destroy() {
      this.hideNow();
      global.removeEventListener('scroll', this._onViewportChange, true);
      global.removeEventListener('resize', this._onViewportChange);
    }
  }

  BPC.TooltipManager = TooltipManager;
})(globalThis);

  // ---------- [12/22] src/ui/day-cell.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 日格组件：单个日期格子的结构与着色规则，同时负责该格子的 tooltip 内容。
 *
 * 只关心「一天」的呈现，不关心月份与统计，
 * 因此调整日格外观（角标、遮罩、纹理、文案）只需改本文件 + calendar.css。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;
  const dateUtil = BPC.date;
  const CONFIG = BPC.CONFIG;

  const WEEK_CHAR = ['日', '一', '二', '三', '四', '五', '六'];

  /**
   * 创建日格
   * @param {object} ctx
   *   cell         {key, day, inMonth, date}
   *   day          DayIndex.getDay(key) 的结果
   *   isToday      是否今天
   *   isLinked     是否属于宿主列表当前页涉及的日期
   *   isSelected   是否被点击选中
   *   gap          DayIndex.gapInfo(key) 的结果或 null
   *   maxCount     当月最大发布数（预留，用于将来做相对着色）
   */
  function createDayCell(ctx) {
    const cell = ctx.cell;
    const day = ctx.day || { count: 0, items: [], pendingCount: 0, scheduledCount: 0 };
    const level = BPC.levelForCount(day.count);

    const classes = ['bpc-day', 'bpc-day--level-' + level];
    if (!cell.inMonth) classes.push('bpc-day--outside');
    if (day.count > 0) classes.push('bpc-day--filled');
    if (ctx.isToday) classes.push('bpc-day--today');
    if (ctx.isLinked) classes.push('bpc-day--linked');
    if (ctx.isSelected) classes.push('bpc-day--selected');
    if (ctx.gap) classes.push('bpc-day--gap');
    if (day.pendingCount > 0) classes.push('bpc-day--pending');

    const children = [
      dom.el('span', { className: 'bpc-day__num', text: cell.day })
    ];

    if (day.count > 0) {
      children.push(
        dom.el('span', {
          className: 'bpc-day__count',
          text: day.count > 99 ? '99+' : String(day.count)
        })
      );
    }

    if (day.pendingCount > 0) {
      // 定时待发：右下角三角角标 + 半透明遮罩
      children.push(dom.el('span', { className: 'bpc-day__flag', title: '定时待发 ' + day.pendingCount + ' 篇' }));
      children.push(dom.el('span', { className: 'bpc-day__veil' }));
    }

    if (ctx.gap) {
      children.push(dom.el('span', { className: 'bpc-day__gapdot', text: '·' }));
    }

    const titleParts = [cell.key];
    if (day.count > 0) {
      titleParts.push('发布 ' + day.count + ' 篇');
      if (day.pendingCount > 0) titleParts.push('其中定时待发 ' + day.pendingCount + ' 篇');
    } else {
      titleParts.push('无发布');
    }
    if (ctx.gap) titleParts.push('距上次发布已过 ' + ctx.gap.sinceLast + ' 天');

    return dom.el(
      'div',
      {
        className: classes.join(' '),
        title: titleParts.join(' · '),
        attrs: { 'data-key': cell.key, role: 'gridcell' },
        dataset: { key: cell.key }
      },
      children
    );
  }

  /**
   * 构建 tooltip 内容（当日稿件列表）
   * @param {Element} container
   * @param {object} payload { cell, day, gap }
   */
  function buildDayTooltip(container, payload) {
    const cell = payload.cell;
    const day = payload.day || { count: 0, items: [], pendingCount: 0, scheduledCount: 0 };
    const gap = payload.gap;
    const date = dateUtil.fromDateKey(cell.key);
    const limit = CONFIG.CALENDAR.TOOLTIP_MAX_ITEMS;

    container.appendChild(
      dom.el('div', { className: 'bpc-tooltip__head' }, [
        dom.el('span', {
          className: 'bpc-tooltip__date',
          text:
            date.getFullYear() +
            ' 年 ' +
            dateUtil.pad2(date.getMonth() + 1) +
            ' 月 ' +
            dateUtil.pad2(date.getDate()) +
            ' 日 周' +
            WEEK_CHAR[date.getDay()]
        }),
        dom.el('span', {
          className: 'bpc-tooltip__meta',
          text: day.count > 0 ? '共 ' + day.count + ' 篇' : '无发布'
        })
      ])
    );

    if (day.pendingCount > 0) {
      container.appendChild(
        dom.el('div', {
          className: 'bpc-tooltip__note',
          text: '含 ' + day.pendingCount + ' 篇定时待发稿件（按定时发布时间统计）'
        })
      );
    }

    if (gap) {
      container.appendChild(
        dom.el('div', {
          className: 'bpc-tooltip__note bpc-tooltip__note--gap',
          text: '距上次发布已过 ' + gap.sinceLast + ' 天（本段连续 ' + gap.length + ' 天无发布）'
        })
      );
    }

    if (day.count === 0) {
      container.appendChild(dom.el('div', { className: 'bpc-tooltip__empty', text: '当日无发布记录' }));
      return;
    }

    const list = dom.el('ul', { className: 'bpc-tooltip__list' });
    day.items.slice(0, limit).forEach(function (item) {
      const link = dom.el(
        'a',
        {
          className: 'bpc-tipitem__link',
          attrs: { href: item.url, target: '_blank', rel: 'noopener noreferrer' }
        },
        [
          dom.el('img', {
            className: 'bpc-tipitem__cover',
            attrs: {
              src: item.cover,
              alt: '',
              loading: 'lazy',
              referrerpolicy: 'no-referrer'
            }
          }),
          dom.el('span', { className: 'bpc-tipitem__title', text: item.title })
        ]
      );

      list.appendChild(
        dom.el('li', { className: 'bpc-tipitem' }, [
          link,
          dom.el('span', { className: 'bpc-tipitem__time' }, [
            dom.el('span', { text: dateUtil.formatClock(item.publishTs) }),
            item.isPending
              ? dom.el('span', { className: 'bpc-tag bpc-tag--pending', text: '定时' })
              : item.isScheduled
              ? dom.el('span', { className: 'bpc-tag', text: '定时发布' })
              : null
          ])
        ])
      );
    });

    container.appendChild(list);

    if (day.items.length > limit) {
      container.appendChild(
        dom.el('div', {
          className: 'bpc-tooltip__more',
          text: '另有 ' + (day.items.length - limit) + ' 篇，点击日格查看完整列表'
        })
      );
    }
  }

  BPC.DayCell = {
    create: createDayCell,
    buildTooltip: buildDayTooltip,
    WEEK_CHAR: WEEK_CHAR
  };
})(globalThis);

  // ---------- [13/22] src/ui/month-grid.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 月份网格组件：负责一整个月的格子布局与事件委托（悬停 / 点击）。
 *
 * 数据从 DayIndex 读取，本组件不参与统计计算。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;
  const dateUtil = BPC.date;
  const CONFIG = BPC.CONFIG;

  class MonthGrid {
    constructor(options) {
      const opts = options || {};
      this.config = opts.config || CONFIG;
      this.onDayHover = opts.onDayHover || function () {};
      this.onDayLeave = opts.onDayLeave || function () {};
      this.onDayClick = opts.onDayClick || function () {};

      this.node = dom.el('div', { className: 'bpc-grid', attrs: { role: 'grid' } });
      this._hoverKey = '';
      this._bindEvents();
    }

    _findCell(target) {
      if (!target || !target.closest) return null;
      return target.closest('.bpc-day');
    }

    _bindEvents() {
      const self = this;

      this.node.addEventListener('mouseover', function (event) {
        const cellNode = self._findCell(event.target);
        if (!cellNode) return;
        const key = cellNode.dataset.key;
        if (!key || key === self._hoverKey) return;
        if (self._hoverKey) self.onDayLeave(self._hoverKey);
        self._hoverKey = key;
        self.onDayHover(key, cellNode);
      });

      this.node.addEventListener('mouseleave', function () {
        if (self._hoverKey) {
          self.onDayLeave(self._hoverKey);
          self._hoverKey = '';
        }
      });

      this.node.addEventListener('click', function (event) {
        const cellNode = self._findCell(event.target);
        if (!cellNode) return;
        const key = cellNode.dataset.key;
        if (key) self.onDayClick(key, cellNode);
      });
    }

    /**
     * 渲染某月
     * @param {object} ctx { year, month, dayIndex, linkedDateKeys:Set, selectedKey:string }
     */
    render(ctx) {
      const self = this;
      const config = this.config;
      const dayIndex = ctx.dayIndex;
      const linked = ctx.linkedDateKeys || new Set();
      const today = dateUtil.todayKey();

      dom.clear(this.node);
      this._hoverKey = '';

      // 星期头
      this.node.appendChild(
        dom.el(
          'div',
          { className: 'bpc-grid__week' },
          config.CALENDAR.WEEK_LABELS.map(function (label, index) {
            return dom.el('span', {
              className: 'bpc-weekcell' + (index === 0 || index === 6 ? ' bpc-weekcell--weekend' : ''),
              text: label
            });
          })
        )
      );

      if (!dayIndex) {
        this.node.appendChild(dom.el('div', { className: 'bpc-grid__placeholder', text: '正在加载数据…' }));
        return;
      }

      const cells = dateUtil.buildMonthCells(ctx.year, ctx.month);
      const frag = document.createDocumentFragment();

      cells.forEach(function (cell) {
        frag.appendChild(
          BPC.DayCell.create({
            cell: cell,
            day: dayIndex.getDay(cell.key),
            isToday: cell.key === today,
            isLinked: linked.has(cell.key),
            isSelected: ctx.selectedKey === cell.key,
            gap: cell.inMonth ? dayIndex.gapInfo(cell.key) : null
          })
        );
      });

      this.node.appendChild(frag);
    }

    destroy() {
      if (this.node && this.node.parentNode) this.node.parentNode.removeChild(this.node);
    }
  }

  BPC.MonthGrid = MonthGrid;
})(globalThis);

  // ---------- [14/22] src/ui/legend.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 图例组件：说明日格颜色分档与特殊标记。
 * 调整图例文案/顺序只改这里（色值在 styles/tokens.css）。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;
  const CONFIG = BPC.CONFIG;

  const EXTRA_ITEMS = [
    { className: 'bpc-swatch--today', label: '今日' },
    { className: 'bpc-swatch--pending', label: '定时待发' },
    { className: 'bpc-swatch--gap', label: '连续 ' + CONFIG.CALENDAR.GAP_THRESHOLD_DAYS + ' 天以上无发布' },
    { className: 'bpc-swatch--linked', label: '当前列表页涉及日期' }
  ];

  function renderLegend(node) {
    if (!node) return;
    dom.clear(node);

    const bucketItems = CONFIG.CALENDAR.BUCKETS.map(function (bucket) {
      return { className: 'bpc-swatch--level-' + bucket.level, label: bucket.label };
    });

    bucketItems.concat(EXTRA_ITEMS).forEach(function (item) {
      node.appendChild(
        dom.el('span', { className: 'bpc-legend__item' }, [
          dom.el('span', { className: 'bpc-swatch ' + item.className }),
          dom.el('span', { className: 'bpc-legend__label', text: item.label })
        ])
      );
    });
  }

  BPC.renderLegend = renderLegend;
})(globalThis);

  // ---------- [15/22] src/ui/stats-bar.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 统计栏组件：展示今日发布数 / 本月合计 / 连续更新天数 / 最近断更天数。
 * 指标由 DayIndex.stats() 计算，本文件只负责呈现与文案。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;

  function metric(label, value, unit, extra, tone) {
    return dom.el('div', { className: 'bpc-metric' + (tone ? ' bpc-metric--' + tone : '') }, [
      dom.el('div', { className: 'bpc-metric__value' }, [
        dom.el('span', { text: String(value) }),
        dom.el('span', { className: 'bpc-metric__unit', text: unit })
      ]),
      dom.el('div', { className: 'bpc-metric__label', text: label }),
      extra ? dom.el('div', { className: 'bpc-metric__extra', text: extra }) : null
    ]);
  }

  /**
   * @param {Element} node 容器
   * @param {object} stats DayIndex.stats(year, month) 的结果
   */
  function renderStatsBar(node, stats) {
    if (!node) return;
    dom.clear(node);
    if (!stats) return;

    const gapTone = stats.gapDays >= 3 ? 'warn' : '';
    const streakTone = stats.streak >= 3 ? 'good' : '';

    node.appendChild(metric('今日发布', stats.today, '篇', stats.todayPending ? '定时待发 ' + stats.todayPending + ' 篇' : ''));
    node.appendChild(
      metric('本月合计', stats.monthTotal, '篇', '有发布 ' + stats.monthActiveDays + ' 天')
    );
    node.appendChild(metric('连续更新', stats.streak, '天', streakTone === 'good' ? '保持中' : '', streakTone));
    node.appendChild(
      metric(
        '最近断更',
        stats.gapDays,
        '天',
        stats.gapDays === 0 ? '今日已发布' : '距上次发布',
        gapTone
      )
    );
    node.appendChild(metric('本月定时待发', stats.monthPending, '篇', '按定时时间归日'));
    node.appendChild(metric('历史累计', stats.totalAll, '篇', '有发布 ' + stats.activeDaysAll + ' 天'));
  }

  BPC.renderStatsBar = renderStatsBar;
})(globalThis);

  // ---------- [16/22] src/ui/detail-panel.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 当日稿件明细面板：点击日格后在本地面板内反查该日稿件（数据来自缓存，不发起请求）。
 * 每条稿件可点击跳转到 B 站稿件页。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;
  const dateUtil = BPC.date;

  class DetailPanel {
    constructor(options) {
      const opts = options || {};
      this.onClose = opts.onClose || function () {};
      this.node = dom.el('div', { className: 'bpc-detail', attrs: { hidden: '' } });
      this._listNode = null;
    }

    clear() {
      dom.clear(this.node);
      this.node.setAttribute('hidden', '');
      this._listNode = null;
    }

    /**
     * @param {object} ctx { dateKey, day, linkedBvids? }
     */
    render(ctx) {
      const dateKey = ctx.dateKey;
      const day = ctx.day || { count: 0, items: [] };
      const self = this;
      const date = dateUtil.fromDateKey(dateKey);

      dom.clear(this.node);
      this.node.removeAttribute('hidden');

      const head = dom.el('div', { className: 'bpc-detail__head' }, [
        dom.el('span', {
          className: 'bpc-detail__title',
          text:
            date.getFullYear() +
            ' 年 ' +
            dateUtil.pad2(date.getMonth() + 1) +
            ' 月 ' +
            dateUtil.pad2(date.getDate()) +
            ' 日 · 共 ' +
            day.count +
            ' 篇'
        }),
        dom.el(
          'button',
          {
            className: 'bpc-btn bpc-btn--ghost',
            attrs: { type: 'button' },
            on: {
              click: function () {
                self.clear();
                self.onClose();
              }
            }
          },
          '收起明细'
        )
      ]);
      this.node.appendChild(head);

      if (!day.count) {
        this.node.appendChild(dom.el('div', { className: 'bpc-detail__empty', text: '当日没有发布记录' }));
        return;
      }

      const list = dom.el('ul', { className: 'bpc-detail__list' });

      day.items.forEach(function (item) {
        const row = dom.el('li', { className: 'bpc-detail__row' }, [
          dom.el('span', { className: 'bpc-detail__time', text: dateUtil.formatClock(item.publishTs) }),
          dom.el(
            'a',
            {
              className: 'bpc-detail__link',
              text: item.title,
              attrs: { href: item.url, target: '_blank', rel: 'noopener noreferrer', title: item.title }
            }
          ),
          item.isPending
            ? dom.el('span', { className: 'bpc-tag bpc-tag--pending', text: '定时待发' })
            : item.isScheduled
            ? dom.el('span', { className: 'bpc-tag', text: '定时发布' })
            : null,
          dom.el('span', { className: 'bpc-detail__state', text: item.stateDesc })
        ]);
        list.appendChild(row);
      });

      this.node.appendChild(list);
      this._listNode = list;
    }
  }

  BPC.DetailPanel = DetailPanel;
})(globalThis);

  // ---------- [17/22] src/ui/panel-header.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 面板头部：标题、月份切换、状态文案、手动刷新按钮、同步进度条。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;
  const dateUtil = BPC.date;

  class PanelHeader {
    constructor(options) {
      const opts = options || {};
      this.onPrev = opts.onPrev || function () {};
      this.onNext = opts.onNext || function () {};
      this.onToday = opts.onToday || function () {};
      this.onRefresh = opts.onRefresh || function () {};

      const self = this;

      this.monthLabelNode = dom.el('span', { className: 'bpc-header__label', text: '' });
      this.statusNode = dom.el('span', { className: 'bpc-status', text: '正在初始化…' });
      this.refreshBtn = dom.el(
        'button',
        {
          className: 'bpc-btn bpc-btn--primary',
          attrs: { type: 'button', title: '增量拉取前 2 页并与缓存合并' },
          on: {
            click: function () {
              self.onRefresh();
            }
          }
        },
        '同步数据'
      );

      this.progressBar = dom.el('div', { className: 'bpc-progress__bar' });
      this.progressText = dom.el('span', { className: 'bpc-progress__text', text: '' });
      this.progressNode = dom.el('div', { className: 'bpc-progress', attrs: { hidden: '' } }, [
        dom.el('div', { className: 'bpc-progress__track' }, [this.progressBar]),
        this.progressText
      ]);

      this.node = dom.el('div', { className: 'bpc-header' }, [
        dom.el('div', { className: 'bpc-header__brand' }, [
          dom.el('span', { className: 'bpc-header__dot' }),
          dom.el('span', { className: 'bpc-header__title', text: '发布日历' }),
          this.statusNode
        ]),
        dom.el('div', { className: 'bpc-header__month' }, [
          dom.el(
            'button',
            {
              className: 'bpc-btn bpc-btn--icon',
              attrs: { type: 'button', title: '上一月（←）' },
              on: { click: function () { self.onPrev(); } }
            },
            '‹'
          ),
          this.monthLabelNode,
          dom.el(
            'button',
            {
              className: 'bpc-btn bpc-btn--icon',
              attrs: { type: 'button', title: '下一月（→）' },
              on: { click: function () { self.onNext(); } }
            },
            '›'
          ),
          dom.el(
            'button',
            {
              className: 'bpc-btn bpc-btn--ghost',
              attrs: { type: 'button', title: '回到本月（T）' },
              on: { click: function () { self.onToday(); } }
            },
            '本月'
          )
        ]),
        dom.el('div', { className: 'bpc-header__actions' }, [this.refreshBtn])
      ]);
    }

    /** 更新月份标题与状态文案 */
    update(ctx) {
      if (ctx.year !== undefined && ctx.month !== undefined) {
        this.monthLabelNode.textContent = dateUtil.monthLabel(ctx.year, ctx.month);
      }
      if (ctx.statusText !== undefined) {
        this.statusNode.textContent = ctx.statusText;
        this.statusNode.dataset.tone = ctx.statusTone || 'normal';
      }
      if (ctx.syncing !== undefined) {
        this.refreshBtn.disabled = !!ctx.syncing;
        this.refreshBtn.textContent = ctx.syncing ? '同步中…' : '同步数据';
      }
      if (ctx.progress !== undefined) this.setProgress(ctx.progress);
    }

    /** @param {{done:number,total:number,phase:string}|null} progress */
    setProgress(progress) {
      if (!progress || !progress.total) {
        this.progressNode.setAttribute('hidden', '');
        this.progressBar.style.width = '0%';
        this.progressText.textContent = '';
        return;
      }
      this.progressNode.removeAttribute('hidden');
      const percent = Math.min(100, Math.round((progress.done / progress.total) * 100));
      this.progressBar.style.width = percent + '%';
      const prefix = progress.phase === 'incremental' ? '增量同步' : '正在同步';
      this.progressText.textContent =
        prefix + ' ' + progress.done + '/' + progress.total + ' 页（' + percent + '%）';
    }
  }

  BPC.PanelHeader = PanelHeader;
})(globalThis);

  // ---------- [18/22] src/ui/calendar-view.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 日历视图协调层：组装头部、网格、图例、统计栏、明细面板，并处理视图内交互
 * （月份切换、键盘 ← →、悬停 tooltip、点击日格）。
 *
 * 本组件不接触网络与存储，只消费 store 里的状态 + 回调给 app 处理数据动作。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;
  const dateUtil = BPC.date;
  const CONFIG = BPC.CONFIG;

  class CalendarView {
    constructor(options) {
      const opts = options || {};
      this.root = opts.shadowRoot;
      this.config = opts.config || CONFIG;
      this.handlers = opts.handlers || {};

      const now = new Date();
      this.viewState = {
        year: now.getFullYear(),
        month: now.getMonth(),
        selectedKey: '',
        linkedDateKeys: new Set()
      };

      this.state = null;
      this.dayIndex = null;
      this.tooltip = null;
      this._built = false;
      this._keydownHandler = this._onKeydown.bind(this);
    }

    /* ------------------------------- 骨架 ------------------------------- */

    build() {
      if (this._built) return this;
      const self = this;

      this.header = new BPC.PanelHeader({
        onPrev: function () { self.shiftMonth(-1); },
        onNext: function () { self.shiftMonth(1); },
        onToday: function () { self.goToday(); },
        onRefresh: function () {
          if (self.handlers.onRefresh) self.handlers.onRefresh();
        }
      });

      this.grid = new BPC.MonthGrid({
        onDayHover: function (key, cellNode) { self._showTooltip(key, cellNode); },
        onDayLeave: function () { self.tooltip.hideSoon(); },
        onDayClick: function (key) { self._selectDay(key); }
      });

      this.legendNode = dom.el('div', { className: 'bpc-legend' });
      BPC.renderLegend(this.legendNode);

      this.statsNode = dom.el('div', { className: 'bpc-stats' });

      this.detail = new BPC.DetailPanel({
        onClose: function () {
          self.viewState.selectedKey = '';
          if (self.state) self.render(self.state);
        }
      });

      this.footerNode = dom.el('div', { className: 'bpc-footer', text: '' });

      this.panel = dom.el('section', { className: 'bpc-panel' }, [
        this.header.node,
        this.header.progressNode,
        this.grid.node,
        this.legendNode,
        this.statsNode,
        this.detail.node,
        this.footerNode
      ]);

      // 注意：不能清空 shadow root，否则会把 mount 注入的样式 <link> 一并删掉
      if (this.panel && this.panel.parentNode) this.panel.parentNode.removeChild(this.panel);
      this.root.appendChild(this.panel);
      this.tooltip = new BPC.TooltipManager(this.root, this.config);

      document.addEventListener('keydown', this._keydownHandler);
      this._built = true;
      return this;
    }

    /* ------------------------------- 交互 ------------------------------- */

    _isEditableTarget(target) {
      if (!target || !target.tagName) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    }

    _onKeydown(event) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (this._isEditableTarget(event.target)) return;

      if (event.key === 'ArrowLeft') {
        this.shiftMonth(-1);
      } else if (event.key === 'ArrowRight') {
        this.shiftMonth(1);
      } else if (event.key === 't' || event.key === 'T') {
        this.goToday();
      }
    }

    shiftMonth(delta) {
      this.tooltip.hideNow();
      // 换月后旧的选中日期已不在视图内，一并收起明细
      this.viewState.selectedKey = '';
      const next = dateUtil.shiftMonth(this.viewState.year, this.viewState.month, delta);
      this.viewState.year = next.year;
      this.viewState.month = next.month;
      if (this.state) this.render(this.state);
    }

    goToday() {
      const now = new Date();
      this.viewState.year = now.getFullYear();
      this.viewState.month = now.getMonth();
      if (this.state) this.render(this.state);
    }

    _showTooltip(key, cellNode) {
      if (!this.dayIndex) return;
      const self = this;
      const cell = {
        key: key,
        day: dateUtil.fromDateKey(key).getDate(),
        inMonth: true
      };
      this.tooltip.show(cellNode, function (container) {
        BPC.DayCell.buildTooltip(container, {
          cell: cell,
          day: self.dayIndex.getDay(key),
          gap: self.dayIndex.gapInfo(key)
        });
      });
    }

    _selectDay(key) {
      this.tooltip.hideNow();
      this.viewState.selectedKey = key;
      if (this.state) this.render(this.state);
      if (this.handlers.onSelectDay) {
        this.handlers.onSelectDay(key, this.dayIndex ? this.dayIndex.getDay(key) : null);
      }
    }

    setLinkedDates(keys) {
      this.viewState.linkedDateKeys = keys instanceof Set ? keys : new Set(keys || []);
      if (this.state) this.render(this.state);
    }

    setProgress(progress) {
      this.header.setProgress(progress);
    }

    /* ------------------------------- 渲染 ------------------------------- */

    _statusText(state) {
      if (!state) return { text: '正在初始化…', tone: 'normal' };
      if (state.status === 'loading') return { text: '正在同步稿件数据…', tone: 'normal' };
      if (state.status === 'degraded') {
        const minutes = Math.ceil((state.riskRemainMs || 0) / 60000);
        return {
          text: '触发 B 站风控，已停止请求，展示缓存（冷却约 ' + minutes + ' 分钟）',
          tone: 'warn'
        };
      }
      if (state.status === 'error') return { text: state.error || '数据加载失败', tone: 'warn' };
      if (state.status === 'ready') {
        const suffix = state.fromCache ? '缓存数据' : '已同步';
        return { text: suffix + ' · ' + dateUtil.relativeFromNow(state.fetchedAt), tone: 'normal' };
      }
      return { text: '准备中…', tone: 'normal' };
    }

    render(state) {
      if (!this._built) this.build();
      this.state = state;
      this.dayIndex = state.dayIndex || null;

      const status = this._statusText(state);
      this.header.update({
        year: this.viewState.year,
        month: this.viewState.month,
        statusText: status.text,
        statusTone: status.tone,
        syncing: !!state.syncing
      });

      this.grid.render({
        year: this.viewState.year,
        month: this.viewState.month,
        dayIndex: this.dayIndex,
        linkedDateKeys: this.viewState.linkedDateKeys,
        selectedKey: this.viewState.selectedKey
      });

      BPC.renderStatsBar(this.statsNode, this.dayIndex ? this.dayIndex.stats(this.viewState.year, this.viewState.month) : null);

      if (this.viewState.selectedKey && this.dayIndex) {
        this.detail.render({
          dateKey: this.viewState.selectedKey,
          day: this.dayIndex.getDay(this.viewState.selectedKey)
        });
      } else {
        this.detail.clear();
      }

      this._renderFooter(state);
    }

    _renderFooter(state) {
      const parts = ['数据来源 /x/web/archives'];
      if (state && state.total) parts.push('接口总量 ' + state.total + ' 篇');
      if (state && state.items) parts.push('本地 ' + state.items.length + ' 篇');
      if (state && state.fetchedAt) parts.push('最后同步 ' + dateUtil.relativeFromNow(state.fetchedAt));
      parts.push('缓存有效期 ' + Math.round(this.config.STORAGE.TTL_MS / 3600000) + ' 小时');
      if (state && state.error) parts.push('提示：' + state.error);
      this.footerNode.textContent = parts.join(' · ');
    }

    destroy() {
      document.removeEventListener('keydown', this._keydownHandler);
      if (this.tooltip) this.tooltip.destroy();
      if (this.grid) this.grid.destroy();
      this._built = false;
    }
  }

  BPC.CalendarView = CalendarView;
})(globalThis);

  // ---------- [19/22] src/theme/host-palette.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 宿主取色着色模块（单一职责）
 *
 * 只做三件事，不涉及挂载 / 视图 / 数据：
 *   1. 采样：沿目标容器祖先链向上，找到第一个「背景不透明」的节点，作为基准色源
 *   2. 派生：由基准色算出整组日历配色令牌（比宿主底色略灰一档，深色宿主反向派生）
 *   3. 注入：把令牌以 :host{--bpc-*: ...} 写进 Shadow DOM，覆盖 tokens.css 的默认兜底值
 *
 * 触发重采样：页面主题类 / 行内样式变化、系统主题变化、窗口尺寸变化、挂载点结构变化。
 * 无 JS 取色能力（无 getComputedStyle）时不做任何注入，自动回落到 tokens.css 默认令牌。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;

  const STYLE_ID = 'bpc-host-palette';

  /** 派生算法的默认参数（可被 CONFIG.COLOR 覆盖） */
  const DEFAULTS = {
    ACCENT: '#21a05a',
    BRAND: '#00aeec',
    PENDING: '#ff8f1f',
    WARN: '#f04a4a',
    // 中性色向灰靠拢：最终饱和度 = min(基准饱和度 * GRAY_PULL, MAX_NEUTRAL_SAT)
    GRAY_PULL: 0.3,
    MAX_NEUTRAL_SAT: 10,
    // 面板相对宿主底色的亮度偏移（浅色宿主向下压、深色宿主向上提）
    PANEL_STEP: 3,
    REFRESH_DEBOUNCE_MS: 200
  };

  /* ------------------------------------------------------------------ */
  /* 颜色基础运算                                                        */
  /* ------------------------------------------------------------------ */

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  /** 解析 rgb()/rgba()/#hex 为 {r,g,b,a}，无法解析返回 null（transparent 也视为 null） */
  function parseColor(input) {
    if (!input || typeof input !== 'string') return null;
    const text = input.trim().toLowerCase();
    if (!text || text === 'transparent' || text === 'none' || text === 'initial' || text === 'inherit') {
      return null;
    }

    if (text.charAt(0) === '#') {
      const hex = text.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        const r = parseInt(hex.charAt(0) + hex.charAt(0), 16);
        const g = parseInt(hex.charAt(1) + hex.charAt(1), 16);
        const b = parseInt(hex.charAt(2) + hex.charAt(2), 16);
        const a = hex.length === 4 ? parseInt(hex.charAt(3) + hex.charAt(3), 16) / 255 : 1;
        if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
        return { r: r, g: g, b: b, a: a };
      }
      if (hex.length === 6 || hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
        if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
        return { r: r, g: g, b: b, a: a };
      }
      return null;
    }

    const fn = /^rgba?\(([^)]*)\)$/.exec(text);
    if (!fn) return null;
    const parts = fn[1].split(/[,\s/]+/).filter(function (item) { return item !== ''; });
    if (parts.length < 3) return null;

    function channel(raw) {
      if (raw.charAt(raw.length - 1) === '%') return (parseFloat(raw) / 100) * 255;
      return parseFloat(raw);
    }

    const r = channel(parts[0]);
    const g = channel(parts[1]);
    const b = channel(parts[2]);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
    let a = 1;
    if (parts.length >= 4) {
      const raw = parts[3];
      a = raw.charAt(raw.length - 1) === '%' ? parseFloat(raw) / 100 : parseFloat(raw);
      if (isNaN(a)) a = 1;
    }
    return { r: clamp(Math.round(r), 0, 255), g: clamp(Math.round(g), 0, 255), b: clamp(Math.round(b), 0, 255), a: clamp(a, 0, 1) };
  }

  function rgbToHsl(rgb) {
    const r = rgb.r / 255;
    const g = rgb.g / 255;
    const b = rgb.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    let h = 0;
    let s = 0;
    if (d > 1e-6) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return { h: h, s: s * 100, l: l * 100 };
  }

  function hslToRgb(hsl) {
    const h = (((hsl.h % 360) + 360) % 360) / 360;
    const s = clamp(hsl.s, 0, 100) / 100;
    const l = clamp(hsl.l, 0, 100) / 100;
    if (s === 0) {
      const v = Math.round(l * 255);
      return { r: v, g: v, b: v, a: 1 };
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;

    function hue(t) {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    }

    return {
      r: Math.round(hue(h + 1 / 3) * 255),
      g: Math.round(hue(h) * 255),
      b: Math.round(hue(h - 1 / 3) * 255),
      a: 1
    };
  }

  function channelLuminance(value) {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(rgb) {
    return 0.2126 * channelLuminance(rgb.r) + 0.7152 * channelLuminance(rgb.g) + 0.0722 * channelLuminance(rgb.b);
  }

  function contrastRatio(a, b) {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  /** 把 top 按 alpha 叠到 bottom 上 */
  function mix(top, bottom, alpha) {
    const a = clamp(alpha, 0, 1);
    return {
      r: Math.round(top.r * a + bottom.r * (1 - a)),
      g: Math.round(top.g * a + bottom.g * (1 - a)),
      b: Math.round(top.b * a + bottom.b * (1 - a)),
      a: 1
    };
  }

  function toHex(rgb) {
    function part(value) {
      const hex = clamp(Math.round(value), 0, 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    }
    return '#' + part(rgb.r) + part(rgb.g) + part(rgb.b);
  }

  function toRgba(rgb, alpha) {
    const a = Math.round(clamp(alpha, 0, 1) * 100) / 100;
    return 'rgba(' + Math.round(rgb.r) + ', ' + Math.round(rgb.g) + ', ' + Math.round(rgb.b) + ', ' + a + ')';
  }

  /* ------------------------------------------------------------------ */
  /* 1. 采样：找第一个不透明的祖先背景                                    */
  /* ------------------------------------------------------------------ */

  /** 从最底层开始做 alpha 合成（layers[0] 是最靠近目标元素的一层） */
  function compositeLayers(layers) {
    let result = layers[layers.length - 1];
    for (let i = layers.length - 2; i >= 0; i -= 1) {
      result = mix(layers[i], result, layers[i].a);
    }
    return { r: result.r, g: result.g, b: result.b, a: 1 };
  }

  /**
   * 沿祖先链向上采样真实底色
   * @param {Element} node 目标容器（可以是透明包装层）
   * @returns {{rgb:{r:number,g:number,b:number}, sourceNode:Element}|null}
   */
  function resolveBaseColor(node) {
    if (!node || node.nodeType !== 1) return null;
    if (typeof global.getComputedStyle !== 'function') return null;

    const layers = [];
    let current = node;
    let sourceNode = null;
    let guard = 0;

    while (current && current.nodeType === 1 && guard < 64) {
      guard += 1;
      let computed = null;
      try {
        computed = global.getComputedStyle(current);
      } catch (err) {
        computed = null;
      }
      if (computed) {
        const color = parseColor(computed.backgroundColor || '');
        if (color && color.a > 0.02) {
          layers.push(color);
          // 视为不透明即可停止（0.9 以上肉眼已无法分辨）
          if (color.a >= 0.9) {
            sourceNode = current;
            break;
          }
        }
      }
      current = current.parentElement;
    }

    if (!layers.length) return null;
    // 一路半透明直到 <html>：按白底兜底合成
    if (!sourceNode) {
      layers.push({ r: 255, g: 255, b: 255, a: 1 });
      sourceNode = global.document ? global.document.documentElement : null;
    }

    return { rgb: compositeLayers(layers), sourceNode: sourceNode };
  }

  /** 采样目标节点：优先配置里的语义容器，退化为宿主节点父级 */
  function resolveTargetNode(config, host) {
    const colorCfg = (config && config.COLOR) || {};
    const selectors = colorCfg.TARGET_SELECTORS || [];
    const doc = global.document;
    if (doc && doc.querySelector) {
      for (let i = 0; i < selectors.length; i += 1) {
        let el = null;
        try {
          el = doc.querySelector(selectors[i]);
        } catch (err) {
          el = null;
        }
        if (el) return el;
      }
    }
    if (host && host.parentElement) return host.parentElement;
    return doc ? doc.body : null;
  }

  /* ------------------------------------------------------------------ */
  /* 2. 派生：基准色 → 整组令牌                                          */
  /* ------------------------------------------------------------------ */

  /**
   * 由宿主底色派生配色令牌
   * 规则：中性色沿用基准色相但向灰靠拢（饱和度下调），亮度按深浅方向轻微偏移一档；
   *       日格着色以语义色相与派生后的面板底色混合，自动获得浅色/深色两套层级。
   * @param {{r:number,g:number,b:number}} base 宿主真实底色
   * @param {{color?:object}} [options]
   */
  function derivePalette(base, options) {
    const opts = options || {};
    const source = opts.color || (CONFIG && CONFIG.COLOR) || {};

    function setting(name) {
      const value = source[name];
      return value === undefined || value === null ? DEFAULTS[name] : value;
    }

    const baseHsl = rgbToHsl(base);
    const dark = relativeLuminance(base) < 0.33;
    const dir = dark ? 1 : -1;
    const panelStep = Number(setting('PANEL_STEP'));

    // 中性色族：色相跟随宿主，饱和度向灰靠拢
    const neutralH = baseHsl.h;
    const neutralS = Math.min(baseHsl.s * Number(setting('GRAY_PULL')), Number(setting('MAX_NEUTRAL_SAT')));

    function neutral(deltaStep, satScale) {
      return hslToRgb({
        h: neutralH,
        s: neutralS * (satScale === undefined ? 1 : satScale),
        l: clamp(baseHsl.l + dir * deltaStep, 0, 100)
      });
    }

    const bg = neutral(panelStep);
    const bgSofter = neutral(panelStep + 1.5);
    const bgSoft = neutral(panelStep + 3.4);
    const divider = neutral(panelStep + 6);
    const border = neutral(panelStep + 8.5);
    const borderStrong = neutral(panelStep + 14);
    // tooltip 是浮层：比面板再贴近宿主一档（浅色更白、深色更亮），靠阴影分层
    const tooltipBg = neutral(dark ? Math.max(panelStep, 4) : 0.6, 0.4);

    // 文字三级
    const textL = dark ? clamp(baseHsl.l + 66, 78, 96) : clamp(baseHsl.l - 86, 8, 22);
    const textSubL = dark ? clamp(baseHsl.l + 52, 58, 78) : clamp(baseHsl.l - 60, 26, 46);
    const textFaintL = dark ? clamp(baseHsl.l + 26, 34, 56) : clamp(baseHsl.l - 36, 46, 66);
    const text = hslToRgb({ h: neutralH, s: neutralS * 0.8, l: textL });
    const textSub = hslToRgb({ h: neutralH, s: neutralS * 0.8, l: textSubL });
    const textFaint = hslToRgb({ h: neutralH, s: neutralS * 0.6, l: textFaintL });

    // 日格分档：语义色相 × 派生面板底色的混合
    const accentBase = parseColor(String(setting('ACCENT'))) || { r: 33, g: 160, b: 90, a: 1 };
    const accentHsl = rgbToHsl(accentBase);
    const accentForMode = hslToRgb({
      h: accentHsl.h,
      s: dark ? accentHsl.s * 0.85 : accentHsl.s,
      l: dark ? clamp(baseHsl.l + 24, 32, 58) : accentHsl.l
    });
    const tints = dark ? [0.2, 0.46, 0.9] : [0.1, 0.42, 0.9];
    const levelBg = tints.map(function (tint) {
      return mix(accentForMode, bg, tint);
    });
    const level0 = neutral(panelStep + 1.2, 0.6);

    /** 按对比度自动选深浅文字：优先带色调候选（观感统一），不够 4.5:1 才退到纯黑/纯白兜底 */
    function readableText(background) {
      const hsl = rgbToHsl(background);
      const tinted = [
        hslToRgb({ h: hsl.h, s: Math.min(hsl.s, 45), l: clamp(hsl.l * 0.3, 10, 34) }),
        hslToRgb({ h: hsl.h, s: Math.min(hsl.s, 30), l: clamp(96 - (100 - hsl.l) * 0.04, 88, 99) })
      ];
      const extremes = [{ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }];

      function bestOf(list) {
        let best = list[0];
        let bestRatio = contrastRatio(background, best);
        for (let i = 1; i < list.length; i += 1) {
          const ratio = contrastRatio(background, list[i]);
          if (ratio > bestRatio) {
            best = list[i];
            bestRatio = ratio;
          }
        }
        return { color: best, ratio: bestRatio };
      }

      const tintedBest = bestOf(tinted);
      if (tintedBest.ratio >= 4.5) return tintedBest.color;
      const extremeBest = bestOf(extremes);
      return extremeBest.ratio > tintedBest.ratio ? extremeBest.color : tintedBest.color;
    }

    const levelText = levelBg.map(readableText);
    const level0Text = hslToRgb({ h: neutralH, s: neutralS * 0.6, l: textFaintL });

    // 语义色：色相保留，亮度按宿主深浅重新定位
    const pendingBase = parseColor(String(setting('PENDING'))) || { r: 255, g: 143, b: 31, a: 1 };
    const pendingHsl = rgbToHsl(pendingBase);
    const pending = hslToRgb({
      h: pendingHsl.h,
      s: pendingHsl.s,
      // 浅色宿主压深一档，保证角标在近白面板上也能一眼看到；深色宿主提亮
      l: dark ? clamp(baseHsl.l + 46, 56, 76) : clamp(pendingHsl.l - 12, 42, 54)
    });

    const warnBase = parseColor(String(setting('WARN'))) || { r: 240, g: 74, b: 74, a: 1 };
    const warnHsl = rgbToHsl(warnBase);
    const warn = hslToRgb({
      h: warnHsl.h,
      s: warnHsl.s,
      // warn 会当正文色用（空档说明），两种模式下都要够对比
      l: dark ? clamp(baseHsl.l + 56, 60, 80) : clamp(warnHsl.l - 16, 38, 50)
    });

    const brandBase = parseColor(String(setting('BRAND'))) || { r: 0, g: 174, b: 236, a: 1 };
    const brandHsl = rgbToHsl(brandBase);
    const brand = hslToRgb({
      h: brandHsl.h,
      s: brandHsl.s,
      l: dark ? clamp(brandHsl.l + 16, 52, 72) : brandHsl.l
    });

    const gapLineBase = hslToRgb({ h: neutralH, s: neutralS * 0.6, l: textFaintL });

    const tokens = {
      '--bpc-bg': toHex(bg),
      '--bpc-bg-soft': toHex(bgSoft),
      '--bpc-bg-softer': toHex(bgSofter),
      '--bpc-border': toHex(border),
      '--bpc-border-strong': toHex(borderStrong),
      '--bpc-divider': toHex(divider),
      '--bpc-tooltip-bg': toHex(tooltipBg),
      '--bpc-text': toHex(text),
      '--bpc-text-sub': toHex(textSub),
      '--bpc-text-faint': toHex(textFaint),
      '--bpc-brand': toHex(brand),
      '--bpc-brand-weak': toRgba(brand, dark ? 0.18 : 0.12),
      '--bpc-level-0': toHex(level0),
      '--bpc-level-1': toHex(levelBg[0]),
      '--bpc-level-2': toHex(levelBg[1]),
      '--bpc-level-3': toHex(levelBg[2]),
      '--bpc-level-0-text': toHex(level0Text),
      '--bpc-level-1-text': toHex(levelText[0]),
      '--bpc-level-2-text': toHex(levelText[1]),
      '--bpc-level-3-text': toHex(levelText[2]),
      '--bpc-pending': toHex(pending),
      '--bpc-pending-soft': toRgba(pending, dark ? 0.24 : 0.18),
      '--bpc-warn': toHex(warn),
      '--bpc-good': toHex(accentForMode),
      '--bpc-gap-line': toRgba(gapLineBase, dark ? 0.34 : 0.42),
      '--bpc-gap-bg': toRgba(gapLineBase, dark ? 0.08 : 0.1),
      '--bpc-shadow': '0 8px 28px rgba(0, 0, 0, ' + (dark ? 0.5 : 0.13) + ')',
      '--bpc-shadow-sm': '0 1px 2px rgba(0, 0, 0, ' + (dark ? 0.3 : 0.05) + ')'
    };

    return {
      mode: dark ? 'dark' : 'light',
      base: { hex: toHex(base), rgb: { r: base.r, g: base.g, b: base.b }, hsl: baseHsl },
      colors: {
        bg: bg,
        bgSoft: bgSoft,
        border: border,
        tooltipBg: tooltipBg,
        text: text,
        textSub: textSub,
        textFaint: textFaint,
        level0: level0,
        levels: levelBg,
        levelTexts: levelText
      },
      tokens: tokens
    };
  }

  /* ------------------------------------------------------------------ */
  /* 3. 注入：写进 Shadow DOM                                            */
  /* ------------------------------------------------------------------ */

  /** 把令牌以 :host{} 注入 shadow，排在 tokens.css 的 <link> 之后以获得覆盖优先级 */
  function applyTokens(shadow, host, tokens, mode) {
    if (!shadow) return null;
    let styleEl = shadow.getElementById ? shadow.getElementById(STYLE_ID) : null;
    if (!styleEl) {
      const doc = global.document;
      if (!doc || !doc.createElement) return null;
      styleEl = doc.createElement('style');
      styleEl.id = STYLE_ID;
      if (styleEl.setAttribute) styleEl.setAttribute('data-bpc-palette', '1');
      if (shadow.appendChild) shadow.appendChild(styleEl);
    }
    const css = ':host{' + Object.keys(tokens).map(function (key) {
      return key + ':' + tokens[key] + ';';
    }).join('') + '}';
    if (styleEl.textContent !== css) styleEl.textContent = css;
    // 保证样式表顺序稳定在最后（页面 SPA 重渲染后可能被挤到前面）
    if (shadow.lastElementChild !== styleEl && shadow.appendChild) shadow.appendChild(styleEl);
    if (host && host.dataset) host.dataset.theme = mode;
    return styleEl;
  }

  /* ------------------------------------------------------------------ */
  /* 4. 生命周期：采样 + 自动重采样                                      */
  /* ------------------------------------------------------------------ */

  function describeNode(node) {
    if (!node || !node.tagName) return '';
    const tag = String(node.tagName).toLowerCase();
    const id = node.id ? '#' + node.id : '';
    const classes = node.className && typeof node.className === 'string'
      ? String(node.className).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(function (name) { return '.' + name; }).join('')
      : '';
    return tag + id + classes;
  }

  /**
   * 建立取色控制器
   * @param {{host:Element, shadow:ShadowRoot, config?:object, target?:Element}} options
   */
  function create(options) {
    const opts = options || {};
    const host = opts.host || null;
    const shadow = opts.shadow || null;
    const config = opts.config || CONFIG;
    const colorCfg = (config && config.COLOR) || {};
    const doc = global.document;
    const disposers = [];
    const state = {
      applied: false,
      mode: 'light',
      baseHex: '',
      source: '',
      refreshCount: 0,
      fallbackReason: '',
      palette: null
    };

    let disposed = false;
    let timer = null;
    let lastKey = '';

    function systemMode() {
      const query = global.matchMedia ? global.matchMedia('(prefers-color-scheme: dark)') : null;
      return query && query.matches ? 'dark' : 'light';
    }

    function refresh(force) {
      if (disposed) return state;
      state.refreshCount += 1;

      const node = opts.target || resolveTargetNode(config, host);
      const found = resolveBaseColor(node);

      if (!found) {
        // 无 JS 取色能力：不注入任何令牌，回落到 tokens.css 默认值
        state.applied = false;
        state.baseHex = '';
        state.source = 'fallback';
        state.palette = null;
        state.fallbackReason = typeof global.getComputedStyle === 'function' ? 'no-opaque-background' : 'no-getComputedStyle';
        state.mode = systemMode();
        if (host && host.dataset) host.dataset.theme = state.mode;
        return state;
      }

      const key = found.rgb.r + ',' + found.rgb.g + ',' + found.rgb.b;
      if (!force && key === lastKey && state.applied) return state;
      lastKey = key;

      const palette = derivePalette(found.rgb, { color: colorCfg });
      applyTokens(shadow, host, palette.tokens, palette.mode);

      state.applied = true;
      state.mode = palette.mode;
      state.baseHex = palette.base.hex;
      state.source = describeNode(found.sourceNode);
      state.fallbackReason = '';
      state.palette = palette;
      return state;
    }

    function schedule(force) {
      if (disposed) return;
      if (timer) return;
      const delay = Number(colorCfg.REFRESH_DEBOUNCE_MS || DEFAULTS.REFRESH_DEBOUNCE_MS);
      const setTimer = global.setTimeout || (typeof setTimeout === 'function' ? setTimeout : null);
      if (!setTimer) {
        refresh(force);
        return;
      }
      timer = setTimer(function () {
        timer = null;
        refresh(force);
      }, delay);
    }

    const Observer = global.MutationObserver || (doc && doc.defaultView ? doc.defaultView.MutationObserver : null);
    if (Observer && doc && doc.documentElement) {
      // 页面主题类 / 行内样式 / 主题属性变化
      const attributeObserver = new Observer(function () { schedule(false); });
      try {
        attributeObserver.observe(doc.documentElement, {
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'style', 'data-theme', 'data-color-mode', 'data-mode']
        });
      } catch (err) {
        // 结构异常时不影响主流程
      }
      disposers.push(function () {
        try { attributeObserver.disconnect(); } catch (err) { /* noop */ }
      });

      // 挂载点结构变化（宿主列表重渲染 / 挂载位置迁移）
      const parent = (host && host.parentNode) || null;
      if (parent) {
        const structureObserver = new Observer(function () { schedule(true); });
        try {
          structureObserver.observe(parent, { childList: true });
        } catch (err) {
          // noop
        }
        disposers.push(function () {
          try { structureObserver.disconnect(); } catch (err) { /* noop */ }
        });
      }
    }

    // 系统主题变化
    const query = global.matchMedia ? global.matchMedia('(prefers-color-scheme: dark)') : null;
    if (query) {
      const onSchemeChange = function () { schedule(true); };
      if (query.addEventListener) {
        query.addEventListener('change', onSchemeChange);
        disposers.push(function () { query.removeEventListener('change', onSchemeChange); });
      } else if (query.addListener) {
        query.addListener(onSchemeChange);
        disposers.push(function () { query.removeListener(onSchemeChange); });
      }
    }

    // 窗口尺寸变化（响应式布局可能换用不同底色）
    if (global.addEventListener) {
      const onResize = function () { schedule(true); };
      global.addEventListener('resize', onResize);
      disposers.push(function () {
        try { global.removeEventListener('resize', onResize); } catch (err) { /* noop */ }
      });
    }

    // 首帧立即应用，避免先闪一下默认色
    const initial = refresh(true);

    return {
      refresh: function (force) { return refresh(force !== false); },
      schedule: schedule,
      getState: function () { return state; },
      getInitialState: function () { return initial; },
      dispose: function () {
        disposed = true;
        disposers.forEach(function (fn) {
          try { fn(); } catch (err) { /* noop */ }
        });
        if (timer && global.clearTimeout) global.clearTimeout(timer);
        timer = null;
      }
    };
  }

  BPC.HostPalette = {
    STYLE_ID: STYLE_ID,
    create: create,
    applyTokens: applyTokens,
    derivePalette: derivePalette,
    resolveBaseColor: resolveBaseColor,
    resolveTargetNode: resolveTargetNode,
    parseColor: parseColor,
    rgbToHsl: rgbToHsl,
    hslToRgb: hslToRgb,
    relativeLuminance: relativeLuminance,
    contrastRatio: contrastRatio,
    mix: mix,
    toHex: toHex,
    toRgba: toRgba
  };
})(globalThis);

  // ---------- [20/22] src/inject/mount.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 注入挂载层：负责在宿主页面找到位置、建立 Shadow DOM 容器、加载样式。
 *
 * 样式隔离策略：
 * - 面板整体放在 Shadow DOM 内，宿主样式不会串入，面板样式也不会污染页面
 * - 宿主节点自身只设置最基本的块级布局属性（宽度/间距）
 * - CSS 有两种入口，按运行环境自动选择（见 appendStyleSheets）：
 *   1) 扩展版：<link> 引用 web_accessible_resources 暴露的样式文件，改完刷新即生效
 *   2) 用户脚本版：构建时把 CSS 全文内联到构建产物并挂到 BPC.INLINE_STYLES，这里写入 <style>
 * - 配色不写死在 CSS 里：挂载后交给 src/theme/host-palette.js 采样宿主底色并注入令牌
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;
  const logger = BPC.logger;
  const CONFIG = BPC.CONFIG;

  /** 找到挂载参照点：优先列表容器，退化为分页容器 */
  function findAnchor(config) {
    const selectors = config.SELECTORS;
    return document.querySelector(selectors.LIST_WRAP) || document.querySelector(selectors.PAGINATION);
  }

  /** 等待挂载点出现（SPA 首屏渲染有延迟） */
  function waitForAnchor(config, timeoutMs) {
    return new Promise(function (resolve) {
      const existing = findAnchor(config);
      if (existing) {
        resolve(existing);
        return;
      }

      let settled = false;
      const observer = new MutationObserver(function () {
        const anchor = findAnchor(config);
        if (anchor && !settled) {
          settled = true;
          observer.disconnect();
          resolve(anchor);
        }
      });

      observer.observe(document.documentElement, { childList: true, subtree: true });

      setTimeout(function () {
        if (settled) return;
        settled = true;
        observer.disconnect();
        resolve(findAnchor(config));
      }, timeoutMs || 15000);
    });
  }

  /**
   * 建立取色控制器：采样宿主真实底色并注入配色令牌
   * 取色逻辑全部在 theme/host-palette.js，本层只负责接线
   */
  function createPalette(host, shadow, config) {
    const palette = BPC.HostPalette;
    if (!palette || typeof palette.create !== 'function') {
      logger.warn('取色模块不可用，使用默认配色令牌');
      return null;
    }
    try {
      return palette.create({ host: host, shadow: shadow, config: config });
    } catch (err) {
      logger.warn('取色初始化失败，使用默认配色令牌：' + (err && err.message));
      return null;
    }
  }

  /**
   * 把样式写进 shadow
   * - 若构建产物已把 CSS 内联到 BPC.INLINE_STYLES（用户脚本版），用 <style> 直接写入，不发任何外部请求
   * - 否则回落到扩展版的 <link>（样式文件由 web_accessible_resources 暴露）
   * 两条支线都按 MOUNT.STYLE_FILES 的顺序追加，保证 tokens.css 在 calendar.css 之前
   */
  function appendStyleSheets(shadow, config) {
    const inline = BPC.INLINE_STYLES || null;

    config.MOUNT.STYLE_FILES.forEach(function (file) {
      if (inline && typeof inline[file] === 'string') {
        shadow.appendChild(dom.el('style', {
          attrs: { 'data-bpc-style': file },
          text: inline[file]
        }));
        return;
      }

      const href = global.chrome && global.chrome.runtime && global.chrome.runtime.getURL
        ? global.chrome.runtime.getURL(file)
        : file;
      shadow.appendChild(dom.el('link', { attrs: { rel: 'stylesheet', href: href } }));
    });
  }

  function createHost(config) {
    const host = dom.el('div', { attrs: { id: config.MOUNT.HOST_ID } });
    // 宿主节点只承担占位与布局，所有视觉样式都在 shadow 内
    host.style.display = 'block';
    host.style.width = '100%';
    host.style.margin = '0 0 16px 0';

    const shadow = host.attachShadow({ mode: 'open' });
    appendStyleSheets(shadow, config);

    return { host: host, shadow: shadow };
  }

  /**
   * 执行挂载
   * @returns {Promise<{host:Element, shadow:ShadowRoot, unmount:Function, reattach:Function}|null>}
   */
  async function mount(options) {
    const config = (options && options.config) || CONFIG;

    const existing = document.getElementById(config.MOUNT.HOST_ID);
    if (existing) {
      logger.info('面板已存在，跳过重复注入');
      return null;
    }

    const anchor = await waitForAnchor(config, (options && options.timeoutMs) || 15000);
    if (!anchor || !anchor.parentNode) {
      logger.warn('未找到挂载点 ' + config.SELECTORS.LIST_WRAP + '，本次不注入');
      return null;
    }

    const created = createHost(config);
    anchor.parentNode.insertBefore(created.host, anchor);

    // 采样宿主真实底色并注入配色令牌（宿主改色时自动重采样）
    const palette = createPalette(created.host, created.shadow, config);

    // SPA 重渲染可能移除宿主节点，这里做自愈重插
    const watchdog = setInterval(function () {
      if (!document.contains(created.host)) {
        const target = findAnchor(config);
        if (target && target.parentNode) {
          target.parentNode.insertBefore(created.host, target);
          logger.info('宿主节点被页面移除，已重新插入');
          if (palette) palette.refresh(true);
        }
      }
    }, config.MOUNT.WATCHDOG_MS);

    logger.info('日历面板已挂载到 ' + (anchor.className || anchor.tagName) + ' 之前');

    return {
      host: created.host,
      shadow: created.shadow,
      palette: palette,
      reattach: function () {
        const target = findAnchor(config);
        if (target && target.parentNode && !document.contains(created.host)) {
          target.parentNode.insertBefore(created.host, target);
          if (palette) palette.refresh(true);
        }
      },
      unmount: function () {
        clearInterval(watchdog);
        if (palette) palette.dispose();
        if (created.host.parentNode) created.host.parentNode.removeChild(created.host);
      }
    };
  }

  BPC.mount = mount;
  BPC.findAnchor = function () {
    return findAnchor(CONFIG);
  };
})(globalThis);

  // ---------- [21/22] src/inject/list-bridge.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 宿主列表联动层：把日历与页面上的稿件列表连接起来。
 *
 * 职责：
 * 1. 监听 URL query（?page=N）变化 → 通知上层刷新「当前页涉及日期」高亮
 * 2. 从当前页 DOM 提取 bvid → 用于反查日期
 * 3. 点击日格后，在当前页高亮该日稿件卡片（仅作用于本插件加了标记的元素）
 *
 * 宿主的翻页是 SPA 路由 query 变化，不整页刷新，因此用轮询比对而非只监听点击。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;
  const logger = BPC.logger;
  const CONFIG = BPC.CONFIG;

  class ListBridge {
    constructor(options) {
      const opts = options || {};
      this.config = opts.config || CONFIG;
      this.onChange = opts.onChange || function () {};
      this.timer = null;
      this.lastSignature = '';
      this.lastUrl = '';
    }

    start() {
      if (this.timer) return this;
      const self = this;
      this.lastUrl = location.pathname + location.search;
      this.lastSignature = this._signature();

      this.timer = setInterval(function () {
        const url = location.pathname + location.search;
        const signature = self._signature();
        if (url === self.lastUrl && signature === self.lastSignature) return;

        const urlChanged = url !== self.lastUrl;
        self.lastUrl = url;
        self.lastSignature = signature;

        // 翻页后列表是异步渲染的，稍等一拍再取卡片
        setTimeout(function () {
          self.lastSignature = self._signature();
          self.onChange({
            urlChanged: urlChanged,
            page: self.getCurrentPage(),
            bvids: self.getCurrentPageBvids()
          });
        }, urlChanged ? 400 : 0);
      }, this.config.BRIDGE.POLL_MS);

      logger.info('列表联动已启动');
      return this;
    }

    stop() {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.clearHighlight();
    }

    /** 当前页码（URL query ?page=N），首页返回 1 */
    getCurrentPage() {
      const match = location.search.match(/[?&]page=(\d+)/);
      return match ? Number(match[1]) : 1;
    }

    _signature() {
      const bvids = this.getCurrentPageBvids();
      return bvids.size + '|' + Array.from(bvids).slice(0, 3).join(',');
    }

    /** 当前页所有卡片的 bvid 集合 */
    getCurrentPageBvids() {
      const set = new Set();
      const links = dom.qsa(this.config.SELECTORS.CARD_LINK);
      links.forEach(function (link) {
        const bvid = dom.extractBvid(link.getAttribute('href'));
        if (bvid) set.add(bvid);
      });
      return set;
    }

    /** 宿主卡片节点 → bvid */
    _cardBvid(card) {
      const link = card.querySelector('a.name') || card.querySelector('a');
      return link ? dom.extractBvid(link.getAttribute('href')) : '';
    }

    _ensureStyle() {
      const id = this.config.BRIDGE.HIGHLIGHT_STYLE_ID;
      if (document.getElementById(id)) return;
      const style = dom.el('style', {
        attrs: { id: id },
        text:
          '.' +
          this.config.BRIDGE.HIGHLIGHT_CLASS +
          '{outline:2px solid #00aeec;outline-offset:2px;border-radius:8px;transition:outline-color .2s;}'
      });
      (document.head || document.documentElement).appendChild(style);
    }

    /**
     * 在宿主列表里高亮指定 bvid 的卡片
     * @param {Set<string>} bvids
     */
    highlightBvids(bvids) {
      this.clearHighlight();
      if (!bvids || !bvids.size) return 0;

      this._ensureStyle();
      const className = this.config.BRIDGE.HIGHLIGHT_CLASS;
      const cards = dom.qsa(this.config.SELECTORS.CARD);
      let hit = 0;

      cards.forEach(
        function (card) {
          const bvid = this._cardBvid(card);
          if (bvid && bvids.has(bvid)) {
            card.classList.add(className);
            hit++;
          }
        }.bind(this)
      );

      return hit;
    }

    clearHighlight() {
      const className = this.config.BRIDGE.HIGHLIGHT_CLASS;
      dom.qsa('.' + className).forEach(function (node) {
        node.classList.remove(className);
      });
    }
  }

  BPC.ListBridge = ListBridge;
})(globalThis);

  // ---------- [22/22] src/app.js ----------
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 应用入口：把数据层、存储层、渲染层、注入层、联动层组装起来。
 *
 * 加载策略：
 * 1. 有缓存 → 立刻渲染缓存（不等网络）
 * 2. 缓存未过期（12h）→ 后台静默增量同步前 2 页并合并
 * 3. 缓存过期 / 无缓存 → 先拉第 1 页快速渲染，再串行补齐全部历史并显示进度
 * 4. 任一步骤命中风控（非 JSON / 412）→ 立即停止，降级为缓存展示，不重试
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;
  const logger = BPC.logger;

  /** 从可读 cookie 中取 mid（SESSDATA 是 HttpOnly，无法也不需要在插件里读取） */
  function readMid() {
    const match = document.cookie.match(/(?:^|;\s*)DedeUserID=(\d+)/);
    return match ? match[1] : '';
  }

  class App {
    constructor() {
      this.config = CONFIG;
      this.store = new BPC.AppStore();
      this.api = new BPC.ApiClient(CONFIG);
      this.fetcher = new BPC.ArchiveFetcher(this.api, CONFIG);
      this.mid = readMid() || 'anon';
      this.cache = new BPC.CacheStore(this.mid, { config: CONFIG });
      this.abortController = null;
      this.mounted = null;
      this.view = null;
      this.bridge = null;
      this.syncing = false;
      this._started = false;
    }

    /* ------------------------------ 启动 ------------------------------ */

    async start() {
      if (this._started) return;
      this._started = true;

      logger.info('插件启动，mid = ' + this.mid);

      this.mounted = await BPC.mount({ config: CONFIG });
      if (!this.mounted) {
        logger.warn('挂载点未就绪，本次不注入面板');
        return;
      }

      this.view = new BPC.CalendarView({
        shadowRoot: this.mounted.shadow,
        config: CONFIG,
        handlers: {
          onRefresh: () => {
            this.refreshIncremental();
          },
          onSelectDay: (key, day) => {
            this.handleSelectDay(key, day);
          }
        }
      });
      this.view.build();

      this.store.subscribe((state) => {
        this.view.render(state);
      });

      this.bridge = new BPC.ListBridge({
        config: CONFIG,
        onChange: () => {
          this.syncLinkedDates();
        }
      });
      this.bridge.start();

      const cached = this.cache.read();
      if (cached && cached.items.length) {
        logger.info('命中缓存 ' + cached.items.length + ' 条，先渲染');
        this.applyItems(cached.items, {
          fetchedAt: cached.fetchedAt,
          total: cached.total,
          fromCache: true,
          status: 'ready'
        });

        if (this.cache.isFresh(cached)) {
          this.refreshIncremental({ silent: true });
        } else {
          this.loadAll();
        }
      } else {
        this.store.setState({ status: 'loading', dayIndex: new BPC.DayIndex([]) });
        this.loadAll();
      }

      this.syncLinkedDates();
      this._bindUnload();
    }

    /* ------------------------------ 数据流 ------------------------------ */

    /** 写入数据到 store（自动重建日期索引） */
    applyItems(items, meta) {
      const m = meta || {};
      const list = Array.isArray(items) ? items : [];
      this.store.setState({
        items: list,
        dayIndex: new BPC.DayIndex(list),
        total: m.total || list.length,
        fetchedAt: m.fetchedAt || Date.now(),
        fromCache: !!m.fromCache,
        status: m.status || 'ready',
        error: '',
        riskRemainMs: 0
      });
      this.syncLinkedDates();
    }

    /** 全量同步：第 1 页先渲染，随后串行补齐 */
    async loadAll() {
      if (this.syncing) return;

      if (this.api.isRiskCooldown()) {
        this.store.setState({
          status: 'degraded',
          riskRemainMs: this.api.riskRemainMs(),
          error: '上一次请求触发风控，冷却中'
        });
        return;
      }

      this.syncing = true;
      this.abortController = new AbortController();
      this.store.setState({ status: 'loading', error: '', syncing: true });
      this.view.setProgress({ done: 0, total: 0, phase: 'sync' });

      try {
        const result = await this.fetcher.fetchAll({
          signal: this.abortController.signal,
          onProgress: (progress) => this.view.setProgress(progress),
          onFirstPage: (page) => {
            // 首屏快速渲染：先给用户看到近期数据
            this.applyItems(page.items, {
              total: page.meta.total,
              fetchedAt: Date.now(),
              fromCache: false
            });
          }
        });

        const payload = this.cache.write({
          items: result.items,
          total: result.total,
          fetchedAt: Date.now()
        });

        this.applyItems(result.items, {
          total: result.total,
          fetchedAt: payload.fetchedAt,
          fromCache: false,
          status: 'ready'
        });

        if (payload.persisted === false) {
          this.store.setState({ persistFailed: true });
        }
        logger.info('全量同步完成：' + result.items.length + ' 条');
      } catch (err) {
        this.handleError(err);
      } finally {
        this.syncing = false;
        this.store.setState({ syncing: false });
        this.view.setProgress(null);
      }
    }

    /** 增量同步：只拉前 2 页并与缓存合并 */
    async refreshIncremental(options) {
      const opts = options || {};
      if (this.syncing) return;

      // 没有任何数据时，「同步」应该是全量，否则只会拿到前 2 页
      if (!this.cache.read() && this.store.getState().items.length === 0) {
        this.loadAll();
        return;
      }

      if (this.api.isRiskCooldown()) {
        const minutes = Math.ceil(this.api.riskRemainMs() / 60000);
        this.store.setState({
          status: 'degraded',
          riskRemainMs: this.api.riskRemainMs(),
          error: '风控冷却中，约 ' + minutes + ' 分钟后可重试'
        });
        return;
      }

      this.syncing = true;
      this.store.setState({ syncing: true, error: '' });
      this.view.setProgress({ done: 0, total: this.config.API.INCREMENTAL_PAGES, phase: 'incremental' });

      try {
        const result = await this.fetcher.fetchRecent({
          onProgress: (progress) => this.view.setProgress(progress)
        });
        const payload = this.cache.merge(result.items, { total: result.total });

        this.applyItems(payload.items, {
          total: payload.total,
          fetchedAt: payload.fetchedAt,
          fromCache: false,
          status: 'ready'
        });

        if (!opts.silent) logger.info('增量同步完成，新增 ' + payload.added + ' 条');
      } catch (err) {
        this.handleError(err);
      } finally {
        this.syncing = false;
        this.store.setState({ syncing: false });
        this.view.setProgress(null);
      }
    }

    /** 统一错误处理：风控 → 降级为缓存展示，不再重试 */
    handleError(err) {
      logger.error('数据加载失败', err);
      const hasData = this.store.getState().items.length > 0;

      if (err instanceof BPC.RiskControlError) {
        this.store.setState({
          status: 'degraded',
          error: err.message,
          riskRemainMs: this.api.riskRemainMs()
        });
        return;
      }

      this.store.setState({
        status: hasData ? 'degraded' : 'error',
        error: err && err.message ? err.message : String(err)
      });
    }

    /* ------------------------------ 联动 ------------------------------ */

    /** 点击日格：日历内展示明细，同时在宿主列表高亮当日卡片（若在当前页） */
    handleSelectDay(key, day) {
      if (!this.bridge || !day) return;
      const bvids = new Set(
        (day.items || []).map(function (item) {
          return item.bvid;
        })
      );
      const hit = this.bridge.highlightBvids(bvids);
      logger.info('选中 ' + key + '，当前页命中 ' + hit + ' 张卡片');
    }

    /** 依据宿主列表当前页的 bvid 反查涉及日期，交给日历高亮 */
    syncLinkedDates() {
      if (!this.view || !this.bridge) return;
      const state = this.store.getState();
      if (!state.dayIndex) return;
      const keys = state.dayIndex.dateKeysForBvids(this.bridge.getCurrentPageBvids());
      this.view.setLinkedDates(keys);
    }

    /* ------------------------------ 收尾 ------------------------------ */

    _bindUnload() {
      global.addEventListener('beforeunload', () => {
        if (this.abortController) this.abortController.abort();
        if (this.bridge) this.bridge.stop();
      });
    }
  }

  function boot() {
    const app = new App();
    // 便于在控制台调试：window.__BPC_APP__.store.getState()
    global.__BPC_APP__ = app;
    app.start().catch(function (err) {
      logger.error('启动失败', err);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})(globalThis);

})();
