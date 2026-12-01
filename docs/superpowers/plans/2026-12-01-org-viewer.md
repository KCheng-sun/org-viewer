# Org Viewer 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chrome MV3 扩展,把 org-mode 文档渲染为 org-html-export 级别的 HTML,覆盖 file:// 本地文件、raw URL、GitHub blob 三个入口。

**Architecture:** 内容脚本两路入口(全页渲染 / GitHub 面板注入),共享一个纯函数转换核心(vendored org.js 解析 + 自写 AST→HTML 转换器)。转换核心在 Node 下用 `node --test` 做 TDD,浏览器层用固定 fixture 人工核对。

**Tech Stack:** 原生 JS(无构建步骤,传统 script + `var` 全局共享)、vendored org.js 0.2.0(57KB 单文件)、vendored highlight.js 11.11.1(127KB 单文件)、MV3。

**Spec:** `docs/superpowers/specs/2026-12-01-org-viewer-design.md`

## Global Constraints(摘自 spec,所有任务隐含遵守)

- Manifest V3;**无构建步骤**;不引入任何 npm 运行时依赖(测试只用 Node 内置模块)
- **零远程代码、零网络请求**(vendored 资源全部入库;hljs 仅在 vendoring 时用 curl 下载一次)
- 扩展名 **Org Viewer**,version 0.1.0
- 原文视图一键可达,渲染↔原文切换无损(原文始终缓存在内存)
- 只对 org 形态内容激活(URL 以 `.org` 结尾等规则)
- 性能:3000 行文档转换 <100ms(测试断言放宽到 250ms 留 CI 余量,并在日志输出实际值)
- 测试命令统一 `node --test test/`(Node ≥ 20;当前环境 v26.5.1)
- 所有用户可见文案用英文(UI 面向国际用户);代码注释可中文

## Review Focus(spec 隐含但无任务测试时最可能咬人的输入,各测试已钉入所属任务)

1. **CRLF 行尾**(Windows 保存的 org 文件)→ 必须先归一化再解析,否则 org.js 全部解析失败 — 测试钉入 Task 2
2. **HTML/脚本注入**(org 文本含 `<script>`、属性引号)→ 转换器输出必须全部转义 — 测试钉入 Task 4
3. **`javascript:` 等危险协议链接** → 不输出 href,降级为纯文本 — 测试钉入 Task 4
4. **空输入/乱码输入** → 不抛异常,返回空结果或纯文本段落 — 测试钉入 Task 3
5. **巨文档性能**(3000+ 行)→ 转换 <100ms — 测试钉入 Task 8

## 已验证的 org.js 事实(2026-12-01 实测,实现者不必重探)

**加载**:npm 包 `org` 的 `lib/org.js` 是 CommonJS loader,**根目录 `org.js` 才是浏览器 bundle**:单文件 57KB,`var Org = (function(){...})()` 形式,`<script>` 加载后全局 `Org` 可用,内置 `typeof exports` 守卫。Node 测试用 `vm` 沙箱加载(见 Task 1 的 helper)。

**AST 节点类型**(全部实测):
- `header{level, children:[inlineContainer]}` — 标题文本是**原始字符串**(如 `"TODO [#A] Head :tag:"`),转换层正则拆分
- `paragraph{children:[inlineContainer]}` 与裸 `inlineContainer` — 两种都出现,**都要处理**
- 行内:`text{value}` / `bold` / `italic` / `underline` / `strikethrough` / `code` / `verbatim` / `link{src, children:描述}` / `subscript` / `superscript`(children 递归)
- `unorderedList` / `orderedList{children:[listElement]}`;`listElement{children:[inlineContainer, 嵌套 list...]}`;定义列表 `listElement.isDefinitionList === true`(term `::` 分隔)
- `table{children:[tableRow]}`;**分隔行是单 cell 的 tableRow**,cell 文本如 `"<l>---+<r>---"`;分隔行的**前一行是表头**;对齐标记 `<l>` `<r>` `<c>` 按列出现在分隔文本里
- `directive{directiveName, directiveRawValue, children}` — `src`(rawValue=语言,child 为纯 text)/ `example` / `quote` / `center` / `verse`(children 为 paragraph);doc 级关键词行 directiveName 带尾冒号(如 `"title:"`)
- `horizontalRule`
- 空块之间会产生空 `inlineContainer`,跳过

