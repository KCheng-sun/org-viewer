// viewer 组装层:工具栏胶囊 + mountViewer(工具栏/目录/内容三件套)。
// 纯 DOM 组装,不含浏览器专属 API(chrome.storage、matchMedia 留给入口脚本)。
'use strict';
var orgviewer = orgviewer || {};

// 三个按钮:Raw/Rendered 切换、Light/Dark、TOC 折叠;文案显示「切往」的状态
orgviewer.createToolbar = function (opts) {
  var doc = opts.document || document;
  var bar = doc.createElement('div');
  bar.className = 'ov-toolbar';

  var viewBtn = doc.createElement('button');
  viewBtn.type = 'button';
  viewBtn.className = 'ov-btn ov-btn-view';
  var themeBtn = doc.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'ov-btn ov-btn-theme';
  var tocBtn = doc.createElement('button');
  tocBtn.type = 'button';
  tocBtn.className = 'ov-btn ov-btn-toc';

  function sync(view, theme) {
    viewBtn.textContent = view === 'rendered' ? 'Raw' : 'Rendered';
    themeBtn.textContent = theme === 'light' ? 'Dark' : 'Light';
    viewBtn.setAttribute('aria-label', 'Switch to ' + (view === 'rendered' ? 'raw' : 'rendered') + ' view');
    themeBtn.setAttribute('aria-label', 'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' theme');
    tocBtn.textContent = 'TOC';
    tocBtn.setAttribute('aria-label', 'Toggle table of contents');
  }
  sync(opts.view || 'rendered', opts.theme || 'light');

  viewBtn.addEventListener('click', function () { opts.onToggleView(); });
  themeBtn.addEventListener('click', function () { opts.onToggleTheme(); });
  tocBtn.addEventListener('click', function () { opts.onToggleToc(); });

  bar.appendChild(viewBtn);
  bar.appendChild(themeBtn);
  bar.appendChild(tocBtn);
  return bar;
};

// 组装 viewer 根节点:工具栏 + 目录面板 + 内容主区(渲染/原文双节点互切)。
// opts: { highlight?, view?, theme?, document? } → 返回控制句柄
orgviewer.mountViewer = function (container, rawText, opts) {
  opts = opts || {};
  var doc = opts.document || document;

  var converted = orgviewer.convert(rawText, { highlight: opts.highlight || null });

  var root = doc.createElement('div');
  root.className = 'ov-viewer' + (opts.theme === 'dark' ? ' ov-dark' : '');

  var main = doc.createElement('main');
  main.className = 'ov-content';
  main.innerHTML = converted.html;

  var raw = doc.createElement('pre');
  raw.className = 'ov-raw';
  raw.textContent = rawText;
  raw.style.display = 'none';

  var tocPanel = doc.createElement('aside');
  tocPanel.className = 'ov-toc-panel';
  var tocHtml = orgviewer.renderTocHtml(converted.toc);
  if (!tocHtml) tocPanel.hidden = true;
  tocPanel.innerHTML = tocHtml;

  var currentView = opts.view || 'rendered';
  var currentTheme = opts.theme || 'light';

  var toolbar = orgviewer.createToolbar({
    view: currentView,
    theme: currentTheme,
    document: document,
    onToggleView: function () { ctl.setView(currentView === 'rendered' ? 'raw' : 'rendered'); },
    onToggleTheme: function () { ctl.setTheme(currentTheme === 'light' ? 'dark' : 'light'); },
    onToggleToc: function () { ctl.toggleToc(); },
  });

  function applyView(view) {
    currentView = view;
    main.style.display = view === 'rendered' ? '' : 'none';
    raw.style.display = view === 'raw' ? '' : 'none';
    var btn = toolbar.children[0];
    if (btn) btn.textContent = view === 'rendered' ? 'Raw' : 'Rendered';
  }
  function applyTheme(theme) {
    currentTheme = theme;
    root.classList.toggle('ov-dark', theme === 'dark');
    var btn = toolbar.children[1];
    if (btn) btn.textContent = theme === 'light' ? 'Dark' : 'Light';
  }
  function applyToc() {
    tocPanel.hidden = !tocPanel.hidden;
  }

  var ctl = {
    root: root,
    setView: applyView,
    setTheme: applyTheme,
    toggleToc: applyToc,
    get view() { return currentView; },
    get theme() { return currentTheme; },
  };

  root.appendChild(toolbar);
  root.appendChild(tocPanel);
  root.appendChild(main);
  root.appendChild(raw);
  container.appendChild(root);
  return ctl;
};
