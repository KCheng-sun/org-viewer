const test = require('node:test');
const assert = require('node:assert');
const { loadFiles } = require('./helpers/load.js');

const { orgviewer } = loadFiles(['vendor/org.js', 'src/preprocess.js', 'src/converter.js']);
const convert = orgviewer.convert;

test('first paragraph is not dropped (org.js bug workaround)', () => {
  const r = convert('para one\n\npara two\n');
  assert.ok(r.html.includes('para one') && r.html.includes('para two'));
});

test('heading split: todo, priority, tags, numbering, fold', () => {
  const r = convert('* TODO [#A] Ship it :work:\n** DONE Done thing\n');
  assert.match(r.html, /<span class="ov-todo">TODO<\/span>/);
  assert.match(r.html, /<span class="ov-pri ov-pri-A">\[#A\]<\/span>/);
  assert.match(r.html, /<span class="ov-tags">:work:<\/span>/);
  assert.match(r.html, /<span class="ov-done">DONE<\/span>/);
  assert.match(r.html, /id="sec-1"/);
  assert.match(r.html, /id="sec-1\.1"/);
  assert.match(r.html, /<details[^>]*class="ov-section[^"]*"/);
  assert.equal(r.toc.length, 2);
  assert.equal(r.toc[0].id, 'sec-1');
  assert.equal(r.toc[0].text, 'TODO [#A] Ship it');
});

test('custom todo keywords via #+TODO', () => {
  const r = convert('#+TODO: WAIT | CANCELLED\n* WAIT Something\n* CANCELLED Nope\n');
  assert.match(r.html, /<span class="ov-todo">WAIT<\/span>/);
  assert.match(r.html, /<span class="ov-done">CANCELLED<\/span>/);
});

test('title extracted from #+TITLE', () => {
  const r = convert('#+TITLE: My Doc\nbody\n');
  assert.equal(r.title, 'My Doc');
});

test('empty and garbage input do not throw', () => {
  assert.deepEqual(convert(''), { html: '', title: null, toc: [] });
  assert.ok(convert('random @#$ <b>text</b>').html.includes('random'));
  assert.ok(!convert('x <script>y</script>').html.includes('<script>'));
});

test('single line document renders', () => {
  const r = convert('just one line of *text*');
  assert.ok(r.html.includes('just one line of'));
});

// ---- Task 4: 行内强调 + 链接/图片 + 注入防护 ----

test('emphasis marks render', () => {
  const r = convert('a *b* /c/ =d= ~e~ +f+ _g_ h^i^');
  ['<strong>b</strong>', '<em>c</em>', '<code>d</code>', '<del>f</del>', '<u>g</u>']
    .forEach(s => assert.ok(r.html.includes(s), s));
});

test('script injection escaped everywhere', () => {
  const r = convert('* <script>x</script>\n\n<img src=x onerror=alert(1)>\n');
  assert.ok(!r.html.includes('<script>'));
  assert.ok(!/<img src=x/.test(r.html));
});

test('links: with desc, bare, image, javascript', () => {
  const r = convert('[[https://example.com][a link]] [[https://example.com]] [[https://x.io/a.png]] [[javascript:alert(1)]]\n');
  assert.match(r.html, /<a href="https:\/\/example\.com"[^>]*>a link<\/a>/);
  assert.match(r.html, /<a href="https:\/\/example\.com"[^>]*>https:\/\/example\.com<\/a>/);
  assert.match(r.html, /<img src="https:\/\/x\.io\/a\.png"/);
  assert.ok(!r.html.includes('href="javascript:'));
  assert.ok(r.html.includes('alert(1)'));
});

// ---- Task 5: 列表 + checkbox + 定义列表 ----

test('unordered and ordered lists', () => {
  const r = convert('- a\n- b\n\n1. one\n2. two\n');
  assert.match(r.html, /<ul><li>a<\/li><li>b<\/li><\/ul>/);
  assert.match(r.html, /<ol><li>one<\/li><li>two<\/li><\/ol>/);
});

test('checkbox states', () => {
  const r = convert('- [ ] open\n- [x] closed\n');
  assert.match(r.html, /<input type="checkbox" disabled>/);
  assert.match(r.html, /<input type="checkbox" checked disabled>/);
});

test('nested list inside list item', () => {
  const r = convert('- parent\n  - child\n');
  assert.match(r.html, /<li>parent<ul><li>child<\/li><\/ul><\/li>/);
});

test('definition list', () => {
  const r = convert('- term :: the definition\n');
  assert.match(r.html, /<dl><dt>term<\/dt><dd>the definition<\/dd><\/dl>/);
});

test('nested ordered list inside unordered is not split by sentinel', () => {
  const r = convert('- parent\n  1. first\n  2. second\n- next\n');
  assert.ok(!r.html.includes('OV_BRK'));
  assert.match(r.html, /<ul><li>parent<ol><li>first<\/li><li>second<\/li><\/ol><\/li><li>next<\/li><\/ul>/);
});

// ---- Task 6: 表格 ----

test('table with header and alignment', () => {
  const r = convert('| Name | Age |\n|<r>---+<l>---|\n| Tom | 12 |\n');
  assert.match(r.html, /<thead><tr><th[^>]*>Name<\/th><th[^>]*>Age<\/th><\/tr><\/thead>/);
  assert.match(r.html, /<td class="ov-align-right">Tom<\/td>/);
  assert.match(r.html, /<td class="ov-align-left">12<\/td>/);
  assert.ok(!r.html.includes('---'));
});

test('table without separator has no thead', () => {
  const r = convert('| a | b |\n| 1 | 2 |\n');
  assert.ok(!r.html.includes('<thead>'));
});

test('cell text is trimmed and inline formatted', () => {
  const r = convert('| x | *y* |\n| 1 | 2 |\n');
  assert.match(r.html, /<td><strong>y<\/strong><\/td>/);
});

// ---- Task 7: 块 + 时间戳/DEADLINE + 文档头 ----

test('src block escaped without highlight fn', () => {
  const r = convert('#+BEGIN_SRC js\nvar a = "<x>";\n#+END_SRC\n');
  assert.match(r.html, /<pre class="ov-src"><code class="language-js">/);
  assert.ok(r.html.includes('&lt;x&gt;'));
});

test('src block uses injected highlight fn', () => {
  const r = convert('#+BEGIN_SRC js\nok\n#+END_SRC\n', { highlight: (c, l) => `<b>${l}</b>` });
  assert.match(r.html, /<pre class="ov-src"><code class="language-js"><b>js<\/b><\/code><\/pre>/);
});

test('example block: raw, no inline formatting', () => {
  const r = convert('#+BEGIN_EXAMPLE\n*not bold*\n#+END_EXAMPLE\n');
  assert.ok(!r.html.includes('<strong>'));
  assert.ok(r.html.includes('*not bold*'));
});

test('quote/center/verse blocks', () => {
  const r = convert('#+BEGIN_QUOTE\nq\n#+END_QUOTE\n#+BEGIN_CENTER\nc\n#+END_CENTER\n#+BEGIN_VERSE\nv\n#+END_VERSE\n');
  assert.match(r.html, /<blockquote>[\s\S]*q[\s\S]*<\/blockquote>/);
  assert.match(r.html, /<div class="ov-center">/);
  assert.match(r.html, /<div class="ov-verse">/);
});

test('deadline, scheduled and timestamps styled', () => {
  const r = convert('* T\nDEADLINE: <2026-12-24 Thu>\nSCHEDULED: [2026-12-01 Tue]\n');
  assert.match(r.html, /<p class="ov-deadline">[\s\S]*<span class="ov-ts">/);
  assert.match(r.html, /<p class="ov-scheduled">/);
});

test('doc header block', () => {
  const r = convert('#+TITLE: T\n#+AUTHOR: A\n#+DATE: 2026-12-01\n#+EMAIL: e@x.io\nbody\n');
  assert.match(r.html, /<header class="ov-doc-header">/);
  ['T', 'A', '2026-12-01', 'e@x.io'].forEach(s => assert.ok(r.html.includes(s)));
  assert.equal(r.title, 'T');
});

test('data: URI images render as img', () => {
  const r = convert('[[data:image/svg+xml;base64,PHN2Zz48L3N2Zz4]]\n');
  assert.match(r.html, /<img src="data:image\/svg\+xml;base64,PHN2Zz48L3N2Zz4"( alt="[^"]*")? class="ov-img">/);
});

test('deadline/scheduled word wrapped for styling', () => {
  const r = convert('* T\nDEADLINE: <2026-12-24 Thu>\nSCHEDULED: [2026-12-01 Tue]\n');
  assert.match(r.html, /<span class="ov-deadline-word">DEADLINE:<\/span>/);
  assert.match(r.html, /<span class="ov-scheduled-word">SCHEDULED:<\/span>/);
});

test('image without description has no redundant alt', () => {
  const r = convert('[[https://x.io/a.png]]\n');
  assert.match(r.html, /<img src="https:\/\/x\.io\/a\.png" class="ov-img">/); // alt 缺省
  const r2 = convert('[[https://x.io/a.png][logo]]\n');
  assert.match(r2.html, /alt="logo"/); // 有描述时保留
});

test('same-indent mixed nested lists reattach under parent item', () => {
  const r = convert('- [x] parent\n  - child u\n  1. one\n  2. two\n');
  assert.ok(!r.html.includes('OV_BRK'));
  assert.match(r.html, /<ul><li class="ov-item ov-checked"><input[^>]*> ?parent<ul><li>child u<\/li><\/ul><ol><li>one<\/li><li>two<\/li><\/ol><\/li><\/ul>/);
});

test('top-level mixed lists stay siblings', () => {
  const r = convert('- a\n- b\n\n1. one\n2. two\n');
  assert.match(r.html, /<\/ul><ol><li>one<\/li><li>two<\/li><\/ol>/);
});
