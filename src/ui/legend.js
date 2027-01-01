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