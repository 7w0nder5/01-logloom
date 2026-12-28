'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { MAX_SOURCE_BYTES, LEVELS, readLogFiles, parseSources, filterEvents, timelineSpan } = require('../src/parser.js');

test('exports the frozen public constants', () => {
  assert.equal(MAX_SOURCE_BYTES, 5 * 1024 * 1024);
  assert.deepEqual(LEVELS, ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL', 'UNKNOWN']);
  assert.equal(Object.isFrozen(LEVELS), true);
});

test('parses, merges, normalizes levels, and sorts multiple sources', () => {
  const events = parseSources([
    { name: ' api ', text: 'preface\n2026-10-15T10:00:00+02:00 INFO started\ndetail\n2026-10-15T08:00:00.000Z warning tied' },
    { name: 'worker', text: '2026-10-15 07:30:00 ERROR failed\ntrace' }
  ], '+01:00');

  assert.deepEqual(events.map(({ timestamp, source, level, message, sequence }) => ({ timestamp, source, level, message, sequence })), [
    { timestamp: '2026-10-15T06:30:00.000Z', source: 'worker', level: 'ERROR', message: 'ERROR failed\ntrace', sequence: 3 },
    { timestamp: '2026-10-15T08:00:00.000Z', source: 'api', level: 'INFO', message: 'INFO started\ndetail', sequence: 1 },
    { timestamp: '2026-10-15T08:00:00.000Z', source: 'api', level: 'WARN', message: 'warning tied', sequence: 2 },
    { timestamp: null, source: 'api', level: 'UNKNOWN', message: 'preface', sequence: 0 }
  ]);
  assert.equal(events[1].raw, '2026-10-15T10:00:00+02:00 INFO started\ndetail');
  assert.equal(events[0].epochMs, Date.parse('2026-10-15T06:30:00.000Z'));
});

test('keeps a whole timestamp-free source as one unparsed event', () => {
  const [event] = parseSources([{ name: 'plain', text: 'first\r\nsecond' }]);
  assert.equal(event.timestamp, null);
  assert.equal(event.raw, 'first\nsecond');
  assert.equal(event.message, event.raw);
});

test('pads short fractional seconds and preserves sub-millisecond precision', () => {
  const events = parseSources([
    {
      name: 'fractions',
      text: [
        '2026-10-15T08:00:00.1Z INFO tenths',
        '2026-10-15T08:00:00.123456789Z INFO nanoseconds',
        '2026-10-15 16:00:00.12 INFO hundredths'
      ].join('\n')
    }
  ], '+08:00');

  assert.deepEqual(events.map(event => event.timestamp), [
    '2026-10-15T08:00:00.100Z',
    '2026-10-15T08:00:00.120Z',
    '2026-10-15T08:00:00.123456789Z'
  ]);
  assert.deepEqual(events.map(event => event.message), [
    'INFO tenths',
    'INFO hundredths',
    'INFO nanoseconds'
  ]);
});

test('orders sub-millisecond events across clocks and preserves true ties', () => {
  const events = parseSources([
    { name: 'server', text: 'preamble\n2026-10-15T00:00:00.000000008Z INFO last' },
    { name: 'db', utcOffset: '+08:00', text: '2026-10-15 08:00:00.000000001 INFO first' },
    { name: 'proxy', text: '2026-10-15T02:00:00.000000001+02:00 INFO tied' }
  ]);
  assert.deepEqual(events.map(event => event.message), ['INFO first', 'INFO tied', 'INFO last', 'preamble']);
  assert.equal(timelineSpan(events), '0.000007 ms');
  assert.equal(timelineSpan(filterEvents(events, { sources: ['db', 'proxy'] })), '0 ms');
  assert.equal(timelineSpan(filterEvents(events, { sources: ['server'] })), '');
  assert.equal(timelineSpan([]), '');
});

test('measures a one-nanosecond gap across a second before the Unix epoch', () => {
  const events = parseSources([{
    name: 'old', text: '1970-01-01T00:00:00Z INFO next\n1969-12-31T23:59:59.999999999Z INFO prior'
  }]);
  assert.equal(timelineSpan(events), '0.000001 ms');
});

test('preserves blank lines, trailing newlines and long continuations with mixed endings', () => {
  const tail = 'a\n'.repeat(200000);
  const text = 'header\r\n\r2026-10-15T08:00:00Z  INFO start  \r\n' + tail +
    '\r2026-10-15T08:01:00Z INFO end\n';
  const [first, last, preamble] = parseSources([{ name: 'multi', text }]);
  assert.equal(first.message, 'INFO start\n' + tail);
  assert.equal(first.raw, '2026-10-15T08:00:00Z  INFO start  \n' + tail);
  assert.equal(last.message, 'INFO end\n');
  assert.equal(preamble.raw, 'header\n');
  assert.equal(timelineSpan([first, last, preamble]), '60000 ms');
});

test('recognizes every level token and preserves Unicode in a long line', () => {
  const longMessage = `未知 ${'界'.repeat(20_000)}`;
  const text = [
    '2026-10-15T08:00:00Z trace one',
    '2026-10-15T08:00:01Z DEBUG two',
    '2026-10-15T08:00:02Z INFO three',
    '2026-10-15T08:00:03Z WARN four',
    '2026-10-15T08:00:04Z warning five',
    '2026-10-15T08:00:05Z ERROR six',
    '2026-10-15T08:00:06Z FATAL seven',
    `2026-10-15T08:00:07Z ${longMessage}`
  ].join('\n');
  const events = parseSources([{ name: ' 日志 ', text }]);

  assert.deepEqual(events.map((event) => event.level), [
    'TRACE', 'DEBUG', 'INFO', 'WARN', 'WARN', 'ERROR', 'FATAL', 'UNKNOWN'
  ]);
  assert.equal(events[7].source, '日志');
  assert.equal(events[7].message, longMessage);
});

test('rejects invalid inputs, offsets, calendar dates, and oversized sources', () => {
  assert.throws(() => parseSources({}), { name: 'TypeError', message: 'sources must be an array.' });
  assert.throws(() => parseSources([{ name: ' ', text: '' }]), { name: 'TypeError', message: 'Source name is required.' });
  assert.throws(() => parseSources([{ name: 'x', text: null }]), { name: 'TypeError', message: 'Source text must be a string.' });
  assert.throws(() => parseSources([], '+14:01'), { name: 'RangeError', message: 'UTC offset must use ±HH:mm and stay between -14:00 and +14:00.' });
  assert.throws(
    () => parseSources([{ name: 'x', text: '2026-10-15 12:00:00 INFO' }]),
    { name: 'RangeError', message: 'Select a UTC offset before parsing timestamps without a zone.' }
  );
  assert.throws(
    () => parseSources([{ name: 'x', text: '2025-02-29T12:00:00Z INFO' }]),
    { name: 'RangeError', message: 'Invalid timestamp: 2025-02-29T12:00:00Z' }
  );
  assert.throws(
    () => parseSources([{ name: ' big ', text: 'a'.repeat(MAX_SOURCE_BYTES + 1) }]),
    { name: 'RangeError', message: 'Source "big" exceeds the 5 MiB limit.' }
  );
  assert.equal(parseSources([{ name: 'limit', text: 'a'.repeat(MAX_SOURCE_BYTES) }])[0].raw.length, MAX_SOURCE_BYTES);
});

test('checks the UTF-8 limit without allocating a second encoded log', (t) => {
  t.mock.method(TextEncoder.prototype, 'encode', () => assert.fail('size checks must not encode the whole source'));
  assert.equal(parseSources([{ name: 'unicode', text: 'é😀\ud800' }])[0].raw, 'é😀\ud800');
  assert.throws(
    () => parseSources([{ name: 'large', text: '😀'.repeat((MAX_SOURCE_BYTES / 4) + 1) }]),
    /exceeds the 5 MiB limit/,
  );
});

test('filters without mutating order and returns a new array', () => {
  const events = parseSources([
    { name: 'api', text: '2026-10-15T08:00:00Z INFO Alpha' },
    { name: 'db', text: '2026-10-15T08:01:00Z ERROR Beta' }
  ]);
  const filtered = filterEvents(events, { sources: ['db'], levels: ['ERROR'], query: 'beta' });

  assert.notEqual(filtered, events);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0], events[1]);
  assert.deepEqual(filterEvents(events), events);
});

