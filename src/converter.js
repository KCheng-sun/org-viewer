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
  if (/^data:image\//i.test(url)) return true; // 内嵌图(白名单协议内)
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
    // 无描述时 org.js 用 URI 本身充当文本 → 不生成冗余 alt
    var alt = plainDesc && plainDesc !== url ? ' alt="' + orgviewer.esc(plainDesc) + '"' : '';
    return '<img src="' + orgviewer.esc(url) + '"' + alt + ' class="ov-img">';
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

// 列表:unordered/ordered/definition + checkbox + 嵌套
function listMarkup(type) {
  if (type === 'orderedList') return ['<ol>', '</ol>'];
  if (type === 'definitionList') return ['<dl>', '</dl>'];
  return ['<ul>', '</ul>'];
}

function listToHtml(list) {
  var open = listMarkup(list.type)[0];
  var close = listMarkup(list.type)[1];
  var items = [];
  for (var i = 0; i < (list.children || []).length; i++) {
    var el = list.children[i];
    items.push(listElementToHtml(el));
  }
  return open + items.join('') + close;
}

function listElementToHtml(el) {
  // 定义列表项:term 字段 + 定义正文
  if (el.isDefinitionList && el.term) {
    var termHtml = Array.isArray(el.term) ? el.term.map(inlineToHtml).join('') : inlineToHtml(el.term);
    return '<dt>' + termHtml + '</dt>' +
      '<dd>' + childrenOfListElement(el) + '</dd>';
  }
  var body = childrenOfListElement(el);
  // checkbox:childrenOfListElement 剥离前缀后留下的标记字符
  if (el._ovCb) {
    var checked = (el._ovCb === 'x' || el._ovCb === 'X') ? ' checked' : '';
    return '<li class="ov-item' + (checked ? ' ov-checked' : '') + '">' +
      '<input type="checkbox"' + checked + ' disabled> ' + body + '</li>';
  }
  return '<li>' + body + '</li>';
}

function childrenOfListElement(el) {
  // 首个 inlineContainer 是条目文本(checkbox 前缀先从文本上剥掉),后续 list 是嵌套子列表
  var parts = [];
  el._ovCb = null;
  for (var i = 0; i < (el.children || []).length; i++) {
    var child = el.children[i];
    if (child.type === 'unorderedList' || child.type === 'orderedList' || child.type === 'definitionList') {
      parts.push(listToHtml(child));
    } else {
      var textNode = firstTextNode(child);
      if (i === 0 && textNode && el._ovCb === null) {
        var m = /^\[([ xX-])\]\s+/.exec(textNode.value);
        if (m) { textNode.value = textNode.value.slice(m[0].length); el._ovCb = m[1]; }
      }
      parts.push(inlineToHtml(child));
    }
  }
  return parts.join('');
}

function firstTextNode(node) {
  if (!node) return null;
  if (node.type === 'text') return node;
  var children = node.children || [];
  for (var i = 0; i < children.length; i++) {
    var t = firstTextNode(children[i]);
    if (t) return t;
  }
  return null;
}

// 表格:分隔行(单 cell、仅 +-<>lrc 字符)的前一行是表头;对齐标记在分隔文本里
function isSeparatorRow(row) {
  var cells = row.children || [];
  if (cells.length !== 1) return false;
  var t = inlineTextOnly(cells[0]).trim();
  return /[-<>lrc+\s]/.test(t) && t.indexOf('--') !== -1 && /^[+<>lrc\s-]*$/.test(t);
}

function alignmentsFromSeparator(row) {
  var t = inlineTextOnly((row.children || [])[0]).trim();
  // "<r>---+<l>---" → 按未被 <> 包裹的 + 拆段 → 每段取 <> 内标记
  var aligns = [];
  var segs = t.split('+');
  for (var i = 0; i < segs.length; i++) {
    var seg = segs[i];
    var m = /<([lrc])>/.exec(seg);
    aligns.push(m ? m[1] : 'l');
  }
  return aligns;
}

function tableToHtml(table) {
  var rows = (table.children || []).slice();
  var aligns = null;
  var headerIdx = -1;

  // 定位分隔行与表头
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].type === 'tableRow' && isSeparatorRow(rows[i])) {
      aligns = alignmentsFromSeparator(rows[i]);
      headerIdx = i - 1;
      rows.splice(i, 1); // 移除分隔行
      break;
    }
  }

  function cellHtml(cell, isHeader, colIdx) {
    var inner = '';
    for (var k = 0; k < (cell.children || []).length; k++) inner += inlineToHtml(cell.children[k]);
    inner = inner.trim();
    var a = aligns ? (aligns[colIdx] || 'l') : 'l';
    var cls = aligns ? ' class="ov-align-' + (a === 'l' ? 'left' : a === 'r' ? 'right' : 'center') + '"' : '';
    return '<' + (isHeader ? 'th' : 'td') + cls + '>' + inner + '</' + (isHeader ? 'th' : 'td') + '>';
  }

  function rowHtml(row, isHeader) {
    var cells = row.children || [];
    var s = '<tr>';
    for (var c = 0; c < cells.length; c++) s += cellHtml(cells[c], isHeader, c);
    return s + '</tr>';
  }

  var html = '<table class="ov-table">';
  if (headerIdx >= 0 && rows.length > 0) {
    var head = rows.splice(headerIdx, 1)[0];
    html += '<thead>' + rowHtml(head, true) + '</thead>';
  }
  html += '<tbody>';
  for (var r = 0; r < rows.length; r++) {
    if (rows[r].type !== 'tableRow') continue;
    html += rowHtml(rows[r], false);
  }
  html += '</tbody></table>';
  return html;
}