**org.js 的 bug(必须在转换管线处理,已验证修复方式)**:
1. **吞首段**:`parse('p1\n\np2\n')` 丢失 `p1`;前置一行哨兵 `#+OV_PAD`(任何 `#+` 行)即修复,此时首段以裸 `inlineContainer` 出现(后续段是 `paragraph`)。转换器忽略未知 doc 级 directive 即可
2. **单行文档返回 0 节点**:加哨兵行后随 1 修复
3. 表格 cell 文本带尾部空格,需 trim
4. drawer(`:PROPERTIES:`…`:END:`)不被解析,会变普通文本行 → 在 preprocess 阶段从源码剥离

**npm `org` 包与 cdnjs 均可访问**(vendoring 已验证可行)。

## File Structure

```
org-viewer/
  manifest.json              MV3;两个 content_scripts 入口
  vendor/org.js              复制自 npm org 包根目录(浏览器 bundle)
  vendor/hljs.min.js         cdnjs 下载的 11.11.1 单文件
  src/preprocess.js          var orgviewer 全局;preprocess(text)
  src/converter.js           convert(text, opts) — 核心
  src/toc.js                 renderTocHtml(toc)
  src/toolbar.js             createToolbar(spec) — DOM
  src/viewer.css             排版 + 明暗主题 + hljs 配色 + 工具栏/目录/打印样式
  src/render-page.js         全页渲染入口(file:// 与 raw URL)
  src/render-github.js       GitHub blob 页面板
  src/popup.html / popup.js  action 弹窗
  test/helpers/load.js       vm 沙箱加载器(所有 Node 测试共用)
  test/fixtures/*.org        转换器测试输入
  test/smoke.test.js / preprocess.test.js / converter.test.js / perf.test.js
  README.md
  package.json               仅 scripts.test;.gitignore
```

**模块约定**(无构建步骤):每个 `src/*.js` 是传统 script,顶部 `var orgviewer = orgviewer || {};` 然后挂方法;manifest 按依赖顺序罗列文件。Node 侧用 `vm` 加载同一批文件(Task 1 定 helper)。

---

### Task 1: 项目脚手架 + vendoring + 加载 helper

**Files:**
- Create: `package.json`, `.gitignore`, `vendor/org.js`, `vendor/hljs.min.js`, `test/helpers/load.js`, `test/smoke.test.js`

**Interfaces:**
- Produces: `loadFiles(files: string[]) -> { orgviewer: object|undefined, Org: object|undefined, ctx: object }`(test/helpers/load.js,后续所有 Node 测试用);vendored `vendor/org.js`(全局 `Org`)、`vendor/hljs.min.js`(全局 `hljs`)

- [ ] **Step 1: 写失败测试 `test/smoke.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert');
const { loadFiles } = require('./helpers/load.js');

test('vendored org.js parses a heading', () => {
  const { Org } = loadFiles(['vendor/org.js']);
  const doc = new Org.Parser().parse('* hi\n');
  assert.equal(doc.nodes[0].type, 'header');
});

test('vendored hljs.min.js is present and substantial', () => {
  const fs = require('node:fs');
  const size = fs.statSync('vendor/hljs.min.js').size;
  assert.ok(size > 100000, `hljs too small: ${size}`);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/smoke.test.js`
Expected: FAIL(load.js 不存在)

- [ ] **Step 3: 建 vendor 与 helper**

```bash
mkdir -p vendor test/helpers
cp /tmp/orgtest/node_modules/org/org.js vendor/org.js   # 若临时目录已清,用 npm pack org 解包取根 org.js
curl -sL -o vendor/hljs.min.js https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.11.1/highlight.min.js
```

`test/helpers/load.js`:用 `fs.readFileSync` + `vm.createContext` + `vm.runInContext` 依次执行文件列表(工作目录为仓库根,相对路径以 `path.join(__dirname,'../..')` 解析),返回 `{ orgviewer: ctx.orgviewer, Org: ctx.Org, ctx }`。上下文需预置 `console`。`package.json`:`{ "name": "org-viewer", "private": true, "scripts": { "test": "node --test test/" } }`;`.gitignore`:空(无 node_modules)。

- [ ] **Step 4: 运行确认通过**

