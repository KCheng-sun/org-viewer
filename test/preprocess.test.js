const test = require('node:test');
const assert = require('node:assert');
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
  assert.ok(r.text.includes(':smile:'));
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
