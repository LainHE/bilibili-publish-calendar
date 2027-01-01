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