Run: `node --test test/smoke.test.js`
Expected: PASS(2 个测试)

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: scaffold project, vendor org.js and highlight.js"
```

---

### Task 2: preprocess.js — 归一化、剥 drawer、提关键词

**Files:**
- Create: `src/preprocess.js`
- Test: `test/preprocess.test.js`, `test/fixtures/drawer.org`

**Interfaces:**
- Produces: `orgviewer.preprocess(text: string) -> { text: string, keywords: { [name: string]: string } }`(小写键名;值去首尾空白)

- [ ] **Step 1: 写失败测试**(fixtures/drawer.org 内容含 drawer + 段落)

```js
const { loadFiles } = require('./helpers/load.js');
const { preprocess } = loadFiles(['src/preprocess.js']).orgviewer;

test('CRLF normalized to LF', () => {
  const r = preprocess('a\r\nb\r\n');
  assert.equal(r.text, 'a\nb\n');
});
test('drawer stripped, content kept', () => {
  const r = preprocess(':PROPERTIES:\n:ID: x1\n:END:\nbody\n');
  assert.ok(!r.text.includes('PROPERTIES'));
  assert.ok(r.text.includes('body'));
});
test('colon-starting line that is not a drawer is kept', () => {
  const r = preprocess(':smile: not a drawer\n');
  assert.ok(r.text.includes(':smile:'));  // 无 :END: 配对则原样保留
});
test('keywords extracted and removed', () => {
  const r = preprocess('#+TITLE: My Doc\n#+AUTHOR: A\nbody\n');
  assert.equal(r.keywords.title, 'My Doc');
  assert.equal(r.keywords.author, 'A');
  assert.ok(!r.text.includes('TITLE'));
  assert.ok(r.text.includes('body'));
});
test('orphan :END: kept', () => {
  const r = preprocess('body\n:END:\n');
  assert.ok(r.text.includes(':END:'));
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/preprocess.test.js`
Expected: FAIL(`src/preprocess.js` 不存在)

- [ ] **Step 3: 实现 `orgviewer.preprocess`**

顺序:①CRLF 归一 ②逐行扫描:drawer 开行 `^:([A-Za-z0-9_-]+):\s*$` 进入「跳过直到 `^:END:\s*$`」状态(无配对则回滚保留原行)③`^#\+([A-Za-z-]+):\s*(.*)$` 收进 keywords(同名多值覆盖,`#+SEQ_TODO` 也收)并从文本移除。文件顶部 `var orgviewer = orgviewer || {};`。

- [ ] **Step 4: 运行确认通过**

Run: `node --test test/preprocess.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: preprocess org source (crlf, drawers, keywords)"
```

---

### Task 3: converter.js 骨架 + 标题(TODO/优先级/标签/编号/折叠)+ 首段修复

**Files:**
- Create: `src/converter.js`
- Test: `test/converter.test.js`, `test/fixtures/heading.org`

**Interfaces:**
- Consumes: `orgviewer.preprocess(text) -> {text, keywords}`(Task 2);全局 `Org`(vendored,Task 1)
- Produces: `orgviewer.convert(text: string, opts?: { highlight?: (code: string, lang: string) => string, headerOffset?: number }) -> { html: string, title: string|null, toc: Array<{id: string, number: string, text: string, level: number}> }`;内部导出 `orgviewer.convertNodes` 与 `orgviewer.esc(s) -> string` 供后续任务扩展(本任务只实现 header/paragraph/inlineContainer/horizontalRule/未知 directive 跳过)

- [ ] **Step 1: 写失败测试**(追加进 test/converter.test.js,顶部 load `['vendor/org.js','src/preprocess.js','src/converter.js']`)

```js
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
  assert.match(r.html, /<details[^>]*class="ov-section[^"]*"/);  // 折叠容器
  assert.equal(r.toc.length, 2);
  assert.equal(r.toc[0].id, 'sec-1');
  assert.equal(r.toc[0].text, 'TODO [#A] Ship it :work:'.replace(/ :work:$/, ''));  // 纯文本标题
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
  assert.ok(!convert('x <script>y</script>').html.includes('<script>'));  // 转义
});
test('single line document renders', () => {
  const r = convert('just one line of *text*');
  assert.ok(r.html.includes('just one line of'));
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/converter.test.js`
Expected: FAIL(converter 不存在)

- [ ] **Step 3: 实现 convert 管线**

管线:`preprocess(text)` → 哨兵 `'#+OV_PAD\n' + text` 喂 `new Org.Parser().parse` → 遍历 `doc.nodes` 分派节点类型。本任务实现:
- `esc(s)`:替换 `& < > " '`
- 标题文本拆分(按序):自定义 TODO 词(`#+TODO:`/`#+SEQ_TODO:` 值按 `|` 分两侧,词形取首 token,忽略 `(x)` 快捷键标记;内置默认 `TODO|DOING` 为 todo、`DONE|CANCELLED` 等为 done)→ 优先级 `\[#([ABC])\]` → 尾部标签 `\s+(:[\w@#%:]+:)\s*$` → 时间戳 `<...>`/`[...]` 包 `ov-ts`
- 结构:`header` → `<details class="ov-section" data-level="N" open><summary><hN+1 id="sec-N[.M]" class="ov-h">…拆分后的 span 序列 + 编号 span</hN+1></summary><div class="ov-section-body">…子内容</div></details>`;编号递归 `1`、`1.1`、`1.1.1`;toc 从 header 收集
- `paragraph` / `inlineContainer` → `<p>`(本任务其行内 children 仅按 text 转义输出;Task 4 扩展)
- `horizontalRule` → `<hr>`;未知 `directive` 跳过;空 `inlineContainer` 跳过
- 嵌套 header 的归属:org.js 的 header 是平铺列表,按 level 栈组装 `<details>` 嵌套(自身内容 + 后续更深 level 的 sections)

- [ ] **Step 4: 运行确认通过**

Run: `node --test test/converter.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: converter core with heading semantics"
```

---

### Task 4: 行内强调 + 链接/图片 + 注入防护

**Files:**
- Modify: `src/converter.js`(行内遍历部分)
- Test: `test/converter.test.js`(追加),`test/fixtures/inline.org`

**Interfaces:**
- Consumes: Task 3 的节点遍历骨架
- Produces: 行内节点 → HTML 映射,bold→`<strong>`、italic→`<em>`、underline→`<u>`、strikethrough→`<del>`、code/verbatim→`<code>`(verbatim 加 class)、sub/superscript→`<sub>/<sup>`、link→`<a>`/`<img>`

- [ ] **Step 1: 写失败测试**

```js
test('emphasis marks render', () => {
  const r = convert('a *b* /c/ =d= ~e~ +f+ _g_ h^i^');
  ['<strong>b</strong>','<em>c</em>','<code>d</code>','<del>f</del>','<u>g</u>']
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
  assert.ok(r.html.includes('alert(1)'));  // 降级为纯文本仍在
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/converter.test.js`
Expected: FAIL(emphasis 未实现)

- [ ] **Step 3: 实现行内转换**

递归遍历 children:`text` → `esc(value)`;各强调类型 → 对应标签包裹递归结果;`link` → `src` 判定:协议白名单 `http/https/file/data`;扩展名 `.png .jpg .jpeg .gif .svg .webp` 且白名单 → `<img src>`(alt=描述);白名单其余 → `<a href>`;**白名单外(javascript:、无协议且非相对路径以外的奇怪形态)→ 仅输出转义后的描述文本,不产 href**。无描述时文本=URL 本身。

- [ ] **Step 4: 运行确认通过**

Run: `node --test test/converter.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: inline emphasis, links, images, XSS hardening"
```

---

### Task 5: 列表 + checkbox + 定义列表

**Files:**
- Modify: `src/converter.js`
- Test: `test/converter.test.js`(追加),`test/fixtures/list.org`

**Interfaces:**
- Consumes: Task 4 行内转换
- Produces: `unorderedList→<ul>`、`orderedList→<ol>`、`listElement→<li>`(checkbox: `<input type="checkbox" disabled>` + `checked`)

- [ ] **Step 1: 写失败测试**

```js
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
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/converter.test.js`
Expected: FAIL

- [ ] **Step 3: 实现列表转换**

`listElement` children 里的首个 `inlineContainer` 是条目文本(先剥 checkbox 前缀 `^\[([ xX-])\]\s+`),后续 `unorderedList/orderedList` children 是嵌套子列表;`isDefinitionList` 时按 ` :: ` 拆 term/definition 出 `<dl>`(多个定义项共享同一 dl)。

- [ ] **Step 4: 运行确认通过**

Run: `node --test test/converter.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: lists, checkboxes, definition lists"
```

---

### Task 6: 表格(表头、对齐、单元格行内格式)

**Files:**
- Modify: `src/converter.js`
- Test: `test/converter.test.js`(追加),`test/fixtures/table.org`

**Interfaces:**
- Consumes: Task 4 行内转换
- Produces: `table→<table class="ov-table">`,表头 `<thead><th>`,对齐类 `ov-align-left/center/right`

- [ ] **Step 1: 写失败测试**

```js
test('table with header and alignment', () => {
  const r = convert('| Name | Age |\n|<r>---+<l>---|\n| Tom | 12 |\n');
  assert.match(r.html, /<thead><tr><th[^>]*>Name<\/th><th[^>]*>Age<\/th><\/tr><\/thead>/);
  assert.match(r.html, /<td class="ov-align-right">Tom<\/td>/);
  assert.match(r.html, /<td class="ov-align-left">12<\/td>/);
  assert.ok(!r.html.includes('---'));  // 分隔行不输出
});
test('table without separator has no thead', () => {
  const r = convert('| a | b |\n| 1 | 2 |\n');
  assert.ok(!r.html.includes('<thead>'));
});
test('cell text is trimmed and inline formatted', () => {
  const r = convert('| x | *y* |\n| 1 | 2 |\n');
  assert.match(r.html, /<td><strong>y<\/strong><\/td>/);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/converter.test.js`
Expected: FAIL

- [ ] **Step 3: 实现表格转换**

分隔行判定:`tableRow` 仅有 1 个 cell,其文本拼接后仅含 `+ - < > l r c 空格` 字符且含 `--`。分隔行的**前一行** → thead;分隔文本按 `+` 段拆出每列的 `<l>/<r>/<c>` 生成列对齐数组(默认 left);非表头行 cell trim 后走行内转换;无分隔行的表格无 thead。

- [ ] **Step 4: 运行确认通过**

Run: `node --test test/converter.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: org tables with header and alignment"
```

---

### Task 7: 块 + 时间戳/DEADLINE + 文档头

**Files:**
- Modify: `src/converter.js`
- Test: `test/converter.test.js`(追加),`test/fixtures/blocks.org`

**Interfaces:**
- Consumes: Task 3 的 `opts.highlight` 签名
- Produces: SRC→`<pre class="ov-src"><code class="language-X">`、EXAMPLE→`<pre class="ov-example">`、QUOTE→`<blockquote>`、CENTER→`<div class="ov-center">`、VERSE→`<div class="ov-verse">`、DEADLINE/SCHEDULED 行→`<p class="ov-deadline|ov-scheduled">`、时间戳→`<span class="ov-ts">`、文档头→`<header class="ov-doc-header">`、脚注引用 `[fn:N]`→`<sup class="ov-fn">`

- [ ] **Step 1: 写失败测试**

```js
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
  ['T','A','2026-12-01','e@x.io'].forEach(s => assert.ok(r.html.includes(s)));
  assert.equal(r.title, 'T');
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/converter.test.js`
Expected: FAIL

- [ ] **Step 3: 实现块转换**

`directive` 按 `directiveName` 分派:`src`(children 首 text 节点取原始代码,`opts.highlight` 存在则调之,否则 `esc`;语言取 `directiveRawValue` trim,空语言则无 class)`example`(同上,永不 inline)`quote/center/verse`(children 的 paragraph → 行内转换后拼)。文档头:keywords 里有 title/author/date/email 时,html 顶部输出 `<header class="ov-doc-header">`(title 作 `<h1 class="ov-doc-title">`,其余 `<p class="ov-doc-meta">`);`DEADLINE:`/`SCHEDULED:` 行首段落加类;行内所有文本的 `<...>`/`[...]` 时间戳包 `ov-ts`(正则 `\d{4}-\d{2}-\d{2}` 开头才包,避免误伤普通尖括号文本);`[fn:\d+]` → sup。

- [ ] **Step 4: 运行确认通过**

Run: `node --test test/converter.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: blocks, timestamps, document header"
```

---

### Task 8: toc.js + 性能基准

**Files:**
- Create: `src/toc.js`
- Test: `test/perf.test.js`

**Interfaces:**
- Consumes: Task 3 的 `toc` 数组结构 `{id, number, text, level}`
- Produces: `orgviewer.renderTocHtml(toc: Array) -> string`(`<nav class="ov-toc">…</nav>`,`<a href="#id">` 缩进用 `data-level`)

- [ ] **Step 1: 写失败测试**

```js
test('renderTocHtml structure', () => {
  const { renderTocHtml } = orgviewer;
  const html = renderTocHtml([
    { id: 'sec-1', number: '1', text: 'Intro', level: 1 },
    { id: 'sec-1.1', number: '1.1', text: 'Sub', level: 2 },
  ]);
  assert.match(html, /<nav class="ov-toc">/);
  assert.match(html, /<a href="#sec-1"[^>]*>Intro<\/a>/);
  assert.match(html, /data-level="2"/);
});
test('3000-line document converts fast', () => {
  // 生成 3000 行:60 个标题循环,每节 1 表格(5 行)+ 10 段落
  const big = buildBigDoc(3000);  // 本文件内的生成器函数
  const t0 = Date.now();
  const r = convert(big);
  const ms = Date.now() - t0;
  console.log('3000-line convert:', ms, 'ms');   // spec 目标 100ms
  assert.ok(ms < 250, `too slow: ${ms}ms`);
  assert.ok(r.toc.length >= 60);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/perf.test.js`
Expected: FAIL(toc.js 不存在)

- [ ] **Step 3: 实现 `renderTocHtml` 并跑基准**

平铺 `<div data-level>` 列表(缩进交给 CSS);文本经 `esc`。若基准超 250ms,排查热点(通常是重复正则/字符串拼接;可把逐节点 `+=` 换数组 join)——修到达标为止。

- [ ] **Step 4: 运行确认通过**

Run: `node --test test/perf.test.js`
Expected: PASS 且日志显示实际毫秒数

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: toc rendering and performance benchmark"
```

---

### Task 9: manifest + viewer.css + toolbar + 全页渲染入口(file:// 与 raw URL)

**Files:**
- Create: `manifest.json`, `src/viewer.css`, `src/toolbar.js`, `src/render-page.js`, `test/fixtures/sample.org`(聚合全部 fixture 特性的展示文档)

**Interfaces:**
- Consumes: `orgviewer.convert/renderTocHtml`(Tasks 3-8);全局 `hljs`;`orgviewer.createToolbar({ view: 'rendered'|'raw', theme: 'light'|'dark', onToggleView, onToggleTheme, onToggleToc }) -> HTMLDivElement`

- [ ] **Step 1: 写 manifest.json**

```json
{
  "manifest_version": 3,
  "name": "Org Viewer",
  "version": "0.1.0",
  "description": "Preview org-mode documents as rendered HTML.",
  "permissions": ["storage"],
  "content_scripts": [
    {
      "matches": ["file:///*", "https://raw.githubusercontent.com/*"],
      "js": ["vendor/org.js", "vendor/hljs.min.js", "src/preprocess.js", "src/converter.js", "src/toc.js", "src/toolbar.js", "src/render-page.js"],
      "css": ["src/viewer.css"], "run_at": "document_idle"
    }
  ],
  "action": { "default_popup": "src/popup.html" }
}
```

- [ ] **Step 2: 实现 render-page.js(IIFE)**

守卫:`location.pathname` 以 `.org` 结尾(大小写不敏感)才继续,否则 return。取原文:`document.body.textContent`(Chrome 对 file:// 与 text/plain 的呈现即纯文本)。渲染:`orgviewer.convert(text, { highlight: (code, lang) => hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang }).value : null })`(返回 null 时 converter 用 esc 兜底)。DOM:清空 body,挂 `div.ov-viewer` 包含工具栏 + `<aside class="ov-toc-panel">`(renderTocHtml)+ `<main class="ov-content">`(html);原文缓存于闭包变量,切换视图时 `main` 内容换 `<pre class="ov-raw">` 与渲染结果互切,**互不销毁**(两个节点存内存,display 切换)。主题:`matchMedia('(prefers-color-scheme: dark)')` 初始 + `chrome.storage.local.get(['theme'])` 覆盖,切按钮写回。GitHub blob 入口(Task 10)复用同一组装逻辑:把「工具栏+目录+内容」的组装抽成 `orgviewer.mountViewer(container, rawText)` 供两入口共用。

- [ ] **Step 3: 实现 toolbar.js 与 viewer.css**

toolbar:固定右上角胶囊,三个按钮(Raw/Rendered 切换、Light/Dark、TOC 折叠);`createToolbar` 返回 DOM 元素,事件走回调。viewer.css:`:root`/`.ov-dark` 两套 CSS 变量;org-html-export 观感(衬线标题、等宽代码、表格边框、TODO 红绿黄配色:`ov-todo` 红、`ov-done` 绿、`ov-pri-A` 红 B 黄 C 蓝);hljs 两主题的 token 配色变量化;TOC 侧栏 `data-level` 缩进;`@media print` 隐藏工具栏/目录。

- [ ] **Step 4: 浏览器人工验证**

Run(人工):Chrome → `chrome://extensions` → 开发者模式 →「加载已解压的扩展程序」→ 选仓库根 → 在详情页开启「允许访问文件网址」→ 新标签打开 `file:///D:/work/my-projects/org-viewer/test/fixtures/sample.org`
Expected:渲染视图(TODO 着色/表格/代码高亮/折叠目录全部正常);Raw 切回纯原文无损伤;主题切换持久化;`https://raw.githubusercontent.com/` 任一 `.org` 文件同样渲染(如 Worg 仓库文件);同目录 `.txt` 文件不受扩展影响。

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: full-page rendering for file:// and raw URLs"
```

---

### Task 10: GitHub blob 页预览面板

**Files:**
- Create: `src/render-github.js`
- Modify: `manifest.json`(第二个 content_scripts 条目,matches `https://github.com/*`,js 列表同 Task 9 加 render-github.js,css 同)

