// 终检:manifest 引用的每个文件都存在;两个 content_scripts 条目各自按序
// 加载无冲突;orgviewer 对外接口齐全;sample.org 端到端渲染。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadFiles } = require('./helpers/load.js');
const { createElement } = require('./helpers/dom.js');

const ROOT = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

function createDoc() {
  return { createElement: createElement, body: createElement('body') };
}

test('manifest references only existing files', () => {
  for (const cs of manifest.content_scripts) {
    for (const f of [...cs.js, ...cs.css]) {
      assert.ok(fs.existsSync(path.join(ROOT, f)), `missing: ${f}`);
    }
  }
  assert.ok(fs.existsSync(path.join(ROOT, manifest.action.default_popup)), 'popup missing');
});

test('entry 1 (file:// + raw): interfaces complete, ordered load clean', () => {
  const cs = manifest.content_scripts.find(c => c.matches.includes('file:///*'));
  const { orgviewer } = loadFiles(cs.js, { document: createDoc() });
  assert.equal(typeof orgviewer.preprocess, 'function');
  assert.equal(typeof orgviewer.convert, 'function');
  assert.equal(typeof orgviewer.renderTocHtml, 'function');
  assert.equal(typeof orgviewer.mountViewer, 'function');
});

test('entry 2 (github): interfaces complete, ordered load clean', () => {
  const cs = manifest.content_scripts.find(c => c.matches.includes('https://github.com/*'));
  const { orgviewer } = loadFiles(cs.js, { document: createDoc() });
  assert.equal(typeof orgviewer.mountViewer, 'function');
  assert.equal(typeof orgviewer._github, 'object');
});

test('end-to-end: sample.org through the full pipeline', () => {
  const doc = createDoc();
  const cs = manifest.content_scripts.find(c => c.matches.includes('file:///*'));
  const { orgviewer } = loadFiles(cs.js, { document: doc });
  const src = fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'sample.org'), 'utf8');
  const ctl = orgviewer.mountViewer(doc.body, src, {});
  const root = doc.body.children[0];
  assert.equal(root.className, 'ov-viewer');
  assert.match(root.children.find(c => c.className === 'ov-content').innerHTML, /ov-todo/);
  assert.equal(ctl.view, 'rendered');
});
