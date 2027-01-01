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