**Interfaces:**
- Consumes: `orgviewer.mountViewer(container, rawText)`(Task 9 抽出)

- [ ] **Step 1: 实现 render-github.js(IIFE)**

守卫:`location.pathname` 匹配 `/^\/[^/]+\/[^/]+\/blob\/[^/]+\/.+\.org$/i`,否则 return。取原文:防御性读取页面内嵌 payload(`script[data-target="react-app.embeddedData"]` 的 JSON,探查 `blob.rawLines` 或等价字段;结构可能随 GitHub 版本变化,**任何异常都走降级**),join 成文本。注入:blob 文件内容区上方插 `div.ov-github-panel`,含「Preview | Code」tab(默认 Preview,mountViewer 进 Preview tab);降级:面板显示提示 + 「Open raw version」链接(blob URL → raw URL 的字符串替换)。GitHub SPA 路由切换用 `MutationObserver`/`popstate` 防重复注入(同一 URL 只注入一次)。

- [ ] **Step 2: 浏览器人工验证**

Run(人工):打开任一 GitHub 仓库 `.org` 文件 blob 页(如 Worg 仓库)
Expected:代码视图上方出现预览面板,默认渲染;Preview/Code 可切换;原页面功能(代码视图、GitHub 导航)不被破坏;找一个不存在的字段场景无法人工触发,靠代码内 try/catch 兜底。

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat: github blob preview panel"
```

---

### Task 11: popup + README + 终检

**Files:**
- Create: `src/popup.html`, `src/popup.js`, `README.md`

**Interfaces:**
- Consumes: 无(纯静态指引)

- [ ] **Step 1: 实现 popup**

`popup.html` + `popup.js`(内联于 html 的 script 标签):扩展简介、file:// 权限开启指引(步骤文字 + `chrome://extensions` 链接)、隐私声明(零网络请求、零追踪)、版本号。

