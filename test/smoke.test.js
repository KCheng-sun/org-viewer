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
