// 极简 DOM stub:只实现 mountViewer/toolbar 用到的 API,供 vm 沙箱测试组装逻辑
'use strict';

function classList(el) {
  var set = new Set((el.className || '').split(/\s+/).filter(Boolean));
  return {
    toggle: function (name, force) {
      var has = set.has(name);
      var next = force === undefined ? !has : !!force;
      if (next) set.add(name); else set.delete(name);
      el.className = Array.from(set).join(' ');
      return next;
    },
    add: function (name) { set.add(name); el.className = Array.from(set).join(' '); },
    remove: function (name) { set.delete(name); el.className = Array.from(set).join(' '); },
    contains: function (name) { return set.has(name); },
  };
}

function createElement(tag) {
  var el = {
    tagName: tag.toUpperCase(),
    hidden: false,
    disabled: false,
    style: {},
    children: [],
    listeners: {},
    appendChild: function (c) { el.children.push(c); c.parentNode = el; return c; },
    setAttribute: function (k, v) { (el.attrs = el.attrs || {})[k] = v; },
    addEventListener: function (ev, fn) { (el.listeners[ev] = el.listeners[ev] || []).push(fn); },
    classList: null,
  };
  // textContent 与 innerHTML 近似联动(贴近真 DOM:读取=子孙文本串接,赋值=清空子节点)
  var _html = '';
  var esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  var strip = s => s.replace(/<[^>]*>/g, '');
  Object.defineProperty(el, 'innerHTML', {
    get: () => _html,
    set: (v) => { _html = String(v); el._text = strip(_html); },
  });
  Object.defineProperty(el, 'textContent', {
    get: () => (el._text || '') + el.children.map(c => c.textContent).join(''),
    set: (v) => {
      el.children.length = 0; // 真 DOM:设置 textContent 移除所有子节点
      el._text = String(v);
      _html = esc(el._text);
    },
  });
  el.classList = classList(el);
  return el;
}

function createDocument() {
  return { createElement: createElement, body: createElement('body') };
}

module.exports = { createDocument, createElement };