// 块级 directive → HTML
function collectRawText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value || '';
  var s = '';
  for (var i = 0; i < (node.children || []).length; i++) s += collectRawText(node.children[i]);
  return s;
}

function paragraphNodeToHtml(node) {
  var inner = inlineToHtml(node);
  if (inner.trim() === '') return '';
  var plain = inlineTextOnly(node);
  var m = /^(DEADLINE|SCHEDULED):\s/.exec(plain);
  var cls = m ? ' class="ov-' + m[1].toLowerCase() + '"' : '';
  if (m) inner = inner.replace(/^(DEADLINE|SCHEDULED)(:)/, '<span class="ov-' + m[1].toLowerCase() + '-word">$1$2</span>');
  return '<p' + cls + '>' + inner + '</p>';
}

function directiveToHtml(node, opts) {
  var name = String(node.directiveName || '').toLowerCase().replace(/:$/, '');
  var raw = String(node.directiveRawValue || '').trim();

  if (name === 'src' || name === 'example') {
    var code = collectRawText(node);
    var lang = name === 'src' ? raw : '';
    var body;
    var hl = null;
    if (name === 'src' && typeof opts.highlight === 'function') {
      try { hl = opts.highlight(code, lang); } catch (e) { hl = null; }
    }
    body = hl || orgviewer.esc(code); // falsy/异常 → 转义兑底(pre-flight 裁决)
    var cls = name === 'example' ? 'ov-example' : 'ov-src';
    var langCls = lang ? ' class="language-' + orgviewer.esc(lang) + '"' : '';
    return '<pre class="' + cls + '"><code' + langCls + '>' + body + '</code></pre>';
  }

  var inner = '';
  for (var i = 0; i < (node.children || []).length; i++) {
    var c = node.children[i];
    if (c.type === 'paragraph' || c.type === 'inlineContainer') inner += paragraphNodeToHtml(c);
    else inner += inlineToHtml(c);
  }
  if (name === 'quote') return '<blockquote>' + inner + '</blockquote>';
  if (name === 'center') return '<div class="ov-center">' + inner + '</div>';
  if (name === 'verse') return '<div class="ov-verse">' + inner + '</div>';
  return ''; // 未知 directive(含哨兵 OV_PAD/OV_BRK)跳过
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

  // preprocess 在嵌套层内拆分时会在新列表首项文本前置零宽空格(\u200B):
  // 渲染前预扫描,把它从兄弟位置挪进上一列表的末条目 children,恢复 org 的真实嵌套。
  function stripZwsp(node) {
    if (!node) return;
    if (node.type === 'text' && node.value && node.value.indexOf('\u200B') !== -1) {
      node.value = node.value.split('\u200B').join('');
    }
    var kids = node.children;
    if (kids) for (var i = 0; i < kids.length; i++) stripZwsp(kids[i]);
  }

  function reattachMarkedList(node, prevList) {
    var marked = false;
    var first = (node.children || [])[0];
    if (first && inlineTextOnly(first).indexOf('\u200B') !== -1) marked = true;
    stripZwsp(node); // 无论是否挂回都清掉标记,避免可见的零宽字符残留
    if (marked && prevList && (prevList.children || []).length) {
      var lastItem = prevList.children[prevList.children.length - 1];
      lastItem.children.push(node);
      return true;
    }
    return false;
  }

  var nodes = doc.nodes || [];
  // 预扫描:必须在渲染循环前完成挂回(主循环顺序渲染,事后挪节点无效)
  var prevListForMark = null;
  for (var w = 0; w < nodes.length; w++) {
    var wn = nodes[w];
    if (!wn) continue;
    if (wn.type === 'unorderedList' || wn.type === 'orderedList' || wn.type === 'definitionList') {
      if (reattachMarkedList(wn, prevListForMark)) { nodes.splice(w, 1); w--; continue; }
      prevListForMark = wn;
    }
  }
  for (var i = 0; i < nodes.length; i++) {
    var node = nodes[i];
    if (!node) continue;

    if (node.type === 'header') {
      openSection(node.level, inlineTextOnly(node.children && node.children[0]));
      continue;
    }

    if (node.type === 'horizontalRule') { currentTarget().push('<hr>'); continue; }

    if (node.type === 'unorderedList' || node.type === 'orderedList' || node.type === 'definitionList') {
      currentTarget().push(listToHtml(node));
      continue;
    }

    if (node.type === 'table') {
      currentTarget().push(tableToHtml(node));
      continue;
    }

    if (node.type === 'directive') {
      var blockHtml = directiveToHtml(node, opts);
      if (blockHtml) currentTarget().push(blockHtml);
      continue;
    }

    if (node.type === 'paragraph' || node.type === 'inlineContainer') {
      var pHtml = paragraphNodeToHtml(node);
      if (pHtml) currentTarget().push(pHtml);
      continue;
    }

    // 其余节点类型由后续任务(list/table 等)处理,先跳过
  }

  while (stack.length) closeSection(stack.pop());

  // 文档头(#+TITLE/AUTHOR/DATE/EMAIL)
  var headerHtml = '';
  if (pre.keywords.title) headerHtml += '<h1 class="ov-doc-title">' + orgviewer.esc(pre.keywords.title) + '</h1>';
  ['author', 'date', 'email'].forEach(function (k) {
    if (pre.keywords[k]) headerHtml += '<p class="ov-doc-meta">' + orgviewer.esc(pre.keywords[k]) + '</p>';
  });
  if (headerHtml) headerHtml = '<header class="ov-doc-header">' + headerHtml + '</header>';

  return { html: headerHtml + rootParts.join(''), title: title, toc: toc };
};

// 供 render-page / render-github 复用的 DOM 组装(Task 9 提供 mountViewer)
