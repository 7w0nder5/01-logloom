'use strict';

const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { parseSources, filterEvents } = require('../src/parser.js');

async function main() {
  const examples = path.resolve(__dirname, '..', 'examples');
  const [api, worker] = await Promise.all([
    readFile(path.join(examples, 'api.log'), 'utf8'),
    readFile(path.join(examples, 'worker.log'), 'utf8')
  ]);
  const events = parseSources([
    { name: 'api.log', text: api },
    { name: 'worker.log', text: worker, utcOffset: '+08:00' }
  ]);
  const request = filterEvents(events, { query: 'req-1042' });
  assert.equal(request.length, 6);
  const received = request.find((event) => event.message.includes('job received'));
  const timeout = request.find((event) => event.message.includes('upstream timeout'));
  assert.ok(received && timeout);
  assert.equal(timeout.epochMs - received.epochMs, 115);
  process.stdout.write(`${JSON.stringify({
    requestId: 'req-1042',
    events: request.length,
    workerLeadMs: timeout.epochMs - received.epochMs,
    first: request[0].timestamp,
    last: request.at(-1).timestamp
  })}\n`);
}

main().catch((error) => {
  process.stderr.write(`logloom demo: ${error.message}\n`);
  process.exitCode = 1;
});
