// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 注入挂载层：负责在宿主页面找到位置、建立 Shadow DOM 容器、加载样式。
 *
 * 样式隔离策略：
 * - 面板整体放在 Shadow DOM 内，宿主样式不会串入，面板样式也不会污染页面
 * - 宿主节点自身只设置最基本的块级布局属性（宽度/间距）
 * - CSS 有两种入口，按运行环境自动选择（见 appendStyleSheets）：
 *   1) 扩展版：<link> 引用 web_accessible_resources 暴露的样式文件，改完刷新即生效
 *   2) 用户脚本版：构建时把 CSS 全文内联到构建产物并挂到 BPC.INLINE_STYLES，这里写入 <style>
 * - 配色不写死在 CSS 里：挂载后交给 src/theme/host-palette.js 采样宿主底色并注入令牌
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;
  const logger = BPC.logger;
  const CONFIG = BPC.CONFIG;

  /** 找到挂载参照点：优先列表容器，退化为分页容器 */
  function findAnchor(config) {
    const selectors = config.SELECTORS;
    return document.querySelector(selectors.LIST_WRAP) || document.querySelector(selectors.PAGINATION);
  }

  /** 等待挂载点出现（SPA 首屏渲染有延迟） */
  function waitForAnchor(config, timeoutMs) {
    return new Promise(function (resolve) {
      const existing = findAnchor(config);
      if (existing) {
        resolve(existing);
        return;
      }

      let settled = false;
      const observer = new MutationObserver(function () {
        const anchor = findAnchor(config);
        if (anchor && !settled) {
          settled = true;
          observer.disconnect();
          resolve(anchor);
        }
      });

      observer.observe(document.documentElement, { childList: true, subtree: true });

      setTimeout(function () {
        if (settled) return;
        settled = true;
        observer.disconnect();
        resolve(findAnchor(config));
      }, timeoutMs || 15000);
    });
  }

  /**
   * 建立取色控制器：采样宿主真实底色并注入配色令牌
   * 取色逻辑全部在 theme/host-palette.js，本层只负责接线
   */
  function createPalette(host, shadow, config) {
    const palette = BPC.HostPalette;
    if (!palette || typeof palette.create !== 'function') {
      logger.warn('取色模块不可用，使用默认配色令牌');
      return null;
    }
    try {
      return palette.create({ host: host, shadow: shadow, config: config });
    } catch (err) {
      logger.warn('取色初始化失败，使用默认配色令牌：' + (err && err.message));
      return null;
    }
  }

  /**
   * 把样式写进 shadow
   * - 若构建产物已把 CSS 内联到 BPC.INLINE_STYLES（用户脚本版），用 <style> 直接写入，不发任何外部请求
   * - 否则回落到扩展版的 <link>（样式文件由 web_accessible_resources 暴露）
   * 两条支线都按 MOUNT.STYLE_FILES 的顺序追加，保证 tokens.css 在 calendar.css 之前
   */
  function appendStyleSheets(shadow, config) {
    const inline = BPC.INLINE_STYLES || null;

    config.MOUNT.STYLE_FILES.forEach(function (file) {
      if (inline && typeof inline[file] === 'string') {
        shadow.appendChild(dom.el('style', {
          attrs: { 'data-bpc-style': file },
          text: inline[file]
        }));
        return;
      }

      const href = global.chrome && global.chrome.runtime && global.chrome.runtime.getURL
        ? global.chrome.runtime.getURL(file)
        : file;
      shadow.appendChild(dom.el('link', { attrs: { rel: 'stylesheet', href: href } }));
    });
  }

  function createHost(config) {
    const host = dom.el('div', { attrs: { id: config.MOUNT.HOST_ID } });
    // 宿主节点只承担占位与布局，所有视觉样式都在 shadow 内
    host.style.display = 'block';
    host.style.width = '100%';
    host.style.margin = '0 0 16px 0';

    const shadow = host.attachShadow({ mode: 'open' });
    appendStyleSheets(shadow, config);

    return { host: host, shadow: shadow };
  }

  /**
   * 执行挂载
   * @returns {Promise<{host:Element, shadow:ShadowRoot, unmount:Function, reattach:Function}|null>}
   */
  async function mount(options) {
    const config = (options && options.config) || CONFIG;

    const existing = document.getElementById(config.MOUNT.HOST_ID);
    if (existing) {
      logger.info('面板已存在，跳过重复注入');
      return null;
    }

    const anchor = await waitForAnchor(config, (options && options.timeoutMs) || 15000);
    if (!anchor || !anchor.parentNode) {
      logger.warn('未找到挂载点 ' + config.SELECTORS.LIST_WRAP + '，本次不注入');
      return null;
    }

    const created = createHost(config);
    anchor.parentNode.insertBefore(created.host, anchor);

    // 采样宿主真实底色并注入配色令牌（宿主改色时自动重采样）
    const palette = createPalette(created.host, created.shadow, config);

    // SPA 重渲染可能移除宿主节点，这里做自愈重插
    const watchdog = setInterval(function () {
      if (!document.contains(created.host)) {
        const target = findAnchor(config);
        if (target && target.parentNode) {
          target.parentNode.insertBefore(created.host, target);
          logger.info('宿主节点被页面移除，已重新插入');
          if (palette) palette.refresh(true);
        }
      }
    }, config.MOUNT.WATCHDOG_MS);

    logger.info('日历面板已挂载到 ' + (anchor.className || anchor.tagName) + ' 之前');

    return {
      host: created.host,
      shadow: created.shadow,
      palette: palette,
      reattach: function () {
        const target = findAnchor(config);
        if (target && target.parentNode && !document.contains(created.host)) {
          target.parentNode.insertBefore(created.host, target);
          if (palette) palette.refresh(true);
        }
      },
      unmount: function () {
        clearInterval(watchdog);
        if (palette) palette.dispose();
        if (created.host.parentNode) created.host.parentNode.removeChild(created.host);
      }
    };
  }

  BPC.mount = mount;
  BPC.findAnchor = function () {
    return findAnchor(CONFIG);
  };
})(globalThis);