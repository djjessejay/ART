import test from 'node:test';
import assert from 'node:assert/strict';
import { mipSizes } from '../src/mips.js';

test('bloom pyramid halves each level and never drops below 2 px', () => {
  assert.deepEqual(mipSizes(1280, 720, 3), [[640, 360], [320, 180], [160, 90]]);
  assert.deepEqual(mipSizes(8, 4, 4), [[4, 2], [2, 2], [2, 2], [2, 2]]);
});
