import test from 'node:test';
import assert from 'node:assert/strict';
import { steelpanPartials } from '../src/steelpan.js';
import { buildScore, frame, GLINT } from '../src/scene.js';

test('steel pan has tuned octave and twelfth, upper partials fade first', () => {
  const p = steelpanPartials(440);
  assert.deepEqual([p[0].hz, p[1].hz, p[3].hz], [440, 880, 1320]);
  assert.ok(p[3].decay < p[0].decay);
});

test('a bell hit glints only for a short moment', () => {
  const score = buildScore([{ time: 2, duration: 0.2, pitch: 72, velocity: 100, channel: 0 }]);
  assert.equal(frame(score, 1.99).glints.length, 0);
  assert.equal(frame(score, 2.1).glints.length, 1);
  assert.equal(frame(score, 2 + GLINT).glints.length, 0);
});
