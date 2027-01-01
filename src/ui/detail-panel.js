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