// render-page 回归:挂载 viewer 前必须清空 body,
// 否则 Chrome 原始 <pre> 纯文本留在页面顶部,渲染内容追加在后(用户可见双重内容)。
const test = require('node:test');
const assert = require('node:assert');
const { loadFiles } = require('./helpers/load.js');
const { createElement } = require('./helpers/dom.js');

const RAW = '#+TITLE: T\n\n* H1\nbody text\n';

function pageDoc() {
  // 模拟 Chrome 对 file:///*.org 的呈现:body 里一个装着原文的 pre
  const doc = { createElement: createElement, body: createElement('body') };
  const pre = createElement('pre');
  pre.textContent = RAW;
  doc.body.appendChild(pre);
  return doc;
}

const SANDBOX = (doc) => ({
  document: doc,
  location: { pathname: '/fixtures/sample.org', href: 'file:///fixtures/sample.org' },
  window: { matchMedia: () => ({ matches: false }) },
  MutationObserver: function () { this.observe = () => {}; },
});

test('render-page clears original plain-text body before mounting', () => {
  const doc = pageDoc();
  loadFiles(
    ['vendor/org.js', 'vendor/hljs.min.js', 'src/preprocess.js', 'src/converter.js', 'src/toc.js', 'src/toolbar.js', 'src/render-page.js'],
    SANDBOX(doc)
  );
  assert.equal(doc.body.children.length, 1, 'body must contain only the viewer root');
  assert.equal(doc.body.children[0].className, 'ov-viewer');
  // 原始 pre 已不在 body 顶层;raw 原文仅存在于隐藏的 ov-raw 节点内
  const rawNode = doc.body.children[0].children.find(c => c.className === 'ov-raw');
  assert.equal(rawNode.style.display, 'none');
});
