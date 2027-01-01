// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 应用入口：把数据层、存储层、渲染层、注入层、联动层组装起来。
 *
 * 加载策略：
 * 1. 有缓存 → 立刻渲染缓存（不等网络）
 * 2. 缓存未过期（12h）→ 后台静默增量同步前 2 页并合并
 * 3. 缓存过期 / 无缓存 → 先拉第 1 页快速渲染，再串行补齐全部历史并显示进度
 * 4. 任一步骤命中风控（非 JSON / 412）→ 立即停止，降级为缓存展示，不重试
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;
  const logger = BPC.logger;

  /** 从可读 cookie 中取 mid（SESSDATA 是 HttpOnly，无法也不需要在插件里读取） */
  function readMid() {
    const match = document.cookie.match(/(?:^|;\s*)DedeUserID=(\d+)/);
    return match ? match[1] : '';
  }

  class App {
    constructor() {
      this.config = CONFIG;
      this.store = new BPC.AppStore();
      this.api = new BPC.ApiClient(CONFIG);
      this.fetcher = new BPC.ArchiveFetcher(this.api, CONFIG);
      this.mid = readMid() || 'anon';
      this.cache = new BPC.CacheStore(this.mid, { config: CONFIG });
      this.abortController = null;
      this.mounted = null;
      this.view = null;
      this.bridge = null;
      this.syncing = false;
      this._started = false;
    }

    /* ------------------------------ 启动 ------------------------------ */

    async start() {
      if (this._started) return;
      this._started = true;

      logger.info('插件启动，mid = ' + this.mid);

      this.mounted = await BPC.mount({ config: CONFIG });
      if (!this.mounted) {
        logger.warn('挂载点未就绪，本次不注入面板');
        return;
      }

      this.view = new BPC.CalendarView({
        shadowRoot: this.mounted.shadow,
        config: CONFIG,
        handlers: {
          onRefresh: () => {
            this.refreshIncremental();
          },
          onSelectDay: (key, day) => {
            this.handleSelectDay(key, day);
          }
        }
      });
      this.view.build();

      this.store.subscribe((state) => {
        this.view.render(state);
      });

      this.bridge = new BPC.ListBridge({
        config: CONFIG,
        onChange: () => {
          this.syncLinkedDates();
        }
      });
      this.bridge.start();

      const cached = this.cache.read();
      if (cached && cached.items.length) {
        logger.info('命中缓存 ' + cached.items.length + ' 条，先渲染');
        this.applyItems(cached.items, {
          fetchedAt: cached.fetchedAt,
          total: cached.total,
          fromCache: true,
          status: 'ready'
        });

        if (this.cache.isFresh(cached)) {
          this.refreshIncremental({ silent: true });
        } else {
          this.loadAll();
        }
      } else {
        this.store.setState({ status: 'loading', dayIndex: new BPC.DayIndex([]) });
        this.loadAll();
      }

      this.syncLinkedDates();
      this._bindUnload();
    }

    /* ------------------------------ 数据流 ------------------------------ */

    /** 写入数据到 store（自动重建日期索引） */
    applyItems(items, meta) {
      const m = meta || {};
      const list = Array.isArray(items) ? items : [];
      this.store.setState({
        items: list,
        dayIndex: new BPC.DayIndex(list),
        total: m.total || list.length,
        fetchedAt: m.fetchedAt || Date.now(),
        fromCache: !!m.fromCache,
        status: m.status || 'ready',
        error: '',
        riskRemainMs: 0
      });
      this.syncLinkedDates();
    }

    /** 全量同步：第 1 页先渲染，随后串行补齐 */
    async loadAll() {
      if (this.syncing) return;

      if (this.api.isRiskCooldown()) {
        this.store.setState({
          status: 'degraded',
          riskRemainMs: this.api.riskRemainMs(),
          error: '上一次请求触发风控，冷却中'
        });
        return;
      }

      this.syncing = true;
      this.abortController = new AbortController();
      this.store.setState({ status: 'loading', error: '', syncing: true });
      this.view.setProgress({ done: 0, total: 0, phase: 'sync' });

      try {
        const result = await this.fetcher.fetchAll({
          signal: this.abortController.signal,
          onProgress: (progress) => this.view.setProgress(progress),
          onFirstPage: (page) => {
            // 首屏快速渲染：先给用户看到近期数据
            this.applyItems(page.items, {
              total: page.meta.total,
              fetchedAt: Date.now(),
              fromCache: false
            });
          }
        });

        const payload = this.cache.write({
          items: result.items,
          total: result.total,
          fetchedAt: Date.now()
        });

        this.applyItems(result.items, {
          total: result.total,
          fetchedAt: payload.fetchedAt,
          fromCache: false,
          status: 'ready'
        });

        if (payload.persisted === false) {
          this.store.setState({ persistFailed: true });
        }
        logger.info('全量同步完成：' + result.items.length + ' 条');
      } catch (err) {
        this.handleError(err);
      } finally {
        this.syncing = false;
        this.store.setState({ syncing: false });
        this.view.setProgress(null);
      }
    }

    /** 增量同步：只拉前 2 页并与缓存合并 */
    async refreshIncremental(options) {
      const opts = options || {};
      if (this.syncing) return;

      // 没有任何数据时，「同步」应该是全量，否则只会拿到前 2 页
      if (!this.cache.read() && this.store.getState().items.length === 0) {
        this.loadAll();
        return;
      }

      if (this.api.isRiskCooldown()) {
        const minutes = Math.ceil(this.api.riskRemainMs() / 60000);
        this.store.setState({
          status: 'degraded',
          riskRemainMs: this.api.riskRemainMs(),
          error: '风控冷却中，约 ' + minutes + ' 分钟后可重试'
        });
        return;
      }

      this.syncing = true;
      this.store.setState({ syncing: true, error: '' });
      this.view.setProgress({ done: 0, total: this.config.API.INCREMENTAL_PAGES, phase: 'incremental' });

      try {
        const result = await this.fetcher.fetchRecent({
          onProgress: (progress) => this.view.setProgress(progress)
        });
        const payload = this.cache.merge(result.items, { total: result.total });

        this.applyItems(payload.items, {
          total: payload.total,
          fetchedAt: payload.fetchedAt,
          fromCache: false,
          status: 'ready'
        });

        if (!opts.silent) logger.info('增量同步完成，新增 ' + payload.added + ' 条');
      } catch (err) {
        this.handleError(err);
      } finally {
        this.syncing = false;
        this.store.setState({ syncing: false });
        this.view.setProgress(null);
      }
    }

    /** 统一错误处理：风控 → 降级为缓存展示，不再重试 */
    handleError(err) {
      logger.error('数据加载失败', err);
      const hasData = this.store.getState().items.length > 0;

      if (err instanceof BPC.RiskControlError) {
        this.store.setState({
          status: 'degraded',
          error: err.message,
          riskRemainMs: this.api.riskRemainMs()
        });
        return;
      }

      this.store.setState({
        status: hasData ? 'degraded' : 'error',
        error: err && err.message ? err.message : String(err)
      });
    }

    /* ------------------------------ 联动 ------------------------------ */

    /** 点击日格：日历内展示明细，同时在宿主列表高亮当日卡片（若在当前页） */
    handleSelectDay(key, day) {
      if (!this.bridge || !day) return;
      const bvids = new Set(
        (day.items || []).map(function (item) {
          return item.bvid;
        })
      );
      const hit = this.bridge.highlightBvids(bvids);
      logger.info('选中 ' + key + '，当前页命中 ' + hit + ' 张卡片');
    }

    /** 依据宿主列表当前页的 bvid 反查涉及日期，交给日历高亮 */
    syncLinkedDates() {
      if (!this.view || !this.bridge) return;
      const state = this.store.getState();
      if (!state.dayIndex) return;
      const keys = state.dayIndex.dateKeysForBvids(this.bridge.getCurrentPageBvids());
      this.view.setLinkedDates(keys);
    }

    /* ------------------------------ 收尾 ------------------------------ */

    _bindUnload() {
      global.addEventListener('beforeunload', () => {
        if (this.abortController) this.abortController.abort();
        if (this.bridge) this.bridge.stop();
      });
    }
  }

  function boot() {
    const app = new App();
    // 便于在控制台调试：window.__BPC_APP__.store.getState()
    global.__BPC_APP__ = app;
    app.start().catch(function (err) {
      logger.error('启动失败', err);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})(globalThis);