import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMidi } from '../src/midi.js';

const chunk = (id, body) => [...Buffer.from(id), 0, 0, body.length >> 8, body.length & 255, ...body];
const smf = (format, tracks, division = 96) =>
  Uint8Array.from([...chunk('MThd', [0, format, 0, tracks.length, division >> 8, division & 255]), ...tracks.flatMap((t) => chunk('MTrk', t))]);
const END = [0, 0xff, 0x2f, 0];

test('tempo map from track 0 applies to all tracks, running status, velocity-0 off', () => {
  const tempo = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 96, 0xff, 0x51, 3, 0x0f, 0x42, 0x40, ...END]; // 120, dann 60 BPM
  const notes = [0, 0x90, 60, 100, 96, 60, 0, 0, 62, 90, 96, 62, 0, ...END];
  const { notes: out, duration } = parseMidi(smf(1, [tempo, notes]));
  assert.deepEqual(out.map((n) => [n.pitch, n.time, n.duration]), [[60, 0, 0.5], [62, 0.5, 1]]);
  assert.equal(duration, 1.5);
});

test('hanging notes are closed at track end; meta and sysex are skipped', () => {
  const track = [0, 0xf0, 2, 1, 0xf7, 0, 0xff, 3, 1, 65, 0, 0x99, 36, 127, 96, 0xff, 0x2f, 0];
  const [note] = parseMidi(smf(0, [track])).notes;
  assert.equal(note.channel, 9);
  assert.equal(note.duration, 0.5);
});

test('rejects invalid input', () => {
  assert.throws(() => parseMidi(Uint8Array.from([1, 2, 3, 4])), /MThd/);
  assert.throws(() => parseMidi(smf(2, [END])), /format 2/);
  assert.throws(() => parseMidi(smf(0, [END], 0xe250)), /SMPTE/);
  assert.throws(() => parseMidi(smf(0, [[0, 0x90, 60, 1, ...END]]).slice(0, 25)), /end of file/);
  assert.throws(() => parseMidi(smf(0, [[0, 60, 100]])), /running status/);
});
