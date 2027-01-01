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