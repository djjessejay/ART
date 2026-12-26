// MIDI -> Event-Liste (CSV oder JSON) für TouchDesigner, Ableton, DMX-Bridges.
import { readFile } from 'node:fs/promises';
import { parseMidi } from '../src/midi.js';
import { buildScore, FLIGHT } from '../src/scene.js';

const [file, format = 'csv'] = process.argv.slice(2);
if (!file || !['csv', 'json'].includes(format)) {
  console.error('usage: node tools/export-events.js <file.mid> [csv|json]');
  process.exit(2);
}

const rows = buildScore(parseMidi(await readFile(file)).notes).events.map((e) => ({
  hit: +e.time.toFixed(6),
  launch: e.instrument === 'bells' ? +(e.time - FLIGHT).toFixed(6) : +e.time.toFixed(6),
  duration: +e.duration.toFixed(6),
  instrument: e.instrument,
  slot: e.slot,
  pitch: e.pitch,
  velocity: e.velocity,
  channel: e.channel + 1,
}));

if (format === 'json') {
  console.log(JSON.stringify(rows, null, 2));
} else {
  const columns = ['hit', 'launch', 'duration', 'instrument', 'slot', 'pitch', 'velocity', 'channel'];
  console.log([columns.join(','), ...rows.map((r) => columns.map((c) => r[c]).join(','))].join('\n'));
}
