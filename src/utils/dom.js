// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 轻量 DOM 构建工具，避免引入任何框架依赖。
 * 所有 UI 模块都通过它创建节点，保证结构一致、便于替换。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});

  /**
   * el('div', { className, text, title, attrs, dataset, style, on }, children)
   * children 支持节点、字符串、null（自动跳过）
   */
  function el(tag, options, children) {
    const node = document.createElement(tag);
    const opt = options || {};

    if (opt.className) node.className = opt.className;
    if (opt.text !== undefined && opt.text !== null) node.textContent = String(opt.text);
    if (opt.title) node.title = opt.title;

    if (opt.attrs) {
      Object.keys(opt.attrs).forEach(function (key) {
        const value = opt.attrs[key];
        if (value === undefined || value === null || value === false) return;
        node.setAttribute(key, value === true ? '' : String(value));
      });
    }

    if (opt.dataset) {
      Object.keys(opt.dataset).forEach(function (key) {
        node.dataset[key] = String(opt.dataset[key]);
      });
    }

    if (opt.style) {
      Object.keys(opt.style).forEach(function (key) {
        node.style[key] = opt.style[key];
      });
    }

    if (opt.on) {
      Object.keys(opt.on).forEach(function (key) {
        node.addEventListener(key, opt.on[key]);
      });
    }

    if (children !== undefined && children !== null) {
      (Array.isArray(children) ? children : [children]).forEach(function (child) {
        if (child === null || child === undefined || child === false) return;
        node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
      });
    }

    return node;
  }

  function clear(node) {
    if (!node) return node;
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  function qs(selector, root) {
    return (root || document).querySelector(selector);
  }

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function toggleClass(node, className, force) {
    if (!node) return;
    if (force === undefined) node.classList.toggle(className);
    else node.classList.toggle(className, !!force);
  }

  /** 统一把 http 资源升级为 https，避免在 https 页面被按混合内容拦截 */
  function toHttps(url) {
    return String(url || '').replace(/^http:\/\//i, 'https://');
  }

  /** 从稿件链接中提取 bvid：//www.bilibili.com/video/BV1xx/ → BV1xx */
  function extractBvid(href) {
    const match = String(href || '').match(/\/video\/(BV[0-9A-Za-z]+)/);
    return match ? match[1] : '';
  }

  BPC.dom = { el, clear, qs, qsa, toggleClass, toHttps, extractBvid };
})(globalThis);