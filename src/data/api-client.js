// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 接口访问层：唯一负责与 B 站接口通信的模块。
 *
 * 职责：
 * 1. 同源 fetch（content script 继承页面 origin，SESSDATA 自动携带，无需处理凭据）
 * 2. 非 JSON 响应 → 判定风控（412）→ 抛 RiskControlError 并写入冷却标记
 * 3. 冷却期内直接抛错，不发起任何请求（熔断降级，绝不重试）
 *
 * 修改入口：接口地址/参数在 config/constants.js 的 API 段。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;
  const logger = BPC.logger;

  /** 接口返回了合法 JSON 但 code !== 0 */
  class ApiError extends Error {
    constructor(message, code, status) {
      super(message);
      this.name = 'ApiError';
      this.code = code;
      this.status = status || 0;
    }
  }

  /** 风控拦截：412 / 非 JSON 响应，属于致命错误，不允许重试 */
  class RiskControlError extends Error {
    constructor(message, status) {
      super(message);
      this.name = 'RiskControlError';
      this.status = status || 412;
      this.fatal = true;
    }
  }

  /** 网络层错误：超时、断网、请求被取消 */
  class NetworkError extends Error {
    constructor(message, cause) {
      super(message);
      this.name = 'NetworkError';
      this.cause = cause || null;
    }
  }

  class ApiClient {
    constructor(config) {
      this.config = config || CONFIG;
      this.storage = this._safeSessionStorage();
    }

    _safeSessionStorage() {
      try {
        return global.sessionStorage;
      } catch (err) {
        return null;
      }
    }

    /* ---------------------------- 熔断状态 ---------------------------- */

    _readRisk() {
      if (!this.storage) return null;
      try {
        const raw = this.storage.getItem(this.config.API.RISK_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (err) {
        return null;
      }
    }

    /** 是否处于风控冷却期 */
    isRiskCooldown() {
      const risk = this._readRisk();
      if (!risk) return false;
      if (Date.now() - Number(risk.at || 0) >= this.config.API.RISK_COOLDOWN_MS) {
        this.resetRisk();
        return false;
      }
      return true;
    }

    /** 冷却剩余毫秒 */
    riskRemainMs() {
      const risk = this._readRisk();
      if (!risk) return 0;
      return Math.max(0, this.config.API.RISK_COOLDOWN_MS - (Date.now() - Number(risk.at || 0)));
    }

    tripRisk(status) {
      if (!this.storage) return;
      try {
        this.storage.setItem(
          this.config.API.RISK_STORAGE_KEY,
          JSON.stringify({ at: Date.now(), status: status || 0 })
        );
      } catch (err) {
        logger.warn('写入风控冷却标记失败', err);
      }
    }

    resetRisk() {
      if (!this.storage) return;
      try {
        this.storage.removeItem(this.config.API.RISK_STORAGE_KEY);
      } catch (err) {
        /* ignore */
      }
    }

    /* ---------------------------- 请求构建 ---------------------------- */

    buildArchivesUrl(pn) {
      const api = this.config.API;
      const params = new URLSearchParams();
      params.set('pn', String(pn));
      params.set('ps', String(api.PAGE_SIZE));
      params.set('status', api.STATUS);
      Object.keys(api.EXTRA_PARAMS || {}).forEach(function (key) {
        params.set(key, api.EXTRA_PARAMS[key]);
      });
      return api.ARCHIVES_URL + '?' + params.toString();
    }

    /* ---------------------------- 请求执行 ---------------------------- */

    /**
     * 拉取单页稿件
     * @param {number} pn 页码（1 起）
     * @param {{signal?:AbortSignal}} options
     * @returns {Promise<object>} 已通过 JSON 校验的响应体
     */
    async fetchArchivesPage(pn, options) {
      const opts = options || {};
      const api = this.config.API;

      if (this.isRiskCooldown()) {
        throw new RiskControlError(
          '风控冷却中，剩余 ' + Math.ceil(this.riskRemainMs() / 1000) + ' 秒，已跳过请求',
          412
        );
      }

      const text = await this._getText(this.buildArchivesUrl(pn), opts.signal);
      let json = null;
      try {
        json = JSON.parse(text);
      } catch (err) {
        json = null;
      }

      if (!json || typeof json !== 'object') {
        // 非 JSON = 被 412 拦截页替换，立刻熔断，不重试
        this.tripRisk(0);
        logger.warn('响应非 JSON，判定为风控拦截，已熔断并降级缓存');
        throw new RiskControlError('响应非 JSON（判定为 412 拦截），已停止请求并降级为缓存展示', 412);
      }

      if (Number(json.code) !== 0) {
        throw new ApiError(json.message || '接口返回 code=' + json.code, json.code, 200);
      }

      // 命中过风控但已恢复：清掉旧冷却标记，避免误伤后续请求
      if (this._readRisk()) this.resetRisk();
      return json;
    }

    async _getText(url, externalSignal) {
      const api = this.config.API;
      const controller = new AbortController();
      let timedOut = false;

      const timer = setTimeout(function () {
        timedOut = true;
        controller.abort();
      }, api.REQUEST_TIMEOUT_MS);

      const onExternalAbort = function () {
        controller.abort();
      };

      if (externalSignal) {
        if (externalSignal.aborted) {
          clearTimeout(timer);
          throw new NetworkError('请求已取消');
        }
        externalSignal.addEventListener('abort', onExternalAbort);
      }

      try {
        const res = await fetch(url, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { Accept: 'application/json, text/plain, */*' },
          signal: controller.signal
        });

        if (res.status === 412) {
          this.tripRisk(412);
          throw new RiskControlError('HTTP 412 风控拦截', 412);
        }

        const text = await res.text();
        if (!text) {
          throw new NetworkError('响应内容为空（HTTP ' + res.status + '）');
        }
        return text;
      } catch (err) {
        if (err instanceof RiskControlError || err instanceof NetworkError) throw err;
        if (timedOut) {
          throw new NetworkError('请求超时（' + api.REQUEST_TIMEOUT_MS + 'ms）', err);
        }
        if (err && err.name === 'AbortError') {
          throw new NetworkError('请求已取消', err);
        }
        throw new NetworkError('网络请求失败：' + (err && err.message ? err.message : String(err)), err);
      } finally {
        clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  BPC.ApiClient = ApiClient;
  BPC.ApiError = ApiError;
  BPC.RiskControlError = RiskControlError;
  BPC.NetworkError = NetworkError;
})(globalThis);