test('combines local clocks across midnight without overriding explicit zones', () => {
  const events = parseSources([
    { name: 'west', utcOffset: '-05:00', text: '2026-10-14 19:30:00 INFO start' },
    { name: 'east', text: '2026-10-15 08:30:01 WARN late' },
    { name: 'utc', utcOffset: '+02:00', text: '2026-10-15T00:29:59Z INFO first' }
  ], '+08:00');
  assert.deepEqual(events.map(event => event.source), ['utc', 'west', 'east']);
  assert.equal(events[1].timestamp, '2026-10-15T00:30:00.000Z');
});

test('a source offset works without a default and invalid offsets are rejected', () => {
  const log = { name: 'x', text: '2026-10-15 01:00:00 INFO' };
  assert.equal(parseSources([{ ...log, utcOffset: '+05:30' }])[0].timestamp,
    '2026-10-14T19:30:00.000Z');
  assert.throws(() => parseSources([{ ...log, utcOffset: '-14:01' }], '+00:00'), RangeError);
});

test('an unparsed preamble mentioning ERROR is not a timed error', () => {
  const [preamble] = parseSources([{ name: 'x', text: 'ERROR totals by host' }]);
  assert.equal(preamble.level, 'UNKNOWN');
});

test('continuation text does not override the level on the timestamp line', () => {
  const events = parseSources([{
    name: 'api',
    text: [
      '2026-10-15T08:00:00Z INFO request finished',
      'upstream payload contained the word ERROR',
      '2026-10-15T08:00:01Z request without a level',
      'diagnostic: FATAL is a configured label'
    ].join('\n')
  }]);

  assert.deepEqual(events.map((event) => event.level), ['INFO', 'UNKNOWN']);
});

