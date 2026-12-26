import test from 'node:test';
import assert from 'node:assert/strict';
import { hexCenters, metatronNodes, seeded } from '../src/geometry.js';

test('sacred geometry has the expected node counts', () => {
  assert.equal(hexCenters(1, 10).length, 7);
  assert.equal(hexCenters(3, 10).length, 37);
  assert.equal(metatronNodes(10).length, 13);
});

test('seeded random is reproducible and stays in [0, 1)', () => {
  const a = seeded(1);
  const b = seeded(1);
  for (let i = 0; i < 100; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
});
