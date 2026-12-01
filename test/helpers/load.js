// 在 Node 测试里加载浏览器形态的脚本文件(vendor/org.js、src/*.js 等)。
// 同一 vm 上下文按序执行,模拟 manifest content_scripts 的共享全局环境。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');

function loadFiles(files, extraGlobals) {
  const ctx = { console };
  if (extraGlobals) Object.assign(ctx, extraGlobals);
  vm.createContext(ctx);
  for (const f of files) {
    const code = fs.readFileSync(path.join(ROOT, f), 'utf8');
    vm.runInContext(code, ctx, { filename: f });
  }
  return { orgviewer: ctx.orgviewer, Org: ctx.Org, hljs: ctx.hljs, ctx };
}

module.exports = { loadFiles };
