// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 抓取调度层：负责「全量串行抓取」与「增量抓取」两种模式。
 *
 * 风控约束（务必保持）：
 * - 严格串行，禁止并发
 * - 页间固定间隔 PAGE_INTERVAL_MS（默认 150ms）
 * - 任何 RiskControlError 立即向上抛出，本层不做重试
 *
 * 修改入口：页数、间隔在 config/constants.js 的 API 段。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;
  const logger = BPC.logger;

  /** 可被 abort 打断的延时 */
  function delay(ms, signal) {
    return new Promise(function (resolve, reject) {
      if (signal && signal.aborted) {
        reject(new BPC.NetworkError('请求已取消'));
        return;
      }
      const timer = setTimeout(function () {
        cleanup();
        resolve();
      }, ms);
      function onAbort() {
        cleanup();
        reject(new BPC.NetworkError('请求已取消'));
      }
      function cleanup() {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
      }
      if (signal) signal.addEventListener('abort', onAbort);
    });
  }

  class ArchiveFetcher {
    constructor(apiClient, config) {
      this.api = apiClient || new BPC.ApiClient(config || CONFIG);
      this.config = config || CONFIG;
    }

    /** 按 bvid 去重合并，返回新增条数 */
    _mergeUnique(target, seen, items) {
      let added = 0;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item || !item.bvid || seen.has(item.bvid)) continue;
        seen.add(item.bvid);
        target.push(item);
        added++;
      }
      return added;
    }

    /**
     * 全量抓取（首屏优先：第 1 页到达即回调 onFirstPage，其余页后台补齐）
     * @param {{signal?:AbortSignal, onProgress?:Function, onFirstPage?:Function}} options
     * @returns {Promise<{items:Array, total:number, classCounts:object|null, pages:number}>}
     */
    async fetchAll(options) {
      const opts = options || {};
      const api = this.config.API;

      const firstJson = await this.api.fetchArchivesPage(1, { signal: opts.signal });
      const firstPage = BPC.normalizer.normalizePage(firstJson);

      const totalPages = Math.max(
        1,
        Math.min(api.MAX_PAGES, Math.ceil(firstPage.total / api.PAGE_SIZE) || 1)
      );

      const items = [];
      const seen = new Set();
      this._mergeUnique(items, seen, firstPage.items);

      const meta = {
        total: firstPage.total,
        classCounts: firstPage.classCounts,
        pages: totalPages
      };

      logger.info('全量抓取开始：共 ' + firstPage.total + ' 条，' + totalPages + ' 页');
      if (opts.onProgress) opts.onProgress({ done: 1, total: totalPages, phase: 'sync', fetched: items.length });
      // 首屏快速渲染
      if (opts.onFirstPage) opts.onFirstPage({ items: items.slice(), meta: meta, done: 1, total: totalPages });

      for (let pn = 2; pn <= totalPages; pn++) {
        await delay(api.PAGE_INTERVAL_MS, opts.signal);
        const json = await this.api.fetchArchivesPage(pn, { signal: opts.signal });
        const page = BPC.normalizer.normalizePage(json);

        if (page.items.length === 0) {
          logger.warn('第 ' + pn + ' 页返回为空，提前结束抓取');
          break;
        }
        this._mergeUnique(items, seen, page.items);

        if (opts.onProgress) {
          opts.onProgress({ done: pn, total: totalPages, phase: 'sync', fetched: items.length });
        }
      }

      logger.info('全量抓取完成：' + items.length + ' 条');
      return { items: items, total: meta.total, classCounts: meta.classCounts, pages: totalPages };
    }

    /**
     * 增量抓取：只拉前 N 页（默认 2 页），由调用方与缓存合并
     * @param {{signal?:AbortSignal, pages?:number, onProgress?:Function}} options
     */
    async fetchRecent(options) {
      const opts = options || {};
      const api = this.config.API;
      const pages = Math.max(1, opts.pages || api.INCREMENTAL_PAGES);

      const items = [];
      const seen = new Set();
      let total = 0;
      let classCounts = null;

      for (let pn = 1; pn <= pages; pn++) {
        if (pn > 1) await delay(api.PAGE_INTERVAL_MS, opts.signal);
        const json = await this.api.fetchArchivesPage(pn, { signal: opts.signal });
        const page = BPC.normalizer.normalizePage(json);
        if (pn === 1) {
          total = page.total;
          classCounts = page.classCounts;
        }
        this._mergeUnique(items, seen, page.items);
        if (opts.onProgress) opts.onProgress({ done: pn, total: pages, phase: 'incremental', fetched: items.length });
        if (page.items.length === 0) break;
      }

      return { items: items, total: total, classCounts: classCounts, pages: pages };
    }
  }

  BPC.ArchiveFetcher = ArchiveFetcher;
  BPC.fetchDelay = delay;
})(globalThis);