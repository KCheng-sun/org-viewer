const test = require('node:test');
const assert = require('node:assert');
const { loadFiles } = require('./helpers/load.js');
const { createDocument } = require('./helpers/dom.js');

// toolbar.js 含 createToolbar + mountViewer(viewer 组装层)
const FILES = ['vendor/org.js', 'src/preprocess.js', 'src/converter.js', 'src/toc.js', 'src/toolbar.js'];

function fresh() {
  const doc = createDocument();
  const { orgviewer } = loadFiles(FILES, { document: doc });
  return { doc, orgviewer };
}

const SRC = '#+TITLE: Demo\n* TODO Write docs [#A]\nSome *bold* text.\n';

test('createToolbar builds three buttons with callbacks', () => {
  const { orgviewer } = fresh();
  const calls = [];
  const bar = orgviewer.createToolbar({
    view: 'rendered', theme: 'light',
    onToggleView: () => calls.push('view'),
    onToggleTheme: () => calls.push('theme'),
    onToggleToc: () => calls.push('toc'),
  });
  assert.equal(bar.children.length, 3);
  bar.children[0].listeners.click[0]();
  bar.children[1].listeners.click[0]();
  bar.children[2].listeners.click[0]();
  assert.deepEqual(calls, ['view', 'theme', 'toc']);
});

test('mountViewer assembles toolbar, toc panel and rendered content', () => {
  const { doc, orgviewer } = fresh();
  const ctl = orgviewer.mountViewer(doc.body, SRC, {});
  const root = doc.body.children[0];
  assert.equal(root.className, 'ov-viewer');
  const html = root.children.map(c => c.className).join(',');
  assert.match(html, /ov-toolbar/);
  assert.match(html, /ov-toc-panel/);
  const main = root.children.find(c => c.className === 'ov-content');
  assert.match(main.innerHTML, /<strong>bold<\/strong>/);
  assert.ok(ctl.setView && ctl.setTheme && ctl.toggleToc);
});

test('setView switches between rendered and raw without destroying nodes', () => {
  const { doc, orgviewer } = fresh();
  const ctl = orgviewer.mountViewer(doc.body, SRC, {});
  const root = doc.body.children[0];
  const main = root.children.find(c => c.className === 'ov-content');
  const raw = root.children.find(c => c.className === 'ov-raw');
  ctl.setView('raw');
  assert.equal(main.style.display, 'none');
  assert.equal(raw.style.display, '');
  assert.match(raw.innerHTML, /Some \*bold\* text\./); // 原文未转换
  ctl.setView('rendered');
  assert.equal(main.style.display, '');
  assert.equal(raw.style.display, 'none');
  assert.match(main.innerHTML, /<strong>bold<\/strong>/); // 渲染节点仍活着
});

test('setTheme toggles ov-dark on root', () => {
  const { doc, orgviewer } = fresh();
  const ctl = orgviewer.mountViewer(doc.body, SRC, {});
  const root = doc.body.children[0];
  ctl.setTheme('dark');
  assert.ok(root.classList.contains('ov-dark'));
  ctl.setTheme('light');
  assert.ok(!root.classList.contains('ov-dark'));
});

test('toc omitted when document has no headings', () => {
  const { doc, orgviewer } = fresh();
  orgviewer.mountViewer(doc.body, 'just a paragraph\n', {});
  const root = doc.body.children[0];
  const panel = root.children.find(c => /ov-toc-panel/.test(c.className));
  assert.ok(!panel || panel.hidden);
});