test('imports UTF-8 files in selection order and strips only the BOM', async () => {
  const files = [new File(['\uFEFF第一行\n第二行'], 'worker.log'), new File(['API'], 'api.log')];
  assert.deepEqual(await readLogFiles(files), [
    { name: 'worker.log', text: '第一行\n第二行' }, { name: 'api.log', text: 'API' }
  ]);
});

test('validates the batch before reading and rejects duplicate sources', async () => {
  const file = { name: 'api.log', size: 1, arrayBuffer: () => assert.fail('read too early') };
  await assert.rejects(readLogFiles([file, file]), /重名/);
  await assert.rejects(readLogFiles([file], ['api.log']), /重名/);
  await assert.rejects(readLogFiles([file, { name: 'big', size: MAX_SOURCE_BYTES + 1 }]), /5 MiB/);
  await assert.rejects(readLogFiles([file, new File([], 'empty')]), /空文件/);
});

test('invalid UTF-8 in a later file rejects the entire batch', async () => {
  await assert.rejects(readLogFiles([
    new File(['first'], 'one.log'), new File([Uint8Array.of(255)], 'two.log')
  ]), /two.log.*UTF-8/);
});

test('rejects duplicate pasted source names after trimming', () => {
  assert.throws(() => parseSources([
    { name: 'api', text: 'first' }, { name: ' api ', text: 'second' }
  ]), /api.*重名/);
});

test('keyword search covers original and UTC timestamps, names and continuation lines', () => {
  const events = parseSources([{ name: 'Worker', text: '2026-10-15 16:00:00 INFO Req-3\nStack trace' }], '+08:00');
  const cache = new WeakMap();
  for (const query of ['worker', '16:00', '08:00', 'req-3\nstack', 'WORKER\n2026-10']) {
    assert.deepEqual(filterEvents(events, { query }, cache), events);
  }
  const next = parseSources([{ name: 'Worker', text: 'new log' }]);
  assert.deepEqual(filterEvents(next, { query: 'stack' }, cache), []);
  assert.deepEqual(filterEvents(events, { query: 'missing' }, cache), []);
});
