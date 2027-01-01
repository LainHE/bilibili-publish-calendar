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