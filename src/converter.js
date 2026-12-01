// org AST → 语义化 HTML 转换器(核心)。
// 依赖:同上下文的 orgviewer.preprocess(全局)与 vendored Org。
// 本文件在 Task 3 实现骨架与标题语义,后续任务按特性扩展。
'use strict';
var orgviewer = orgviewer || {};

orgviewer.esc = function (s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// org.js 已知缺陷的补偿:吞首段/单行空 AST → 前置哨兵 directive 行吸收
function parseDocument(text) {
  var src = '#+OV_PAD\n' + text;
  return new Org.Parser().parse(src);
}

// 从 #+TODO / #+SEQ_TODO 值解析自定义关键词集;无自定义时用内置默认
function parseTodoSets(keywords) {
  var todo = ['TODO', 'DOING', 'NEXT', 'WAITING', 'HOLD'];
  var done = ['DONE', 'CANCELLED', 'ABORT', 'FAILED'];
  ['todo', 'seq_todo'].forEach(function (k) {
    var v = keywords[k];
    if (!v) return;
    var parts = v.split('|');
    todo = words(parts[0]);
    done = parts.length > 1 ? words(parts[1]) : [];
  });
  function words(s) {
    return String(s || '').trim().split(/\s+/).filter(Boolean).map(function (w) {
      var m = /^([^\s(]+)/.exec(w); // 剥掉 WAIT(w) 的快捷键标记
      return m ? m[1] : w;
    });
  }
  return { todo: todo, done: done };
}

// 标题文本语义拆分:TODO 词 / 优先级 / 尾部标签 / 标题正文
function splitHeading(raw, todoSets) {
  var rest = raw;
  var out = { todoWord: null, todoClass: null, pri: null, tags: null, title: '' };
  var m = /^(\S+)(\s+|$)/.exec(rest);
  if (m) {
    var w = m[1];
    if (todoSets.todo.indexOf(w) !== -1) { out.todoWord = w; out.todoClass = 'ov-todo'; rest = rest.slice(w.length).replace(/^\s+/, ''); }
    else if (todoSets.done.indexOf(w) !== -1) { out.todoWord = w; out.todoClass = 'ov-done'; rest = rest.slice(w.length).replace(/^\s+/, ''); }
  }
  m = /^\[#([ABC])\](\s+|$)/.exec(rest);
  if (m) { out.pri = m[1]; rest = rest.slice(m[0].length).replace(/^\s+/, ''); }
  m = /\s(:[\w@#%:]+:)\s*$/.exec(rest);
  if (m) { out.tags = m[1]; rest = rest.slice(0, rest.length - m[0].length); }
  out.title = rest.trim();
  out.tocText = (out.todoWord ? out.todoWord + ' ' : '') + (out.pri ? '[#' + out.pri + '] ' : '') + out.title;
  return out;
}

// 时间戳 <2026-12-01 Tue> / [2026-12-01 Tue] 高亮(要求以日期开头,避免误伤普通尖括号)
function withTimestamps(escaped) {
  return escaped
    .replace(/&lt;(\d{4}-\d{2}-\d{2}[^&]*?)&gt;/g, '<span class="ov-ts">&lt;$1&gt;</span>')
    .replace(/\[(\d{4}-\d{2}-\d{2}[^\]]*?)\]/g, '<span class="ov-ts">[$1]</span>');
}

// 行内节点 → HTML(Task 4:强调/链接/图片;递归)
var OV_HAS_SCHEME = /^[a-z][a-z0-9+.\-]*:/i;
var OV_SAFE_PROTO = /^(https?|file|data):/i;

function isImageUrl(url) {
  return /\.(png|jpe?g|gif|svg|webp)$/i.test(url);
}

function linkToHtml(node) {
  var url = String(node.src || '');
  var descParts = [];
  for (var i = 0; i < (node.children || []).length; i++) descParts.push(inlineToHtml(node.children[i]));
  var descHtml = descParts.join('');
  var plainDesc = inlineTextOnly(node) || url;
  if (descHtml === '') descHtml = orgviewer.esc(url);

  var safe = OV_SAFE_PROTO.test(url) || !OV_HAS_SCHEME.test(url); // 白名单协议或相对路径
  if (!safe) return descHtml; // javascript: 等危险协议 → 降级纯文本

  if (isImageUrl(url)) {
    return '<img src="' + orgviewer.esc(url) + '" alt="' + orgviewer.esc(plainDesc) + '" class="ov-img">';
  }
  return '<a href="' + orgviewer.esc(url) + '" class="ov-link">' + descHtml + '</a>';
}

function inlineToHtml(node) {
  if (!node) return '';
  if (node.type === 'text') return withTimestamps(orgviewer.esc(node.value));
  if (node.type === 'link') return linkToHtml(node);
  var tag = {
    bold: 'strong',
    italic: 'em',
    underline: 'u',
    strikethrough: 'del',
    dashed: 'del',
    code: 'code',
    verbatim: 'code',
    subscript: 'sub',
    superscript: 'sup'
  }[node.type];
  var parts = [];
  for (var i = 0; i < (node.children || []).length; i++) parts.push(inlineToHtml(node.children[i]));
  var inner = parts.join('');
  if (tag) {
    var cls = node.type === 'verbatim' ? ' class="ov-verbatim"' : '';
    return '<' + tag + cls + '>' + inner + '</' + tag + '>';
  }
  return inner;
}

function inlineTextOnly(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value;
  var s = '';
  for (var i = 0; i < (node.children || []).length; i++) s += inlineTextOnly(node.children[i]);
  return s;
}

orgviewer.convert = function (text, opts) {
  opts = opts || {};
  var headerOffset = opts.headerOffset == null ? 1 : opts.headerOffset;

  var pre = orgviewer.preprocess(text);
  var title = pre.keywords.title || null;
  var doc = parseDocument(pre.text);
  var todoSets = parseTodoSets(pre.keywords);

  var rootParts = [];
  var stack = []; // 开放中的 section {level, number, parts}
  var counters = [];
  var toc = [];

  function closeSection(sec) {
    var hLevel = Math.min(6, sec.level + headerOffset);
    var sp = sec.split;
    var head = '';
    if (sp.todoWord) head += '<span class="' + sp.todoClass + '">' + orgviewer.esc(sp.todoWord) + '</span> ';
    if (sp.pri) head += '<span class="ov-pri ov-pri-' + sp.pri + '">[#' + sp.pri + ']</span> ';
    head += withTimestamps(orgviewer.esc(sp.title));
    if (sp.tags) head += ' <span class="ov-tags">' + orgviewer.esc(sp.tags) + '</span>';
    var html =
      '<details class="ov-section" data-level="' + sec.level + '" open>' +
      '<summary><h' + hLevel + ' id="' + sec.id + '" class="ov-h">' +
      '<span class="ov-secnum">' + sec.number + '</span> ' + head +
      '</h' + hLevel + '></summary>' +
      '<div class="ov-section-body">' + sec.parts.join('') + '</div>' +
      '</details>';
    var parent = stack[stack.length - 1];
    if (parent) parent.parts.push(html); else rootParts.push(html);
  }

  function openSection(level, raw) {
    while (stack.length && stack[stack.length - 1].level >= level) closeSection(stack.pop());
    counters.length = level + 1;
    counters[level] = (counters[level] || 0) + 1;
    var number = counters.slice(1, level + 1).join('.');
    var id = 'sec-' + number;
    var split = splitHeading(raw, todoSets);
    toc.push({ id: id, number: number, text: split.tocText, level: level });
    var sec = { level: level, number: number, id: id, parts: [], split: split };
    stack.push(sec);
  }

  function currentTarget() {
    var sec = stack[stack.length - 1];
    return sec ? sec.parts : rootParts;
  }

  var nodes = doc.nodes || [];
  for (var i = 0; i < nodes.length; i++) {
    var node = nodes[i];
    if (!node) continue;

    if (node.type === 'header') {
      openSection(node.level, inlineTextOnly(node.children && node.children[0]));
      continue;
    }

    if (node.type === 'horizontalRule') { currentTarget().push('<hr>'); continue; }

    if (node.type === 'directive') continue; // Task 7 处理块级 directive;doc 级关键词已被 preprocess 移除

    if (node.type === 'paragraph' || node.type === 'inlineContainer') {
      var inner = node.type === 'paragraph'
        ? inlineToHtml(node)
        : inlineToHtml(node);
      if (inner.trim() === '') continue; // 空行产生的空容器
      currentTarget().push('<p>' + inner + '</p>');
      continue;
    }

    // 其余节点类型由后续任务(list/table 等)处理,先跳过
  }

  while (stack.length) closeSection(stack.pop());

  return { html: rootParts.join(''), title: title, toc: toc };
};

// 供 render-page / render-github 复用的 DOM 组装(Task 9 提供 mountViewer)
