// GitHub blob 页 .org 预览面板:代码视图上方插入渲染面板。
// 页面 payload 结构可能随 GitHub 版本变化,读取全程 try/catch 降级。
(function () {
  'use strict';

  // ---- 可测纯函数(测试经 orgviewer._github 访问) ----
  function isBlobPath(pathname) {
    return /^\/[^/]+\/[^/]+\/blob\/[^/]+\/.+\.org$/i.test(pathname);
  }

  function toRawUrl(href) {
    return String(href).replace('/blob/', '/raw/');
  }

  // 防御性读取 react-app payload → rawLines 文本;任何异常/形状不符 → null
  function extractRawLines(doc) {
    try {
      var el = doc.querySelector('script[data-target="react-app.embeddedData"]');
      if (!el) return null;
      var data = JSON.parse(el.textContent);
      var candidates = [
        data && data.blob && data.blob.rawLines,
        data && data.payload && data.payload.blob && data.payload.blob.rawLines,
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (Array.isArray(candidates[i]) && candidates[i].length) return candidates[i].join('\n');
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  orgviewer._github = { isBlobPath: isBlobPath, toRawUrl: toRawUrl, extractRawLines: extractRawLines };

  // 测试沙箱/无 DOM 环境:只暴露纯函数,不启动注入
  if (typeof location === 'undefined' || typeof document === 'undefined') return;

  // ---- DOM 组装(浏览器专属,人工验证) ----
  function highlight(code, lang) {
    try {
      if (typeof hljs !== 'undefined' && lang && hljs.getLanguage(lang)) {
        return hljs.highlight(code, { language: lang }).value;
      }
    } catch (e) { /* 落到转义兜底 */ }
    return null;
  }

  function buildTabs(doc, onPreview, onCode) {
    var tabs = doc.createElement('div');
    tabs.className = 'ov-github-tabs';
    var previewBtn = doc.createElement('button');
    previewBtn.type = 'button';
    previewBtn.textContent = 'Preview';
    previewBtn.className = 'ov-github-tab ov-github-tab-active';
    var codeBtn = doc.createElement('button');
    codeBtn.type = 'button';
    codeBtn.textContent = 'Code';
    codeBtn.className = 'ov-github-tab';
    previewBtn.addEventListener('click', function () {
      previewBtn.classList.add('ov-github-tab-active');
      codeBtn.classList.remove('ov-github-tab-active');
      onPreview();
    });
    codeBtn.addEventListener('click', function () {
      codeBtn.classList.add('ov-github-tab-active');
      previewBtn.classList.remove('ov-github-tab-active');
      onCode();
    });
    tabs.appendChild(previewBtn);
    tabs.appendChild(codeBtn);
    return tabs;
  }

  function buildFallback(doc, href) {
    var panel = doc.createElement('div');
    panel.className = 'ov-github-panel';
    var msg = doc.createElement('p');
    msg.textContent = 'Org Viewer could not read the file content from this page. GitHub\u2019s payload structure may have changed.';
    var link = doc.createElement('a');
    link.textContent = 'Open raw version';
    link.href = toRawUrl(href);
    msg.appendChild(doc.createElement('br'));
    msg.appendChild(link);
    panel.appendChild(msg);
    return panel;
  }

  var injected = {};
  var observer = null;

  function maybeInject(doc) {
    if (!isBlobPath(location.pathname)) return;
    var path = location.pathname;
    if (injected[path]) return;
    injected[path] = true;

    var rawText = extractRawLines(doc);
    var panel;
    if (rawText) {
      panel = doc.createElement('div');
      panel.className = 'ov-github-panel';
      panel.appendChild(buildTabs(doc, showPreview, hidePanel));
      var host = doc.createElement('div');
      host.className = 'ov-github-host';
      orgviewer.mountViewer(host, rawText, { highlight: highlight, document: doc });
      panel.appendChild(host);
    } else {
      panel = buildFallback(doc, location.href);
    }

    function showPreview() { panel.style.display = ''; }
    function hidePanel() { panel.style.display = 'none'; }

    var main = doc.querySelector('main') || doc.body;
    main.insertBefore(panel, main.firstChild);
  }

  function start(doc) {
    maybeInject(doc);
    // GitHub SPA 路由切换:payload 节点变化后再探,同 URL 只注入一次
    observer = new MutationObserver(function () {
      setTimeout(function () { maybeInject(doc); }, 300);
    });
    observer.observe(doc.body, { childList: true, subtree: true });
  }

  start(document);
})();
