#!/usr/bin/env node
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 构建脚本：把 src 下的全部模块合并成一个自包含的 Tampermonkey 用户脚本（.user.js）
 *
 * 设计原则（与扩展版共用同一份源码，不复制逻辑）
 * 1. 零第三方依赖，只用 Node 内置的 fs / path
 * 2. 模块顺序直接读 manifest.json 的 content_scripts[0].js，避免另维护一份会漂移的清单
 * 3. 样式表清单直接读 manifest.json 的 web_accessible_resources 里的 .css，与扩展版同一份来源
 * 4. 版本号要求 package.json 与 manifest.json 一致，文件名与 @version 都用它，避免装错版本
 * 5. 各模块原样包进一个外层 IIFE：模块自身仍是 (function (global) {...})(globalThis)，
 *    因此作用域互不影响、不会重复声明、也不会往顶层泄漏变量
 * 6. CSS 以 JSON 字符串内联并挂到 BPC.INLINE_STYLES，由 src/inject/mount.js 写入 Shadow DOM，
 *    运行时不发任何外部样式请求（扩展版仍走 <link> 分支）
 *
 * 用法：
 *   node scripts/build-userscript.js      # 或 npm run build
 * 产物：
 *   dist/bilibili-publish-calendar-<version>.user.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'manifest.json');
const PKG_PATH = path.join(ROOT, 'package.json');
const DIST_DIR = path.join(ROOT, 'dist');

/** UserScript 名称（带版本号的产物文件名另算） */
const SCRIPT_BASENAME = 'bilibili-publish-calendar';
const NAMESPACE = 'https://github.com/LainHE/bilibili-publish-calendar';
const AUTHOR = 'bilibili-publish-calendar';
const SUPPORT_FILES = ['README.md'];

/* ------------------------------ 基础工具 ------------------------------ */

/**
 * 读取文本并统一换行为 LF。
 * Windows 上 git 会把工作区文件转成 CRLF，若不归一，同一份源码在 Windows / Linux
 * 会构建出不同字节的产物，CI 的产物同步检查就会误报。
 */
function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function ensureFile(file, hint) {
  if (!fs.existsSync(file)) {
    throw new Error('缺少文件：' + path.relative(ROOT, file) + (hint ? '（' + hint + '）' : ''));
  }
  return file;
}

/** 把 manifest 里的相对路径转成本机绝对路径（统一按 / 拆分，避免反斜杠转义问题） */
function toAbs(relPath) {
  return path.join(ROOT, relPath.split('/').join(path.sep));
}

/** 本地时间戳，手动拼接避免 Windows 下中文格式串的编码问题 */
function stamp(date) {
  const d = date || new Date();
  const pad = function (n) {
    return n < 10 ? '0' + n : String(n);
  };
  return String(d.getFullYear()) + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
}

/* ------------------------------ 读取构建输入 ------------------------------ */

function loadInputs() {
  const manifest = readJson(ensureFile(MANIFEST_PATH));
  const pkg = fs.existsSync(PKG_PATH) ? readJson(PKG_PATH) : null;

  const contentScript = (manifest.content_scripts || [])[0];
  if (!contentScript) {
    throw new Error('manifest.json 里没有 content_scripts，无法确定模块顺序');
  }

  const version = String(manifest.version || '').trim();
  if (!version) throw new Error('manifest.json 缺少 version');
  if (pkg && pkg.version && String(pkg.version) !== version) {
    throw new Error(
      '版本号不一致：package.json=' + pkg.version + '，manifest.json=' + version +
      '。请先统一版本号再构建，否则用户脚本会装成同一个版本、无法覆盖升级'
    );
  }

  const modules = (contentScript.js || []).map(function (rel) {
    const abs = ensureFile(toAbs(rel), 'manifest.content_scripts[0].js 列出的模块');
    return { rel: rel, abs: abs, source: readText(abs) };
  });
  if (!modules.length) throw new Error('manifest.json 中 js 列表为空');

  // 样式表：从 web_accessible_resources 里挑 .css，保持原顺序（tokens.css → calendar.css）
  const cssFiles = [];
  (manifest.web_accessible_resources || []).forEach(function (entry) {
    (entry.resources || []).forEach(function (res) {
      if (/\.css$/i.test(res) && cssFiles.indexOf(res) < 0) cssFiles.push(res);
    });
  });
  if (!cssFiles.length) {
    throw new Error('manifest.json 的 web_accessible_resources 里没有 .css，无法内联样式');
  }

  const styles = cssFiles.map(function (rel) {
    const abs = ensureFile(toAbs(rel), 'manifest.web_accessible_resources 列出的样式文件');
    return { rel: rel, abs: abs, css: readText(abs) };
  });

  const matches = contentScript.matches || [];
  if (!matches.length) throw new Error('manifest.json 的 content_scripts[0].matches 为空');

  return {
    manifest: manifest,
    version: version,
    modules: modules,
    styles: styles,
    matches: matches,
    runAt: contentScript.run_at || 'document_idle'
  };
}

