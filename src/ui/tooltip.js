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