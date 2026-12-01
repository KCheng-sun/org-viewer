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

  // 混合列表哨兵:org.js 会把空行分隔的不同类型列表(无序+有序)合并成一个,
  // 有序信息丢失。同缩进、异类型、相邻或仅隔空行 → 插 #+OV_BRK 拆开
  // (converter 跳过未知 directive)。缩进不同 = 嵌套列表,不拆。
  var lastItemType = null, lastItemIndent = 0, lastItemIdx = -2;
  var runBase = null; // 当前连续列表序列的首项缩进

  function itemType(line) {
    if (/^\s*[-+*]\s/.test(line)) return 'u';
    if (/^\s*\d+[.)]\s/.test(line)) return 'o';
    return null;
  }

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];

    // ⓪ 混合列表拆分
    var it = itemType(line);
    if (it) {
      var indent = line.match(/^\s*/)[0].length;
      if (lastItemType && it !== lastItemType && indent === lastItemIndent) {
        var betweenBlank = true;
        for (var j = lastItemIdx + 1; j < i; j++) {
          if (lines[j].trim() !== '') { betweenBlank = false; break; }
        }
        if (i - lastItemIdx === 1 || betweenBlank) {
          out.push('#+OV_BRK');
          // 拆分发生在嵌套层内(缩进 > 本轮列表起始缩进):在新列表首项标记
          // 零宽空格,converter 据此把它挂回上一列表的末条目,恢复真 org 的嵌套
          if (runBase !== null && indent > runBase) {
            line = line.replace(/^(\s*(?:[-+*]|\d+[.)])\s+)/, '$1\u200B');
          }
          runBase = indent; // 新列表从该缩进重新起算
        }
      }
      if (runBase === null) runBase = indent;
      lastItemType = it; lastItemIndent = indent; lastItemIdx = i;
    } else if (line.trim() !== '') {
      runBase = null; // 非列表非空行:列表序列结束
    }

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