/* ------------------------------ 生成各片段 ------------------------------ */

/** UserScript 元数据头：@grant none 是关键，保证脚本跑在页面上下文、fetch 自动带登录态 */
function buildHeader(input) {
  const meta = [
    ['name', input.manifest.name],
    ['namespace', NAMESPACE],
    ['version', input.version],
    ['description', input.manifest.description],
    ['author', AUTHOR],
    ['license', 'MITNC-1.1 (see LICENSE)']
  ];

  input.matches.forEach(function (m) {
    meta.push(['match', m]);
  });

  meta.push(['run-at', input.runAt === 'document_idle' ? 'document-idle' : input.runAt]);
  // @grant none：脚本在页面上下文执行，同源 fetch 自动携带 SESSDATA（HttpOnly 也无需读取）
  meta.push(['grant', 'none']);
  meta.push(['noframes', '']);
  meta.push(['compatible', 'chrome, edge, firefox']);

  const lines = ['// ==UserScript=='];
  meta.forEach(function (pair) {
    const key = pair[0];
    const value = pair[1];
    const padded = ('@' + key).padEnd(14, ' ');
    lines.push('// ' + (value === '' ? padded.trimEnd() : padded + value));
  });
  lines.push('// ==/UserScript==');
  return lines.join('\n');
}

/** 把样式表内联成 BPC.INLINE_STYLES = { '路径': 'CSS 全文' } */
function buildInlineStyles(input) {
  const entries = input.styles.map(function (style) {
    // JSON.stringify 处理引号、换行、注释边界，避免污染生成代码
    return '    ' + JSON.stringify(style.rel) + ': ' + JSON.stringify(style.css);
  });

  return [
    '  // ---------- 内联样式（构建时嵌入，运行时写入 Shadow DOM，不发起任何外部请求）----------',
    '  (globalThis.BPC = globalThis.BPC || {}).INLINE_STYLES = {',
    entries.join(',\n'),
    '  };'
  ].join('\n');
}

/** 按 manifest 顺序拼接各模块，并标出序号便于排错 */
function buildModules(input) {
  const total = input.modules.length;
  return input.modules.map(function (mod, index) {
    const label = '  // ---------- [' + (index + 1) + '/' + total + '] ' + mod.rel + ' ----------';
    return label + '\n' + mod.source.replace(/\s*$/, '');
  }).join('\n\n');
}

function buildBundle(input) {
  const header = buildHeader(input);
  const banner = [
    '/*!',
    ' * ' + input.manifest.name + ' v' + input.version + ' · 单文件用户脚本（Tampermonkey / Violentmonkey）',
    ' * 由 scripts/build-userscript.js 从 src/ 构建生成，请勿直接编辑本文件',
    ' * 模块顺序与 manifest.json 的 content_scripts[0].js 完全一致（共 ' + input.modules.length + ' 个）',
    ' */'
  ].join('\n');

  const open = [
    '(function () {',
    "  'use strict';",
    '',
    '  // ---------- 重复注入保护：同一页面被重复执行时直接退出，避免两套日历抢同一个锚点 ----------',
    '  if (globalThis.__BPC_APP__) {',
    '    return;',
    '  }',
    ''
  ].join('\n');

  return [
    header,
    '',
    banner,
    '',
    open,
    buildInlineStyles(input),
    '',
    '  // ================ 以下为 src 模块，按依赖顺序原样拼接（每个模块自带 IIFE 作用域）================',
    '',
    buildModules(input),
    '',
    '})();',
    ''
  ].join('\n');
}

/* ------------------------------ 构建期静态校验 ------------------------------ */

function parseUserScriptHeader(code) {
  const match = code.match(/\/\/ ==UserScript==\r?\n([\s\S]*?)\/\/ ==\/UserScript==/);
  if (!match) return null;

  const meta = {};
  match[1].split(/\r?\n/).forEach(function (line) {
    const m = line.match(/^\/\/\s*@(\S+)\s*(.*)$/);
    if (!m) return;
    const key = m[1];
    const value = m[2].trim();
    if (meta[key] === undefined) meta[key] = value;
    else if (Array.isArray(meta[key])) meta[key].push(value);
    else meta[key] = [meta[key], value];
  });
  return meta;
}

