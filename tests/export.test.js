'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const parserApi = require('../src/parser.js');
const exportApi = require('../src/export.js');

test('both scripts share the same API object', () => {
  assert.equal(exportApi, parserApi);
  assert.equal(globalThis.LogLoom, parserApi);
});

test('JSON includes only the five export fields in fixed order', () => {
  const event = {
    timestamp: '2026-10-15T08:00:00.000Z',
    epochMs: 1792051200000,
    source: 'api',
    level: 'INFO',
    message: 'ready',
    raw: '2026-10-15T08:00:00Z INFO ready',
    sequence: 0
  };

  assert.equal(exportApi.toJson([event]), `${JSON.stringify([{
    timestamp: event.timestamp,
    source: event.source,
    level: event.level,
    message: event.message,
    raw: event.raw
  }], null, 2)}\n`);
});

test('Markdown emits escaped headings and indented multiline messages', () => {
  const events = [
    {
      timestamp: '2026-10-15T08:00:00.000Z',
      source: 'api\\#*[x]<y>_`',
      level: 'INFO',
      message: 'first\nsecond',
      raw: 'unused'
    },
    { timestamp: null, source: 'worker', level: 'UNKNOWN', message: 'plain', raw: 'plain' }
  ];

  assert.equal(
    exportApi.toMarkdown(events),
    '# LogLoom timeline\n\n' +
      '## 2026-10-15T08:00:00.000Z — api\\\\\\#\\*\\[x\\]\\<y\\>\\_\\` — INFO\n\n' +
      '    first\n    second\n\n' +
      '## Unparsed — worker — UNKNOWN\n\n' +
      '    plain\n'
  );
});

test('both formats retain the order and UTC digits of closely spaced events', () => {
  const events = parserApi.parseSources([{
    name: 'source',
    text: '2026-01-01T08:00:00.1239+08:00 INFO last\n2026-01-01T00:00:00.123800001Z INFO first'
  }]);
  const stamps = ['2026-01-01T00:00:00.123800001Z', '2026-01-01T00:00:00.1239Z'];
  assert.deepEqual(JSON.parse(exportApi.toJson(events)).map(event => event.timestamp), stamps);
  const markdown = exportApi.toMarkdown(events);
  assert.ok(markdown.includes(stamps[0]) && markdown.indexOf(stamps[0]) < markdown.indexOf(stamps[1]));
});

test('Markdown reports an empty filtered result', () => {
  assert.equal(
    exportApi.toMarkdown([]),
    '# LogLoom timeline\n\nNo events match the current filters.\n'
  );
});

test('Markdown keeps untrusted control characters from changing its structure', () => {
  const event = {
    timestamp: null,
    source: 'api\n# forged',
    level: 'UNKNOWN',
    message: 'first\u001b[2J\rsecond\tcolumn',
    raw: 'unused'
  };

  const output = exportApi.toMarkdown([event]);
  assert.equal(
    output,
    '# LogLoom timeline\n\n' +
      '## Unparsed — api\\\\u000a\\# forged — UNKNOWN\n\n' +
      '    first\\u001b[2J\\u000dsecond\tcolumn\n'
  );
  assert.doesNotMatch(output, /\u001b|\r/);
});
