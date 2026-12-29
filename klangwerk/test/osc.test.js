import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeMessage, scoreEnd, scoreToCues } from '../src/osc.js';
import { buildScore, FLIGHT } from '../src/scene.js';

test('encodes address, type tags and arguments with 4 byte padding', () => {
  const msg = encodeMessage('/a', [1, 0.5, 'hi']);
  assert.equal(msg.toString('hex'), '2f6100002c69667300000000000000013f00000068690000');
  assert.equal(encodeMessage('/abc').length, 12);
  assert.throws(() => encodeMessage('abc'), /address/);
});

test('bells announce their launch before the hit, durations stay float', () => {
  const cues = scoreToCues(buildScore([{ time: 2, duration: 1, pitch: 72, velocity: 100, channel: 0 }]), FLIGHT);
  assert.deepEqual(cues.map((c) => [c.address, +c.at.toFixed(3)]), [['/klangwerk/launch', 1.1], ['/klangwerk/bells', 2]]);
  assert.equal(encodeMessage(cues[1].address, cues[1].args).toString('ascii', 20, 25), ',iiif');
});

test('loop length runs to the end of the longest ringing note, not the last onset', () => {
  const score = buildScore([
    { time: 0, duration: 8, pitch: 40, velocity: 100, channel: 0 },
    { time: 2, duration: 0.5, pitch: 72, velocity: 100, channel: 0 },
  ]);
  assert.equal(scoreEnd(score), 8);
});
