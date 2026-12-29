import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS } from '../src/layouts.js';
import { buildScore, frame, FLIGHT } from '../src/scene.js';
import { demoNotes } from '../src/demo.js';

const wide = Array.from({ length: 30 }, (_, i) => ({ time: 2 + i * 0.1, duration: 0.1, pitch: 48 + i, velocity: 127, channel: 0 }));

for (const [name, layout] of Object.entries(LAYOUTS)) {
  test(`${name}: bars and ball flights stay on stage, hits stay exact`, () => {
    const score = buildScore([...demoNotes(), ...wide].sort((a, b) => a.time - b.time), layout);
    for (const bar of score.bars) {
      assert.ok(bar.x - bar.width / 2 >= 0 && bar.x + bar.width / 2 <= layout.width);
    }
    for (const e of score.events.filter((e) => e.instrument === 'bells')) {
      for (let age = -FLIGHT; age <= 0; age += FLIGHT / 20) {
        for (const b of frame(score, e.time + age).balls) assert.ok(b.y > 0 && b.y < layout.height);
      }
      assert.ok(frame(score, e.time).balls.some((b) => Math.hypot(b.x - e.to.x, b.y - e.to.y) < 1e-6));
    }
  });
}
