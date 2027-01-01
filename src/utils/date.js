// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 日期工具：全部按浏览器本地时区处理。
 *
 * 日期键（dateKey）统一为 "YYYY-MM-DD" 字符串，字典序即时间序，
 * 因此聚合、区间比较都可以直接用字符串比较，避免时区换算误差。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const DAY_MS = 24 * 60 * 60 * 1000;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  /** Unix 秒（或 Date 对象）→ "YYYY-MM-DD"（本地时区） */
  function toDateKey(input) {
    const d = input instanceof Date ? input : new Date(Number(input) * 1000);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /** "YYYY-MM-DD" → 本地零点的 Date */
  function fromDateKey(key) {
    const parts = String(key).split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  }

  function todayKey() {
    return toDateKey(new Date());
  }

  function addDays(key, delta) {
    const d = fromDateKey(key);
    d.setDate(d.getDate() + delta);
    return toDateKey(d);
  }

  /** toKey - fromKey 的天数差，可正可负 */
  function diffDays(fromKey, toKey) {
    return Math.round((fromDateKey(toKey) - fromDateKey(fromKey)) / DAY_MS);
  }

  /**
   * 构建某月的日历格子（周日起始），返回长度 28/35/42 的数组。
   * 每项：{ key, day, inMonth, date }
   */
  function buildMonthCells(year, month) {
    const lead = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const rows = Math.ceil((lead + daysInMonth) / 7);
    const cells = [];
    for (let i = 0; i < rows * 7; i++) {
      const d = new Date(year, month, 1 - lead + i);
      cells.push({
        key: toDateKey(d),
        day: d.getDate(),
        inMonth: d.getMonth() === month && d.getFullYear() === year,
        date: d
      });
    }
    return cells;
  }

  /** 月份平移，返回 { year, month }（month 为 0-11） */
  function shiftMonth(year, month, delta) {
    const d = new Date(year, month + delta, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  }

  function monthLabel(year, month) {
    return year + ' 年 ' + pad2(month + 1) + ' 月';
  }

  /** 1798792840 → "2027年01月01日 16:40" */
  function formatDateTime(ts) {
    const d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '';
    return (
      d.getFullYear() +
      '年' +
      pad2(d.getMonth() + 1) +
      '月' +
      pad2(d.getDate()) +
      '日 ' +
      pad2(d.getHours()) +
      ':' +
      pad2(d.getMinutes())
    );
  }

  /** 1798792840 → "16:40" */
  function formatClock(ts) {
    const d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /** 4667 → "01:17:47" */
  function formatDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  }

  function isFutureTs(ts) {
    return Number(ts) * 1000 > Date.now();
  }

  /** 毫秒时间戳 → "刚刚 / 3 分钟前 / 2 小时前 / 2027-01-01 10:00" */
  function relativeFromNow(tsMs) {
    const ts = Number(tsMs) || 0;
    if (!ts) return '从未';
    const diff = Date.now() - ts;
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
    if (diff < 30 * DAY_MS) return Math.floor(diff / DAY_MS) + ' 天前';
    return toDateKey(new Date(ts));
  }

  BPC.date = {
    DAY_MS,
    pad2,
    toDateKey,
    fromDateKey,
    todayKey,
    addDays,
    diffDays,
    buildMonthCells,
    shiftMonth,
    monthLabel,
    formatDateTime,
    formatClock,
    formatDuration,
    isFutureTs,
    relativeFromNow
  };
})(globalThis);