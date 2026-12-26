import test from 'node:test';
import assert from 'node:assert/strict';
import { solveLaunch, positionAt } from '../src/ballistics.js';
import { buildScore, frame, instrumentFor, FLIGHT } from '../src/scene.js';
import { demoNotes } from '../src/demo.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('launch solution hits the target exactly after the flight time', () => {
  const from = { x: 10, y: 600 };
  const to = { x: 700, y: 430 };
  const p = positionAt(from, solveLaunch(from, to, FLIGHT), FLIGHT);
  near(p.x, to.x);
  near(p.y, to.y);
  assert.throws(() => solveLaunch(from, to, 0), RangeError);
});

test('every bell note has a ball on its bar at note time', () => {
  const score = buildScore(demoNotes());
  for (const e of score.events.filter((e) => e.instrument === 'bells')) {
    const { balls } = frame(score, e.time);
    assert.ok(balls.some((b) => Math.hypot(b.x - e.to.x, b.y - e.to.y) < 1e-6), `no hit at ${e.time}`);
  }
});

test('routing, determinism and silence outside the song', () => {
  assert.equal(instrumentFor({ channel: 9, pitch: 36 }), 'pulse');
  assert.equal(instrumentFor({ channel: 0, pitch: 40 }), 'harp');
  assert.equal(instrumentFor({ channel: 0, pitch: 72 }), 'bells');
  const score = buildScore(demoNotes());
  assert.deepEqual(frame(score, 4.2), frame(score, 4.2));
  for (const t of [-5, 1000]) {
    const s = frame(score, t);
    assert.equal(s.balls.length, 0);
    assert.equal(s.pulse, 0);
  }
  assert.equal(frame(buildScore([]), 0).balls.length, 0);
});

test('wide pitch range is folded into at most 24 bars', () => {
  const notes = Array.from({ length: 60 }, (_, i) => ({ time: i, duration: 0.1, pitch: 48 + i, velocity: 90, channel: 0 }));
  const score = buildScore(notes);
  assert.equal(score.bars.length, 24);
  assert.ok(score.events.every((e) => e.slot >= 0 && e.slot < 24));
});
