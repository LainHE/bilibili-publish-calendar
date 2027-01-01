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