// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 应用状态容器：极简发布订阅，视图层只依赖它。
 *
 * state 字段：
 *   status      : init | loading | ready | degraded（降级为缓存） | error
 *   mid         : 当前账号 mid
 *   items       : 稿件数组
 *   dayIndex    : DayIndex 实例（由 app 在数据变化时构建）
 *   fetchedAt   : 数据时间戳（毫秒）
 *   total       : 接口给定的总条数
 *   fromCache   : 当前展示的是否来自缓存
 *   error       : 错误文案
 *   riskRemainMs: 风控冷却剩余毫秒
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});

  class AppStore {
    constructor(initial) {
      this.state = Object.assign(
        {
          status: 'init',
          mid: null,
          items: [],
          dayIndex: null,
          fetchedAt: 0,
          total: 0,
          fromCache: false,
          error: '',
          riskRemainMs: 0,
          syncing: false,
          persistFailed: false
        },
        initial || {}
      );
      this.listeners = new Set();
    }

    getState() {
      return this.state;
    }

    /** 浅合并更新并广播 */
    setState(patch, options) {
      const opts = options || {};
      this.state = Object.assign({}, this.state, patch);
      if (opts.silent) return this.state;

      // 修复要点：广播时不能把 this 带进回调。
      // 之前写法 this.listeners.forEach(function (listener) { listener(this.state); })
      // 中回调是普通函数，严格模式下 this === undefined，读 this.state 会抛
      // TypeError，异常又被 catch 吞掉，于是所有订阅者从未被真正调用，界面一直停在初始化态。
      // 这里先把状态与监听器快照取到局部变量，再用索引循环，彻底不依赖 this。
      const nextState = this.state;
      const listeners = Array.from(this.listeners);
      for (let i = 0; i < listeners.length; i++) {
        const listener = listeners[i];
        try {
          listener(nextState);
        } catch (err) {
          console.error('[BPC] state listener 执行出错', err);
        }
      }
      return nextState;
    }

    subscribe(listener) {
      this.listeners.add(listener);
      const self = this;
      return function () {
        self.listeners.delete(listener);
      };
    }
  }

  BPC.AppStore = AppStore;
})(globalThis);