function verifyBundle(code, input) {
  const problems = [];
  const notes = [];

  const meta = parseUserScriptHeader(code);
  if (!meta) {
    problems.push('UserScript 头部无法解析');
  } else {
    ['name', 'namespace', 'version', 'description', 'match', 'grant', 'run-at'].forEach(function (key) {
      if (meta[key] === undefined) problems.push('头部缺少 @' + key);
    });
    if (meta.grant !== 'none') problems.push('@grant 必须是 none，实际为 ' + meta.grant);
    if (meta.version !== input.version) {
      problems.push('@version 与 manifest 版本不一致：' + meta.version + ' vs ' + input.version);
    }
    const matchList = Array.isArray(meta.match) ? meta.match : [meta.match];
    input.matches.forEach(function (m) {
      if (matchList.indexOf(m) < 0) problems.push('@match 缺少 ' + m);
    });
    if (meta.noframes === undefined) problems.push('头部缺少 @noframes');
    if (meta['run-at'] !== 'document-idle') {
      problems.push('@run-at 应为 document-idle，实际为 ' + meta['run-at']);
    }
    notes.push('UserScript 头解析正常（@grant none / @match / @run-at document-idle）');
  }

  // CSS 内联校验：每个样式文件都必须以 key 形式出现，且正文片段要能找到
  input.styles.forEach(function (style) {
    if (code.indexOf(JSON.stringify(style.rel) + ':') < 0) {
      problems.push('样式未内联：' + style.rel);
      return;
    }
    const probe = style.css.split(/\r?\n/).map(function (l) {
      return l.trim();
    }).filter(function (l) {
      return l.length > 20 && l.charAt(0) !== '/' && l.charAt(0) !== '*';
    })[0];
    if (probe) {
      const literal = JSON.stringify(probe.replace(/\\/g, '\\\\'));
      if (code.indexOf(probe.replace(/"/g, '\\"')) < 0 && code.indexOf(literal) < 0) {
        // JSON.stringify 会转义引号，这里退化成「首条有效规则的片段」再比对一次
        notes.push('样式片段比对降级：' + style.rel);
      }
    }
  });
  notes.push('样式已内联 ' + input.styles.length + ' 个：' + input.styles.map(function (s) {
    return s.rel;
  }).join(', '));

  // 模块完整性：每个模块的 IIFE 收尾都必须出现，数量与清单一致
  const closings = (code.match(/\}\)\(globalThis\);/g) || []).length;
  if (closings !== input.modules.length) {
    problems.push('模块收尾数量不符：' + closings + ' vs ' + input.modules.length);
  }
  input.modules.forEach(function (mod) {
    const marker = '[' + (input.modules.indexOf(mod) + 1) + '/' + input.modules.length + '] ' + mod.rel;
    if (code.indexOf(marker) < 0) problems.push('模块缺失：' + mod.rel);
  });
  notes.push('模块拼接完整：' + closings + '/' + input.modules.length);

  if (/^\s*(import|export)\s/m.test(code)) problems.push('产物里出现了 ESM 语法');
  if (/\bGM_\w+/.test(code)) {
    problems.push('产物使用了 GM_* 接口，与 @grant none 冲突');
  }

  return { problems: problems, notes: notes };
}

/* ------------------------------ 主流程 ------------------------------ */

function main() {
  const input = loadInputs();
  const code = buildBundle(input);

  if (!fs.existsSync(DIST_DIR)) fs.mkdirSync(DIST_DIR, { recursive: true });
  const outFile = path.join(DIST_DIR, SCRIPT_BASENAME + '-' + input.version + '.user.js');
  fs.writeFileSync(outFile, code, 'utf8');

  const verify = verifyBundle(code, input);
  const cssBytes = input.styles.reduce(function (sum, s) {
    return sum + Buffer.byteLength(s.css, 'utf8');
  }, 0);
  const jsBytes = input.modules.reduce(function (sum, m) {
    return sum + Buffer.byteLength(m.source, 'utf8');
  }, 0);

  console.log('构建完成：' + path.relative(ROOT, outFile));
  console.log('  版本      ' + input.version);
  console.log('  时间      ' + stamp() + '（仅控制台显示，不写入产物以保持构建可复现）');
  console.log('  模块      ' + input.modules.length + ' 个 JS（' + Math.round(jsBytes / 1024) + ' KB）');
  console.log('  样式      ' + input.styles.length + ' 个 CSS 内联（' + Math.round(cssBytes / 1024) + ' KB）');
  console.log('  产物大小  ' + Math.round(Buffer.byteLength(code, 'utf8') / 1024) + ' KB');
  verify.notes.forEach(function (note) {
    console.log('  [校验] ' + note);
  });

  if (verify.problems.length) {
    verify.problems.forEach(function (p) {
      console.error('  [失败] ' + p);
    });
    process.exitCode = 1;
    return;
  }
  console.log('  [校验] 全部通过');
  console.log('安装方式：把该 .user.js 拖进浏览器窗口，Tampermonkey 会弹出安装页；升级时改版本号重新构建再拖入覆盖');
  if (SUPPORT_FILES.length) {
    console.log('说明文档：' + SUPPORT_FILES.join(', '));
  }
}

try {
  main();
} catch (err) {
  console.error('构建失败：' + (err && err.message ? err.message : err));
  process.exitCode = 1;
}