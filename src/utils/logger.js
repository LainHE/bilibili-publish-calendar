// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 统一日志出口：所有模块通过 BPC.logger 输出，便于整体开关与排查。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const PREFIX = (BPC.CONFIG && BPC.CONFIG.LOG_PREFIX) || '[BPC]';

  let enabled = true;

  BPC.logger = {
    setEnabled(value) {
      enabled = !!value;
    },
    info(...args) {
      if (enabled) console.log(PREFIX, ...args);
    },
    warn(...args) {
      console.warn(PREFIX, ...args);
    },
    error(...args) {
      console.error(PREFIX, ...args);
    }
  };
})(globalThis);