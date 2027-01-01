#!/usr/bin/env node
// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/**
 * 构建与仓库一致性校验
 *
 * 用途：本地 `npm run verify`，以及 CI 中构建后校验产物。
 * 零依赖，只用 Node 内置模块。
 *
 * 校验项：
 *  1. package.json 与 manifest.json 版本一致
 *  2. manifest 声明的 JS 与磁盘文件一一对应，且顺序合法（app.js 在最后）
 *  3. web_accessible_resources 声明的 CSS 与磁盘一致
 *  4. dist 产物存在，UserScript 头部字段齐全
 *  5. 产物包含全部源码模块
 *  6. 传入 --tag vX.Y.Z 时，校验 tag 与版本号匹配
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const errors = [];
const warnings = [];

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

function check(cond, msg) {
  if (!cond) errors.push(msg);
}

// ── 1. 版本一致性 ──
const pkg = JSON.parse(read('package.json'));
const man = JSON.parse(read('manifest.json'));
check(pkg.version === man.version, `版本不一致：package.json=${pkg.version} manifest.json=${man.version}`);

// ── 2. content_scripts 的 JS 列表 ──
const script = (man.content_scripts || [])[0] || {};
const jsList = script.js || [];
check(jsList.length > 0, 'manifest.content_scripts[0].js 为空');

const onDisk = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name);
    const st = fs.statSync(fp);
    if (st.isDirectory()) walk(fp);
    else if (name.endsWith('.js')) onDisk.push(path.relative(ROOT, fp).split(path.sep).join('/'));
  }
})(path.join(ROOT, 'src'));

for (const p of jsList) check(exists(p), `manifest 声明但磁盘缺失：${p}`);
for (const p of onDisk) check(jsList.includes(p), `磁盘存在但 manifest 未声明：${p}`);
check(jsList[jsList.length - 1] === 'src/app.js', '加载顺序异常：src/app.js 必须是最后一个模块');

const idxPalette = jsList.indexOf('src/theme/host-palette.js');
const idxMount = jsList.indexOf('src/inject/mount.js');
if (idxPalette !== -1 && idxMount !== -1) {
  check(idxPalette < idxMount, '加载顺序异常：host-palette.js 必须在 mount.js 之前');
}

// ── 3. 样式清单 ──
const cssDeclared = [];
for (const entry of man.web_accessible_resources || []) {
  for (const r of entry.resources || []) {
    if (r.endsWith('.css')) cssDeclared.push(r);
  }
}
const cssOnDisk = fs.readdirSync(path.join(ROOT, 'src', 'styles'))
  .filter((f) => f.endsWith('.css'))
  .map((f) => 'src/styles/' + f);
for (const p of cssDeclared) check(exists(p), `流程声明的 CSS 不存在：${p}`);
for (const p of cssOnDisk) check(cssDeclared.includes(p), `CSS 未在 web_accessible_resources 中声明：${p}`);

// ── 4. 产物检查 ──
const distName = `bilibili-publish-calendar-${pkg.version}.user.js`;
const distRel = path.posix.join('dist', distName);
if (!exists(distRel)) {
  errors.push(`产物不存在：${distRel}（先执行 npm run build）`);
} else {
  const out = read(distRel);
  const headerBlock = out.split('\n').slice(0, 30).join('\n');

  const required = ['@name', '@namespace', '@version', '@match', '@run-at', '@grant'];
  for (const key of required) {
    check(headerBlock.includes('// ' + key), `产物头部缺少字段：${key}`);
  }
  check(/@grant\s+none/.test(headerBlock), '@grant 必须为 none，否则同源 fetch 无法携带登录态');
  check(headerBlock.includes('@version      ' + pkg.version), `产物 @version 与 package.json 不一致（应为 ${pkg.version}）`);
  check(
    headerBlock.includes('member.bilibili.com/platform/upload-manager/article'),
    '产物 @match 未覆盖创作中心上传管理页'
  );

  // ── 5. 模块完整性 ──
  for (const p of jsList) {
    const marker = path.basename(p);
    check(out.includes(marker) || out.includes(p), `产物疑似缺少模块：${p}`);
  }
  for (const p of cssDeclared) {
    const css = read(p);
    const fingerprint = css.split('\n').filter((l) => l.trim() && !l.trim().startsWith('/*') && !l.trim().startsWith('*')).slice(0, 1)[0];
    if (fingerprint) {
      check(out.includes(fingerprint.trim()), `产物疑似未内联样式：${p}`);
    }
  }
  check(out.includes('SPDX-License-Identifier'), '产物缺少 SPDX 标识');
}

// ── 6. tag 匹配（CI 发布时传入） ──
const tagArg = process.argv.find((a) => a.startsWith('--tag='));
if (tagArg) {
  const tag = tagArg.slice('--tag='.length).replace(/^v/, '');
  check(tag === pkg.version, `tag 与版本不匹配：tag=${tag} package.json=${pkg.version}`);
}

// ── 输出 ──
if (warnings.length) {
  console.log('警告：');
  for (const w of warnings) console.log('  ! ' + w);
}

if (errors.length) {
  console.error(`校验失败，共 ${errors.length} 项：`);
  for (const e of errors) console.error('  x ' + e);
  process.exit(1);
}

console.log('校验通过');
console.log(`  版本        ${pkg.version}`);
console.log(`  JS 模块     ${jsList.length} 个，顺序合法`);
console.log(`  CSS         ${cssDeclared.length} 个，已声明且已内联`);
console.log(`  产物        ${distRel}`);
