'use strict';

const assert = require('node:assert/strict');
const { parseSources } = require('../src/parser.js');
const text = '2026-10-15T00:00:00Z INFO multiline\n' + 'a\n'.repeat(1000000);
const times = [];
for (let i = 0; i < 4; i += 1) {
  const start = performance.now();
  const events = parseSources([{ name: 'long', text }]);
  if (i > 0) times.push(performance.now() - start);
  assert.equal(events.length, 1);
  assert.equal(events[0].raw, text);
}
console.log({ node: process.version, medianMs: times.sort((a, b) => a - b)[1], maxRSSKiB: process.resourceUsage().maxRSS });
