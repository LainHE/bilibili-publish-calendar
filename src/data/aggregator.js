// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 日期索引 / 聚合层：把「一堆稿件」变成「按天分组 + 统计指标」。
 *
 * 纯计算模块，不碰 DOM、不发请求，便于单独测试与替换。
 * 日历渲染只从这里取数，因此调整统计口径只需改本文件。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dateUtil = BPC.date;
  const CONFIG = BPC.CONFIG;

  const EMPTY_DAY = Object.freeze({
    key: '',
    count: 0,
    items: [],
    scheduledCount: 0,
    pendingCount: 0
  });

  class DayIndex {
    /**
     * @param {Array} items 归一化后的稿件数组（每项含 publishTs / bvid / title）
     */
    constructor(items) {
      this.items = Array.isArray(items) ? items : [];
      this.byDay = new Map();
      this.byBvid = new Map();
      this.sortedKeys = [];
      this._build();
    }

    _build() {
      const map = new Map();

      for (let i = 0; i < this.items.length; i++) {
        const item = this.items[i];
        if (!item || !item.publishTs) continue;
        const key = dateUtil.toDateKey(item.publishTs);
        if (!key) continue;

        let bucket = map.get(key);
        if (!bucket) {
          bucket = { key: key, count: 0, items: [], scheduledCount: 0, pendingCount: 0 };
          map.set(key, bucket);
        }
        bucket.items.push(item);
        bucket.count++;
        if (item.isScheduled) bucket.scheduledCount++;
        if (item.isPending) bucket.pendingCount++;
        if (item.bvid) this.byBvid.set(item.bvid, item);
      }

      // 同一天内按发布时间升序，方便 tooltip 与明细面板阅读
      map.forEach(function (bucket) {
        bucket.items.sort(function (a, b) {
          return a.publishTs - b.publishTs;
        });
      });

      this.byDay = map;
      this.sortedKeys = Array.from(map.keys()).sort();
    }

    /** 取某日数据，无发布时返回空结构（不返回 null，调用方可直接读字段） */
    getDay(key) {
      return this.byDay.get(key) || EMPTY_DAY;
    }

    isEmptyDay(key) {
      return !this.byDay.has(key);
    }

    get firstKey() {
      return this.sortedKeys.length ? this.sortedKeys[0] : '';
    }

    get lastKey() {
      return this.sortedKeys.length ? this.sortedKeys[this.sortedKeys.length - 1] : '';
    }

    /** 大于给定日期的第一个有发布的日期（二分查找），没有则返回 '' */
    nextPublishKey(key) {
      const keys = this.sortedKeys;
      let lo = 0;
      let hi = keys.length - 1;
      let found = '';
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (keys[mid] > key) {
          found = keys[mid];
          hi = mid - 1;
        } else {
          lo = mid + 1;
        }
      }
      return found;
    }

    /** 小于给定日期的最后一个有发布的日期（二分查找），没有则返回 '' */
    prevPublishKey(key) {
      const keys = this.sortedKeys;
      let lo = 0;
      let hi = keys.length - 1;
      let found = '';
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (keys[mid] < key) {
          found = keys[mid];
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      return found;
    }

    /**
     * 空档判定：某日无发布，且它所在的「无发布区间」总长度 >= 阈值时，整段都算空档。
     * 区间指上一次发布与下一次发布之间的连续空缺日。
     * @returns {{length:number, sinceLast:number, prevPublishKey:string, nextPublishKey:string}|null}
     */
    gapInfo(key) {
      if (this.byDay.has(key)) return null;
      if (!this.firstKey) return null;
      // 首个发布日之前不算漏发
      if (key <= this.firstKey) return null;
      // 未来日期不算漏发
      if (key > dateUtil.todayKey()) return null;

      const nextKey = this.nextPublishKey(key);
      if (!nextKey) return null;

      const prevKey = this.prevPublishKey(key);
      if (!prevKey) return null;

      const length = dateUtil.diffDays(prevKey, nextKey) - 1;
      const threshold = CONFIG.CALENDAR.GAP_THRESHOLD_DAYS;
      if (length < threshold) return null;

      return {
        length: length,
        sinceLast: dateUtil.diffDays(prevKey, key),
        prevPublishKey: prevKey,
        nextPublishKey: nextKey
      };
    }

    /** 某月的汇总：总发布数 / 有发布的天数 / 定时待发数 */
    monthSummary(year, month) {
      const cells = dateUtil.buildMonthCells(year, month);
      let total = 0;
      let activeDays = 0;
      let pending = 0;
      let gapDays = 0;

      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (!cell.inMonth) continue;
        const day = this.byDay.get(cell.key);
        if (day) {
          total += day.count;
          activeDays++;
          pending += day.pendingCount;
        } else if (this.gapInfo(cell.key)) {
          gapDays++;
        }
      }

      return { total: total, activeDays: activeDays, pending: pending, gapDays: gapDays };
    }

    todayDay() {
      return this.getDay(dateUtil.todayKey());
    }

    /**
     * 连续更新天数：从今天往前数连续有发布的天数。
     * 今天尚未发布时不立即判为断更，从昨天起算（当天仍有机会补上）。
     */
    streak() {
      let cursor = dateUtil.todayKey();
      if (!this.byDay.has(cursor)) cursor = dateUtil.addDays(cursor, -1);

      let days = 0;
      while (this.byDay.has(cursor)) {
        days++;
        cursor = dateUtil.addDays(cursor, -1);
      }
      return days;
    }

    /** 距今最近一次发布已过去的天数（0 = 今天已发布） */
    lastGapDays() {
      const last = this.lastKey;
      if (!last) return 0;
      const today = dateUtil.todayKey();
      if (last > today) {
        // 只有未来的定时稿时，回退到最近一个已发布日
        for (let i = this.sortedKeys.length - 1; i >= 0; i--) {
          if (this.sortedKeys[i] <= today) return dateUtil.diffDays(this.sortedKeys[i], today);
        }
        return 0;
      }
      return dateUtil.diffDays(last, today);
    }

    /** 给定 bvid 集合反查涉及的日期（用于与宿主列表分页联动） */
    dateKeysForBvids(bvids) {
      const keys = new Set();
      if (!bvids || !bvids.size) return keys;
      const self = this;
      bvids.forEach(function (bvid) {
        const item = self.byBvid.get(bvid);
        if (item) keys.add(dateUtil.toDateKey(item.publishTs));
      });
      return keys;
    }

    /** 当日稿件对应的 bvid 集合（用于点击日格后在宿主列表高亮） */
    bvidsForDate(key) {
      const day = this.byDay.get(key);
      if (!day) return new Set();
      return new Set(day.items.map(function (item) {
        return item.bvid;
      }));
    }

    /** 顶部统计栏所需的全部指标 */
    stats(year, month) {
      const summary = this.monthSummary(year, month);
      const today = this.todayDay();
      return {
        today: today.count,
        todayPending: today.pendingCount,
        monthTotal: summary.total,
        monthActiveDays: summary.activeDays,
        monthPending: summary.pending,
        monthGapDays: summary.gapDays,
        streak: this.streak(),
        gapDays: this.lastGapDays(),
        totalAll: this.items.length,
        activeDaysAll: this.sortedKeys.length
      };
    }
  }

  /** 按当日条数映射着色档位 */
  function levelForCount(count) {
    const buckets = CONFIG.CALENDAR.BUCKETS;
    for (let i = 0; i < buckets.length; i++) {
      const bucket = buckets[i];
      if (count >= bucket.min && count <= bucket.max) return bucket.level;
    }
    return 0;
  }

  BPC.DayIndex = DayIndex;
  BPC.levelForCount = levelForCount;
  BPC.EMPTY_DAY = EMPTY_DAY;
})(globalThis);