- [ ] **Step 2: 写 README.md**

安装(开发者模式加载 / 商店 zip 打包指引 `powershell Compress-Archive` 或商店上传)、功能清单(对齐 spec 渲染范围)、三入口说明、权限理由(file/github/raw 三 host)、隐私声明、开发(`npm test`)。

- [ ] **Step 3: 终检**

Run: `node --test test/`
Expected: 全部 PASS。
Run(人工):重走 Task 9、Task 10 人工清单 + 明暗两主题 + 打印预览(`Ctrl+P` 无工具栏)。
Expected: 全部符合。

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: popup guidance, README, final polish"
```

---

## Self-Review 记录

- **Spec 覆盖**:渲染清单逐项 → T3 标题/编号/折叠/TODO、T4 强调/链接/图片、T5 列表/checkbox、T6 表格、T7 块/时间戳/文档头/脚注、T8 TOC;三入口 → T9/T10/T11;主题/切换无损 → T9;性能 → T8;popup/引导 → T11。spec 的「脚注行内高亮」在 T7(跳转明确列为不做)✅
- **类型一致性**:`convert` 签名、toc 元素结构、`mountViewer`/`createToolbar` 名称在 T3/T8/T9/T10 间核对一致 ✅
- **Review Focus**:五项均有钉死测试(CRLF→T2、注入→T4、危险协议→T4、空/乱码→T3、性能→T8)✅
- **比例**:代码块只含测试断言与少量 pinned 产出(类名/结构),无实现体 ✅
