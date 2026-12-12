'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {gzipSync} = require('node:zlib');
const unpackNetwork = require('../unpack.js');

const payload = Buffer.from('network test fixture');
const base64 = gzipSync(payload).toString('base64');
const meta = {uncompressedBytes: payload.length, sha256: createHash('sha256').update(payload).digest('hex')};

test('browser unpacker returns the original bytes and rejects a damaged gzip stream', async () => {
  assert.deepEqual(Buffer.from(await unpackNetwork({base64, meta})), payload);
  await assert.rejects(unpackNetwork({base64: base64.slice(0, -8), meta}));
});

test('browser unpacker checks both lengths and the published digest', async () => {
  for (const uncompressedBytes of [payload.length - 1, payload.length + 1]) {
    await assert.rejects(unpackNetwork({base64, meta: {...meta, uncompressedBytes}}), /network/i);
  }
  await assert.rejects(unpackNetwork({base64, meta: {...meta, sha256: '0'.repeat(64)}}), /integrity/);
});
