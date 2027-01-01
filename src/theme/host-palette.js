// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 宿主取色着色模块（单一职责）
 *
 * 只做三件事，不涉及挂载 / 视图 / 数据：
 *   1. 采样：沿目标容器祖先链向上，找到第一个「背景不透明」的节点，作为基准色源
 *   2. 派生：由基准色算出整组日历配色令牌（比宿主底色略灰一档，深色宿主反向派生）
 *   3. 注入：把令牌以 :host{--bpc-*: ...} 写进 Shadow DOM，覆盖 tokens.css 的默认兜底值
 *
 * 触发重采样：页面主题类 / 行内样式变化、系统主题变化、窗口尺寸变化、挂载点结构变化。
 * 无 JS 取色能力（无 getComputedStyle）时不做任何注入，自动回落到 tokens.css 默认令牌。
 */
(function (global) {
  'use strict';

  const BPC = (global.BPC = global.BPC || {});
  const CONFIG = BPC.CONFIG;

  const STYLE_ID = 'bpc-host-palette';

  /** 派生算法的默认参数（可被 CONFIG.COLOR 覆盖） */
  const DEFAULTS = {
    ACCENT: '#21a05a',
    BRAND: '#00aeec',
    PENDING: '#ff8f1f',
    WARN: '#f04a4a',
    // 中性色向灰靠拢：最终饱和度 = min(基准饱和度 * GRAY_PULL, MAX_NEUTRAL_SAT)
    GRAY_PULL: 0.3,
    MAX_NEUTRAL_SAT: 10,
    // 面板相对宿主底色的亮度偏移（浅色宿主向下压、深色宿主向上提）
    PANEL_STEP: 3,
    REFRESH_DEBOUNCE_MS: 200
  };

  /* ------------------------------------------------------------------ */
  /* 颜色基础运算                                                        */
  /* ------------------------------------------------------------------ */

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  /** 解析 rgb()/rgba()/#hex 为 {r,g,b,a}，无法解析返回 null（transparent 也视为 null） */
  function parseColor(input) {
    if (!input || typeof input !== 'string') return null;
    const text = input.trim().toLowerCase();
    if (!text || text === 'transparent' || text === 'none' || text === 'initial' || text === 'inherit') {
      return null;
    }

    if (text.charAt(0) === '#') {
      const hex = text.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        const r = parseInt(hex.charAt(0) + hex.charAt(0), 16);
        const g = parseInt(hex.charAt(1) + hex.charAt(1), 16);
        const b = parseInt(hex.charAt(2) + hex.charAt(2), 16);
        const a = hex.length === 4 ? parseInt(hex.charAt(3) + hex.charAt(3), 16) / 255 : 1;
        if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
        return { r: r, g: g, b: b, a: a };
      }
      if (hex.length === 6 || hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
        if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
        return { r: r, g: g, b: b, a: a };
      }
      return null;
    }

    const fn = /^rgba?\(([^)]*)\)$/.exec(text);
    if (!fn) return null;
    const parts = fn[1].split(/[,\s/]+/).filter(function (item) { return item !== ''; });
    if (parts.length < 3) return null;

    function channel(raw) {
      if (raw.charAt(raw.length - 1) === '%') return (parseFloat(raw) / 100) * 255;
      return parseFloat(raw);
    }

    const r = channel(parts[0]);
    const g = channel(parts[1]);
    const b = channel(parts[2]);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
    let a = 1;
    if (parts.length >= 4) {
      const raw = parts[3];
      a = raw.charAt(raw.length - 1) === '%' ? parseFloat(raw) / 100 : parseFloat(raw);
      if (isNaN(a)) a = 1;
    }
    return { r: clamp(Math.round(r), 0, 255), g: clamp(Math.round(g), 0, 255), b: clamp(Math.round(b), 0, 255), a: clamp(a, 0, 1) };
  }

  function rgbToHsl(rgb) {
    const r = rgb.r / 255;
    const g = rgb.g / 255;
    const b = rgb.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    let h = 0;
    let s = 0;
    if (d > 1e-6) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return { h: h, s: s * 100, l: l * 100 };
  }

  function hslToRgb(hsl) {
    const h = (((hsl.h % 360) + 360) % 360) / 360;
    const s = clamp(hsl.s, 0, 100) / 100;
    const l = clamp(hsl.l, 0, 100) / 100;
    if (s === 0) {
      const v = Math.round(l * 255);
      return { r: v, g: v, b: v, a: 1 };
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;

    function hue(t) {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    }

    return {
      r: Math.round(hue(h + 1 / 3) * 255),
      g: Math.round(hue(h) * 255),
      b: Math.round(hue(h - 1 / 3) * 255),
      a: 1
    };
  }

  function channelLuminance(value) {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(rgb) {
    return 0.2126 * channelLuminance(rgb.r) + 0.7152 * channelLuminance(rgb.g) + 0.0722 * channelLuminance(rgb.b);
  }

  function contrastRatio(a, b) {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  /** 把 top 按 alpha 叠到 bottom 上 */
  function mix(top, bottom, alpha) {
    const a = clamp(alpha, 0, 1);
    return {
      r: Math.round(top.r * a + bottom.r * (1 - a)),
      g: Math.round(top.g * a + bottom.g * (1 - a)),
      b: Math.round(top.b * a + bottom.b * (1 - a)),
      a: 1
    };
  }

  function toHex(rgb) {
    function part(value) {
      const hex = clamp(Math.round(value), 0, 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    }
    return '#' + part(rgb.r) + part(rgb.g) + part(rgb.b);
  }

  function toRgba(rgb, alpha) {
    const a = Math.round(clamp(alpha, 0, 1) * 100) / 100;
    return 'rgba(' + Math.round(rgb.r) + ', ' + Math.round(rgb.g) + ', ' + Math.round(rgb.b) + ', ' + a + ')';
  }

  /* ------------------------------------------------------------------ */
  /* 1. 采样：找第一个不透明的祖先背景                                    */
  /* ------------------------------------------------------------------ */

  /** 从最底层开始做 alpha 合成（layers[0] 是最靠近目标元素的一层） */
  function compositeLayers(layers) {
    let result = layers[layers.length - 1];
    for (let i = layers.length - 2; i >= 0; i -= 1) {
      result = mix(layers[i], result, layers[i].a);
    }
    return { r: result.r, g: result.g, b: result.b, a: 1 };
  }

  /**
   * 沿祖先链向上采样真实底色
   * @param {Element} node 目标容器（可以是透明包装层）
   * @returns {{rgb:{r:number,g:number,b:number}, sourceNode:Element}|null}
   */
  function resolveBaseColor(node) {
    if (!node || node.nodeType !== 1) return null;
    if (typeof global.getComputedStyle !== 'function') return null;

    const layers = [];
    let current = node;
    let sourceNode = null;
    let guard = 0;

    while (current && current.nodeType === 1 && guard < 64) {
      guard += 1;
      let computed = null;
      try {
        computed = global.getComputedStyle(current);
      } catch (err) {
        computed = null;
      }
      if (computed) {
        const color = parseColor(computed.backgroundColor || '');
        if (color && color.a > 0.02) {
          layers.push(color);
          // 视为不透明即可停止（0.9 以上肉眼已无法分辨）
          if (color.a >= 0.9) {
            sourceNode = current;
            break;
          }
        }
      }
      current = current.parentElement;
    }

    if (!layers.length) return null;
    // 一路半透明直到 <html>：按白底兜底合成
    if (!sourceNode) {
      layers.push({ r: 255, g: 255, b: 255, a: 1 });
      sourceNode = global.document ? global.document.documentElement : null;
    }

    return { rgb: compositeLayers(layers), sourceNode: sourceNode };
  }

  /** 采样目标节点：优先配置里的语义容器，退化为宿主节点父级 */
  function resolveTargetNode(config, host) {
    const colorCfg = (config && config.COLOR) || {};
    const selectors = colorCfg.TARGET_SELECTORS || [];
    const doc = global.document;
    if (doc && doc.querySelector) {
      for (let i = 0; i < selectors.length; i += 1) {
        let el = null;
        try {
          el = doc.querySelector(selectors[i]);
        } catch (err) {
          el = null;
        }
        if (el) return el;
      }
    }
    if (host && host.parentElement) return host.parentElement;
    return doc ? doc.body : null;
  }

  /* ------------------------------------------------------------------ */
  /* 2. 派生：基准色 → 整组令牌                                          */
  /* ------------------------------------------------------------------ */

  /**
   * 由宿主底色派生配色令牌
   * 规则：中性色沿用基准色相但向灰靠拢（饱和度下调），亮度按深浅方向轻微偏移一档；
   *       日格着色以语义色相与派生后的面板底色混合，自动获得浅色/深色两套层级。
   * @param {{r:number,g:number,b:number}} base 宿主真实底色
   * @param {{color?:object}} [options]
   */
  function derivePalette(base, options) {
    const opts = options || {};
    const source = opts.color || (CONFIG && CONFIG.COLOR) || {};

    function setting(name) {
      const value = source[name];
      return value === undefined || value === null ? DEFAULTS[name] : value;
    }

    const baseHsl = rgbToHsl(base);
    const dark = relativeLuminance(base) < 0.33;
    const dir = dark ? 1 : -1;
    const panelStep = Number(setting('PANEL_STEP'));

    // 中性色族：色相跟随宿主，饱和度向灰靠拢
    const neutralH = baseHsl.h;
    const neutralS = Math.min(baseHsl.s * Number(setting('GRAY_PULL')), Number(setting('MAX_NEUTRAL_SAT')));

    function neutral(deltaStep, satScale) {
      return hslToRgb({
        h: neutralH,
        s: neutralS * (satScale === undefined ? 1 : satScale),
        l: clamp(baseHsl.l + dir * deltaStep, 0, 100)
      });
    }

    const bg = neutral(panelStep);
    const bgSofter = neutral(panelStep + 1.5);
    const bgSoft = neutral(panelStep + 3.4);
    const divider = neutral(panelStep + 6);
    const border = neutral(panelStep + 8.5);
    const borderStrong = neutral(panelStep + 14);
    // tooltip 是浮层：比面板再贴近宿主一档（浅色更白、深色更亮），靠阴影分层
    const tooltipBg = neutral(dark ? Math.max(panelStep, 4) : 0.6, 0.4);

    // 文字三级
    const textL = dark ? clamp(baseHsl.l + 66, 78, 96) : clamp(baseHsl.l - 86, 8, 22);
    const textSubL = dark ? clamp(baseHsl.l + 52, 58, 78) : clamp(baseHsl.l - 60, 26, 46);
    const textFaintL = dark ? clamp(baseHsl.l + 26, 34, 56) : clamp(baseHsl.l - 36, 46, 66);
    const text = hslToRgb({ h: neutralH, s: neutralS * 0.8, l: textL });
    const textSub = hslToRgb({ h: neutralH, s: neutralS * 0.8, l: textSubL });
    const textFaint = hslToRgb({ h: neutralH, s: neutralS * 0.6, l: textFaintL });

    // 日格分档：语义色相 × 派生面板底色的混合
    const accentBase = parseColor(String(setting('ACCENT'))) || { r: 33, g: 160, b: 90, a: 1 };
    const accentHsl = rgbToHsl(accentBase);
    const accentForMode = hslToRgb({
      h: accentHsl.h,
      s: dark ? accentHsl.s * 0.85 : accentHsl.s,
      l: dark ? clamp(baseHsl.l + 24, 32, 58) : accentHsl.l
    });
    const tints = dark ? [0.2, 0.46, 0.9] : [0.1, 0.42, 0.9];
    const levelBg = tints.map(function (tint) {
      return mix(accentForMode, bg, tint);
    });
    const level0 = neutral(panelStep + 1.2, 0.6);

    /** 按对比度自动选深浅文字：优先带色调候选（观感统一），不够 4.5:1 才退到纯黑/纯白兜底 */
    function readableText(background) {
      const hsl = rgbToHsl(background);
      const tinted = [
        hslToRgb({ h: hsl.h, s: Math.min(hsl.s, 45), l: clamp(hsl.l * 0.3, 10, 34) }),
        hslToRgb({ h: hsl.h, s: Math.min(hsl.s, 30), l: clamp(96 - (100 - hsl.l) * 0.04, 88, 99) })
      ];
      const extremes = [{ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }];

      function bestOf(list) {
        let best = list[0];
        let bestRatio = contrastRatio(background, best);
        for (let i = 1; i < list.length; i += 1) {
          const ratio = contrastRatio(background, list[i]);
          if (ratio > bestRatio) {
            best = list[i];
            bestRatio = ratio;
          }
        }
        return { color: best, ratio: bestRatio };
      }

      const tintedBest = bestOf(tinted);
      if (tintedBest.ratio >= 4.5) return tintedBest.color;
      const extremeBest = bestOf(extremes);
      return extremeBest.ratio > tintedBest.ratio ? extremeBest.color : tintedBest.color;
    }

    const levelText = levelBg.map(readableText);
    const level0Text = hslToRgb({ h: neutralH, s: neutralS * 0.6, l: textFaintL });

    // 语义色：色相保留，亮度按宿主深浅重新定位
    const pendingBase = parseColor(String(setting('PENDING'))) || { r: 255, g: 143, b: 31, a: 1 };
    const pendingHsl = rgbToHsl(pendingBase);
    const pending = hslToRgb({
      h: pendingHsl.h,
      s: pendingHsl.s,
      // 浅色宿主压深一档，保证角标在近白面板上也能一眼看到；深色宿主提亮
      l: dark ? clamp(baseHsl.l + 46, 56, 76) : clamp(pendingHsl.l - 12, 42, 54)
    });

    const warnBase = parseColor(String(setting('WARN'))) || { r: 240, g: 74, b: 74, a: 1 };
    const warnHsl = rgbToHsl(warnBase);
    const warn = hslToRgb({
      h: warnHsl.h,
      s: warnHsl.s,
      // warn 会当正文色用（空档说明），两种模式下都要够对比
      l: dark ? clamp(baseHsl.l + 56, 60, 80) : clamp(warnHsl.l - 16, 38, 50)
    });

    const brandBase = parseColor(String(setting('BRAND'))) || { r: 0, g: 174, b: 236, a: 1 };
    const brandHsl = rgbToHsl(brandBase);
    const brand = hslToRgb({
      h: brandHsl.h,
      s: brandHsl.s,
      l: dark ? clamp(brandHsl.l + 16, 52, 72) : brandHsl.l
    });

    const gapLineBase = hslToRgb({ h: neutralH, s: neutralS * 0.6, l: textFaintL });

    const tokens = {
      '--bpc-bg': toHex(bg),
      '--bpc-bg-soft': toHex(bgSoft),
      '--bpc-bg-softer': toHex(bgSofter),
      '--bpc-border': toHex(border),
      '--bpc-border-strong': toHex(borderStrong),
      '--bpc-divider': toHex(divider),
      '--bpc-tooltip-bg': toHex(tooltipBg),
      '--bpc-text': toHex(text),
      '--bpc-text-sub': toHex(textSub),
      '--bpc-text-faint': toHex(textFaint),
      '--bpc-brand': toHex(brand),
      '--bpc-brand-weak': toRgba(brand, dark ? 0.18 : 0.12),
      '--bpc-level-0': toHex(level0),
      '--bpc-level-1': toHex(levelBg[0]),
      '--bpc-level-2': toHex(levelBg[1]),
      '--bpc-level-3': toHex(levelBg[2]),
      '--bpc-level-0-text': toHex(level0Text),
      '--bpc-level-1-text': toHex(levelText[0]),
      '--bpc-level-2-text': toHex(levelText[1]),
      '--bpc-level-3-text': toHex(levelText[2]),
      '--bpc-pending': toHex(pending),
      '--bpc-pending-soft': toRgba(pending, dark ? 0.24 : 0.18),
      '--bpc-warn': toHex(warn),
      '--bpc-good': toHex(accentForMode),
      '--bpc-gap-line': toRgba(gapLineBase, dark ? 0.34 : 0.42),
      '--bpc-gap-bg': toRgba(gapLineBase, dark ? 0.08 : 0.1),
      '--bpc-shadow': '0 8px 28px rgba(0, 0, 0, ' + (dark ? 0.5 : 0.13) + ')',
      '--bpc-shadow-sm': '0 1px 2px rgba(0, 0, 0, ' + (dark ? 0.3 : 0.05) + ')'
    };

    return {
      mode: dark ? 'dark' : 'light',
      base: { hex: toHex(base), rgb: { r: base.r, g: base.g, b: base.b }, hsl: baseHsl },
      colors: {
        bg: bg,
        bgSoft: bgSoft,
        border: border,
        tooltipBg: tooltipBg,
        text: text,
        textSub: textSub,
        textFaint: textFaint,
        level0: level0,
        levels: levelBg,
        levelTexts: levelText
      },
      tokens: tokens
    };
  }

  /* ------------------------------------------------------------------ */
  /* 3. 注入：写进 Shadow DOM                                            */
  /* ------------------------------------------------------------------ */

  /** 把令牌以 :host{} 注入 shadow，排在 tokens.css 的 <link> 之后以获得覆盖优先级 */
  function applyTokens(shadow, host, tokens, mode) {
    if (!shadow) return null;
    let styleEl = shadow.getElementById ? shadow.getElementById(STYLE_ID) : null;
    if (!styleEl) {
      const doc = global.document;
      if (!doc || !doc.createElement) return null;
      styleEl = doc.createElement('style');
      styleEl.id = STYLE_ID;
      if (styleEl.setAttribute) styleEl.setAttribute('data-bpc-palette', '1');
      if (shadow.appendChild) shadow.appendChild(styleEl);
    }
    const css = ':host{' + Object.keys(tokens).map(function (key) {
      return key + ':' + tokens[key] + ';';
    }).join('') + '}';
    if (styleEl.textContent !== css) styleEl.textContent = css;
    // 保证样式表顺序稳定在最后（页面 SPA 重渲染后可能被挤到前面）
    if (shadow.lastElementChild !== styleEl && shadow.appendChild) shadow.appendChild(styleEl);
    if (host && host.dataset) host.dataset.theme = mode;
    return styleEl;
  }

  /* ------------------------------------------------------------------ */
  /* 4. 生命周期：采样 + 自动重采样                                      */
  /* ------------------------------------------------------------------ */

  function describeNode(node) {
    if (!node || !node.tagName) return '';
    const tag = String(node.tagName).toLowerCase();
    const id = node.id ? '#' + node.id : '';
    const classes = node.className && typeof node.className === 'string'
      ? String(node.className).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(function (name) { return '.' + name; }).join('')
      : '';
    return tag + id + classes;
  }

  /**
   * 建立取色控制器
   * @param {{host:Element, shadow:ShadowRoot, config?:object, target?:Element}} options
   */
  function create(options) {
    const opts = options || {};
    const host = opts.host || null;
    const shadow = opts.shadow || null;
    const config = opts.config || CONFIG;
    const colorCfg = (config && config.COLOR) || {};
    const doc = global.document;
    const disposers = [];
    const state = {
      applied: false,
      mode: 'light',
      baseHex: '',
      source: '',
      refreshCount: 0,
      fallbackReason: '',
      palette: null
    };

    let disposed = false;
    let timer = null;
    let lastKey = '';

    function systemMode() {
      const query = global.matchMedia ? global.matchMedia('(prefers-color-scheme: dark)') : null;
      return query && query.matches ? 'dark' : 'light';
    }

    function refresh(force) {
      if (disposed) return state;
      state.refreshCount += 1;

      const node = opts.target || resolveTargetNode(config, host);
      const found = resolveBaseColor(node);

      if (!found) {
        // 无 JS 取色能力：不注入任何令牌，回落到 tokens.css 默认值
        state.applied = false;
        state.baseHex = '';
        state.source = 'fallback';
        state.palette = null;
        state.fallbackReason = typeof global.getComputedStyle === 'function' ? 'no-opaque-background' : 'no-getComputedStyle';
        state.mode = systemMode();
        if (host && host.dataset) host.dataset.theme = state.mode;
        return state;
      }

      const key = found.rgb.r + ',' + found.rgb.g + ',' + found.rgb.b;
      if (!force && key === lastKey && state.applied) return state;
      lastKey = key;

      const palette = derivePalette(found.rgb, { color: colorCfg });
      applyTokens(shadow, host, palette.tokens, palette.mode);

      state.applied = true;
      state.mode = palette.mode;
      state.baseHex = palette.base.hex;
      state.source = describeNode(found.sourceNode);
      state.fallbackReason = '';
      state.palette = palette;
      return state;
    }

    function schedule(force) {
      if (disposed) return;
      if (timer) return;
      const delay = Number(colorCfg.REFRESH_DEBOUNCE_MS || DEFAULTS.REFRESH_DEBOUNCE_MS);
      const setTimer = global.setTimeout || (typeof setTimeout === 'function' ? setTimeout : null);
      if (!setTimer) {
        refresh(force);
        return;
      }
      timer = setTimer(function () {
        timer = null;
        refresh(force);
      }, delay);
    }

    const Observer = global.MutationObserver || (doc && doc.defaultView ? doc.defaultView.MutationObserver : null);
    if (Observer && doc && doc.documentElement) {
      // 页面主题类 / 行内样式 / 主题属性变化
      const attributeObserver = new Observer(function () { schedule(false); });
      try {
        attributeObserver.observe(doc.documentElement, {
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'style', 'data-theme', 'data-color-mode', 'data-mode']
        });
      } catch (err) {
        // 结构异常时不影响主流程
      }
      disposers.push(function () {
        try { attributeObserver.disconnect(); } catch (err) { /* noop */ }
      });

      // 挂载点结构变化（宿主列表重渲染 / 挂载位置迁移）
      const parent = (host && host.parentNode) || null;
      if (parent) {
        const structureObserver = new Observer(function () { schedule(true); });
        try {
          structureObserver.observe(parent, { childList: true });
        } catch (err) {
          // noop
        }
        disposers.push(function () {
          try { structureObserver.disconnect(); } catch (err) { /* noop */ }
        });
      }
    }

    // 系统主题变化
    const query = global.matchMedia ? global.matchMedia('(prefers-color-scheme: dark)') : null;
    if (query) {
      const onSchemeChange = function () { schedule(true); };
      if (query.addEventListener) {
        query.addEventListener('change', onSchemeChange);
        disposers.push(function () { query.removeEventListener('change', onSchemeChange); });
      } else if (query.addListener) {
        query.addListener(onSchemeChange);
        disposers.push(function () { query.removeListener(onSchemeChange); });
      }
    }

    // 窗口尺寸变化（响应式布局可能换用不同底色）
    if (global.addEventListener) {
      const onResize = function () { schedule(true); };
      global.addEventListener('resize', onResize);
      disposers.push(function () {
        try { global.removeEventListener('resize', onResize); } catch (err) { /* noop */ }
      });
    }

    // 首帧立即应用，避免先闪一下默认色
    const initial = refresh(true);

    return {
      refresh: function (force) { return refresh(force !== false); },
      schedule: schedule,
      getState: function () { return state; },
      getInitialState: function () { return initial; },
      dispose: function () {
        disposed = true;
        disposers.forEach(function (fn) {
          try { fn(); } catch (err) { /* noop */ }
        });
        if (timer && global.clearTimeout) global.clearTimeout(timer);
        timer = null;
      }
    };
  }

  BPC.HostPalette = {
    STYLE_ID: STYLE_ID,
    create: create,
    applyTokens: applyTokens,
    derivePalette: derivePalette,
    resolveBaseColor: resolveBaseColor,
    resolveTargetNode: resolveTargetNode,
    parseColor: parseColor,
    rgbToHsl: rgbToHsl,
    hslToRgb: hslToRgb,
    relativeLuminance: relativeLuminance,
    contrastRatio: contrastRatio,
    mix: mix,
    toHex: toHex,
    toRgba: toRgba
  };
})(globalThis);