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