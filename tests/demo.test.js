'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const execFileAsync = promisify(execFile);

test('checked-in incident demo produces the documented evidence', async () => {
  const root = path.resolve(__dirname, '..');
  const { stdout, stderr } = await execFileAsync(process.execPath, ['scripts/demo.js'], { cwd: root });
  assert.equal(stderr, '');
  assert.deepEqual(JSON.parse(stdout), {
    requestId: 'req-1042',
    events: 6,
    workerLeadMs: 115,
    first: '2026-10-15T08:41:02.140Z',
    last: '2026-10-15T08:41:04.780Z'
  });
});
