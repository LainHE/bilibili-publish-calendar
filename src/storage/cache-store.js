// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 缓存层：localStorage 按 mid 隔离存储，带 schema 版本与 TTL。
 *
 * 存储结构（key: bpc:v）：
 * {
 *   schemaVersion: 1,
 *   mid: "1234567",
 *   fetchedAt: 1798798200000,   // 毫秒
 *   total: 3131,
 *   items: [ { bvid, title, publishTs, isScheduled, isPending, ... } ]
 * }
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;
  const logger = BPC.logger;

  class CacheStore {
    constructor(mid, options) {
      const opts = options || {};
      this.config = opts.config || CONFIG;
      this.mid = mid ? String(mid) : 'anon';
      this.storage = opts.storage || this._safeStorage();
      // localStorage 不可用时的内存兜底，保证单次会话内功能不中断
      this._memory = new Map();
    }

    _safeStorage() {
      try {
        const ls = global.localStorage;
        const probe = '__bpc_probe__';
        ls.setItem(probe, '1');
        ls.removeItem(probe);
        return ls;
      } catch (err) {
        logger.warn('localStorage 不可用，缓存降级为内存', err);
        return null;
      }
    }

    get key() {
      return this.config.STORAGE.DATA_PREFIX + ':' + this.mid;
    }

    _rawGet() {
      if (this.storage) {
        try {
          return this.storage.getItem(this.key);
        } catch (err) {
          return null;
        }
      }
      return this._memory.has(this.key) ? this._memory.get(this.key) : null;
    }

    _rawSet(value) {
      if (this.storage) {
        try {
          this.storage.setItem(this.key, value);
          return true;
        } catch (err) {
          logger.warn('写入缓存失败（可能超出配额）', err);
          return false;
        }
      }
      this._memory.set(this.key, value);
      return true;
    }

    /** 读取缓存，结构不合法或 schema 版本不匹配时返回 null */
    read() {
      const raw = this._rawGet();
      if (!raw) return null;
      let payload = null;
      try {
        payload = JSON.parse(raw);
      } catch (err) {
        logger.warn('缓存解析失败，已忽略', err);
        return null;
      }
      if (!payload || typeof payload !== 'object') return null;
      if (Number(payload.schemaVersion) !== this.config.STORAGE.SCHEMA_VERSION) {
        logger.info('缓存 schema 版本不匹配，重新拉取');
        return null;
      }
      if (!Array.isArray(payload.items)) return null;
      return payload;
    }

    /** 缓存是否仍在有效期内 */
    isFresh(payload) {
      if (!payload || !payload.fetchedAt) return false;
      return Date.now() - Number(payload.fetchedAt) < this.config.STORAGE.TTL_MS;
    }

    ttlRemainMs(payload) {
      if (!payload || !payload.fetchedAt) return 0;
      return Math.max(0, this.config.STORAGE.TTL_MS - (Date.now() - Number(payload.fetchedAt)));
    }

    write(data) {
      const payload = {
        schemaVersion: this.config.STORAGE.SCHEMA_VERSION,
        mid: this.mid,
        fetchedAt: Number(data.fetchedAt) || Date.now(),
        total: Number(data.total) || (data.items ? data.items.length : 0),
        items: Array.isArray(data.items) ? data.items : []
      };
      payload.persisted = this._rawSet(JSON.stringify(payload));
      return payload;
    }

    /**
     * 增量合并：以缓存为底，用新数据按 bvid 覆盖，返回合并后的完整 payload。
     * 首次拉取（无缓存）时等价于直接写入。
     */
    merge(newItems, meta) {
      const current = this.read();
      const map = new Map();

      if (current) {
        current.items.forEach(function (item) {
          if (item && item.bvid) map.set(item.bvid, item);
        });
      }

      let added = 0;
      (Array.isArray(newItems) ? newItems : []).forEach(function (item) {
        if (!item || !item.bvid) return;
        if (!map.has(item.bvid)) added++;
        map.set(item.bvid, item);
      });

      const merged = Array.from(map.values()).sort(function (a, b) {
        return b.publishTs - a.publishTs;
      });

      const payload = this.write({
        items: merged,
        fetchedAt: Date.now(),
        total: (meta && meta.total) || (current && current.total) || merged.length
      });
      payload.added = added;
      payload.mergedFromCache = !!current;
      return payload;
    }

    clear() {
      if (this.storage) {
        try {
          this.storage.removeItem(this.key);
        } catch (err) {
          /* ignore */
        }
      } else {
        this._memory.delete(this.key);
      }
    }
  }

  BPC.CacheStore = CacheStore;
})(globalThis);