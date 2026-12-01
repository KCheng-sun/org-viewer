// 全页渲染入口:file:///*.org 与 raw.githubusercontent.com .org 文本页。
// GitHub blob 页入口走 render-github.js(Task 10),不进这里。
(function () {
  'use strict';

  // 测试沙箱/无 DOM 环境:不启动
  if (typeof location === 'undefined' || typeof document === 'undefined') return;

  if (!/\.org$/i.test(location.pathname)) return;

  // Chrome 把 file:///*.org 与 text/plain 呈现为纯文本,原文即 body 文本
  var rawText = document.body.textContent || '';

  // 清空原始 <pre>(否则原文留在页面顶部,渲染结果追加在后)
  document.body.textContent = '';

  function highlight(code, lang) {
    try {
      if (typeof hljs !== 'undefined' && lang && hljs.getLanguage(lang)) {
        return hljs.highlight(code, { language: lang }).value;
      }
    } catch (e) { /* 落到转义兜底 */ }
    return null;
  }

  document.title = '';
  var ctl = orgviewer.mountViewer(document.body, rawText, { highlight: highlight });

  // 标题:文档 #+TITLE,退回文件名
  var converted = orgviewer.convert(rawText, {});
  document.title = converted.title || (location.pathname.split('/').pop() || 'org');

  // 主题:storage 持久化优先,退回系统偏好
  function applyStoredTheme() {
    try {
      chrome.storage.local.get(['theme'], function (res) {
        if (res && res.theme) ctl.setTheme(res.theme);
        else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ctl.setTheme('dark');
      });
    } catch (e) {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ctl.setTheme('dark');
    }
  }
  applyStoredTheme();

  // 主题切换写回 storage(mountViewer 的 toolbar 回调已改 UI,这里补持久化)
  var root = ctl.root;
  new MutationObserver(function () {
    var dark = root.classList.contains('ov-dark');
    try { chrome.storage.local.set({ theme: dark ? 'dark' : 'light' }); } catch (e) { /* 无 storage 环境忽略 */ }
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
})();
