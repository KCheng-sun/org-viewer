const test = require('node:test');
const assert = require('node:assert');
const { loadFiles } = require('./helpers/load.js');

const { orgviewer } = loadFiles(['vendor/org.js', 'src/preprocess.js', 'src/converter.js', 'src/toc.js', 'src/toolbar.js', 'src/render-github.js']);
const g = orgviewer._github; // 测试暴露的内部纯函数

test('blob path guard', () => {
  assert.ok(g.isBlobPath('/user/repo/blob/main/README.org'));
  assert.ok(g.isBlobPath('/orgs/worg/blob/dev/ORG-NEWS.org'));
  assert.ok(!g.isBlobPath('/user/repo/raw/main/README.org'));
  assert.ok(!g.isBlobPath('/user/repo/blob/main/README.md'));
  assert.ok(!g.isBlobPath('/user/repo/tree/main/README.org'));
  assert.ok(!g.isBlobPath('/user/repo'));
});

test('blob → raw URL conversion', () => {
  assert.equal(g.toRawUrl('https://github.com/u/r/blob/main/a.org'), 'https://github.com/u/r/raw/main/a.org');
});

test('extractRawLines reads blob payload', () => {
  const ok = { querySelector: (s) => s === 'script[data-target="react-app.embeddedData"]'
    ? { textContent: JSON.stringify({ blob: { rawLines: ['line one', 'line two'] } }) }
    : null };
  assert.equal(g.extractRawLines(ok), 'line one\nline two');
});

test('extractRawLines degrades on every failure shape', () => {
  assert.equal(g.extractRawLines({ querySelector: () => null }), null); // 无 payload 节点
  assert.equal(g.extractRawLines({ querySelector: () => ({ textContent: 'not json{' }) }), null); // 非 JSON
  assert.equal(g.extractRawLines({ querySelector: () => ({ textContent: JSON.stringify({ blob: {} }) }) }), null); // 字段缺失
  assert.equal(g.extractRawLines({ querySelector: () => ({ textContent: JSON.stringify({ blob: { rawLines: [] } }) }) }), null); // 空行数组
  assert.equal(g.extractRawLines({ querySelector: () => { throw new Error('boom'); } }), null); // 查询抛异常
});
