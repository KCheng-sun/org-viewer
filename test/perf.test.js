const test = require('node:test');
const assert = require('node:assert');
const { loadFiles } = require('./helpers/load.js');

const { orgviewer } = loadFiles(['vendor/org.js', 'src/preprocess.js', 'src/converter.js', 'src/toc.js']);
const convert = orgviewer.convert;
const renderTocHtml = orgviewer.renderTocHtml;

test('renderTocHtml structure', () => {
  const html = renderTocHtml([
    { id: 'sec-1', number: '1', text: 'Intro', level: 1 },
    { id: 'sec-1.1', number: '1.1', text: 'Sub', level: 2 },
  ]);
  assert.match(html, /<nav class="ov-toc">/);
  assert.match(html, /<a href="#sec-1"><span class="ov-toc-num">1<\/span> Intro<\/a>/);
  assert.match(html, /data-level="2"/);
});

test('toc entries escape text', () => {
  const html = renderTocHtml([{ id: 'sec-1', number: '1', text: '<script>x</script>', level: 1 }]);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

// 生成 3000+ 行文档:180 节,每节 1 表格(5 行)+ 10 段落
function buildBigDoc() {
  const parts = ['#+TITLE: Big Doc\n'];
  for (let h = 1; h <= 180; h++) {
    parts.push(`* Section ${h} heading\n`);
    parts.push('DEADLINE: <2026-12-24 Thu>\n');
    parts.push('| a | b | c |\n|---+---+---|\n');
    for (let row = 1; row <= 4; row++) parts.push(`| ${row} | ${row * 2} | x${row} |\n`);
    for (let p = 1; p <= 10; p++) {
      parts.push(`Paragraph ${p} with *emphasis* and [[https://example.com/x][a link]] and text.\n`);
    }
  }
  return parts.join('');
}

test('3000-line document converts fast', () => {
  const big = buildBigDoc();
  const lineCount = big.split('\n').length;
  assert.ok(lineCount >= 3000, `doc too small: ${lineCount} lines`);
  const t0 = Date.now();
  const r = convert(big);
  const ms = Date.now() - t0;
  console.log('3000-line convert:', ms, 'ms'); // spec 目标 100ms
  assert.ok(ms < 250, `too slow: ${ms}ms`);
  assert.ok(r.toc.length >= 180);
});
