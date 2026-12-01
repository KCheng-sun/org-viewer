// TOC 渲染:toc 数组 → 侧栏导航 HTML(平铺 + data-level 缩进交给 CSS)
'use strict';
var orgviewer = orgviewer || {};

orgviewer.renderTocHtml = function (toc) {
  var items = [];
  for (var i = 0; i < (toc || []).length; i++) {
    var e = toc[i];
    items.push(
      '<div class="ov-toc-item" data-level="' + e.level + '">' +
      '<a href="#' + orgviewer.esc(e.id) + '">' +
      '<span class="ov-toc-num">' + orgviewer.esc(e.number) + '</span> ' +
      orgviewer.esc(e.text) +
      '</a></div>'
    );
  }
  if (items.length === 0) return '';
  return '<nav class="ov-toc"><div class="ov-toc-title">Contents</div>' + items.join('') + '</nav>';
};
