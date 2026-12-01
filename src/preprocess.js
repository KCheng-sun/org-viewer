// org 源码预处理:行尾归一、剥离 drawer、提取 #+ 关键词。
// 传统 script 形态:manifest 按序加载,Node 测试用 vm 沙箱加载同一文件。
'use strict';
var orgviewer = orgviewer || {};

orgviewer.preprocess = function (text) {
  // ① CRLF / CR 归一为 LF
  var src = text.replace(/\r\n?/g, '\n');

  var keywords = {};
  var out = [];
  var lines = src.split('\n');
  var inDrawer = false;
  var drawerStart = -1;

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];

    // ② drawer:行首 :NAME: 单独成行 → 跳过直到 :END:
    if (inDrawer) {
      if (/^:END:\s*$/.test(line)) {
        inDrawer = false;
      }
      continue;
    }
    var m = /^:([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (m) {
      inDrawer = true;
      drawerStart = i;
      continue;
    }

    // ③ #+KEYWORD: value → 收进 keywords 并从文本移除
    var kw = /^#\+([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (kw) {
      keywords[kw[1].toLowerCase()] = kw[2].trim();
      continue;
    }

    out.push(line);
  }

  // drawer 未闭合:回滚,原样保留这些行(孤儿 :END: 同理不算 drawer)
  if (inDrawer) {
    out = lines.slice(0, drawerStart).map(function (l) {
      var kw = /^#\+([A-Za-z_-]+):\s*(.*)$/.exec(l);
      if (kw) {
        keywords[kw[1].toLowerCase()] = kw[2].trim();
        return null;
      }
      return l;
    }).filter(function (l) { return l !== null; }).concat(lines.slice(drawerStart));
  }

  return { text: out.join('\n'), keywords: keywords };
};
