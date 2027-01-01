// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 数据归一化层：把 /x/web/archives 的原始返回转换成日历可直接消费的最小结构。
 *
 * 关键规则（不可改动，否则定时稿件会错标日期）：
 *   publishTs = dtime > 0 ? dtime : ptime
 *   dtime 是定时发布时间（未来时间），ptime 是投稿提交时间。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const dom = BPC.dom;

  // state 码 → 文案（state 为数字，用字符串键访问）
  const STATE_TEXT = {
    0: '开放浏览',
    '-1': '待审核',
    '-2': '退回仅自见',
    '-4': '已锁定',
    '-30': '审核中',
    '-40': '等待发布',
    '-100': '审核中'
  };

  function stateText(state, fallback) {
    const key = String(state);
    return STATE_TEXT[key] || fallback || '状态 ' + key;
  }

  /**
   * 单条稿件归一化
   * @param {object} entry arc_audits 数组中的一项（含 Archive 与 stat）
   */
  function normalizeArchive(entry) {
    if (!entry) return null;
    const arc = entry.Archive || entry.archive || entry;
    const bvid = arc.bvid || '';
    if (!bvid) return null;

    const ptime = Number(arc.ptime) || 0;
    const dtime = Number(arc.dtime) || 0;
    const publishTs = dtime > 0 ? dtime : ptime;
    if (!publishTs) return null;

    const stat = entry.stat || {};

    return {
      bvid: bvid,
      aid: arc.aid || 0,
      title: arc.title || '(无标题)',
      cover: dom.toHttps(arc.cover || ''),
      duration: Number(arc.duration) || 0,
      publishTs: publishTs,
      // 是否设定了定时发布（dtime > ptime 才是真正的定时稿）
      isScheduled: dtime > 0 && dtime >= ptime,
      // 是否仍未发布（未来时间），用于角标与遮罩
      isPending: publishTs * 1000 > Date.now(),
      ptime: ptime,
      dtime: dtime,
      state: typeof arc.state === 'number' ? arc.state : Number(arc.state),
      stateDesc: arc.state_desc || stateText(arc.state),
      typename: entry.typename || arc.typename || '',
      view: Number(stat.view) || 0,
      url: 'https://www.bilibili.com/video/' + bvid + '/'
    };
  }

  /**
   * 单页响应归一化
   * @returns {{items:Array, total:number, classCounts:object, page:object}}
   */
  function normalizePage(json) {
    const data = (json && json.data) || {};
    const page = data.page || {};
    const list = Array.isArray(data.arc_audits) ? data.arc_audits : [];
    const items = [];

    for (let i = 0; i < list.length; i++) {
      const item = normalizeArchive(list[i]);
      if (item) items.push(item);
    }

    return {
      items: items,
      total: Number(page.count) || 0,
      classCounts: data.class || null,
      page: { pn: Number(page.pn) || 1, ps: Number(page.ps) || items.length, count: Number(page.count) || 0 }
    };
  }

  /** 数组批量归一化（用于缓存修复等场景） */
  function normalizeList(list) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach(function (entry) {
      const item = normalizeArchive(entry);
      if (item) out.push(item);
    });
    return out;
  }

  BPC.normalizer = {
    normalizeArchive,
    normalizePage,
    normalizeList,
    stateText,
    STATE_TEXT
  };
})(globalThis);