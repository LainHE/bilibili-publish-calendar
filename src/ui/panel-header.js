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