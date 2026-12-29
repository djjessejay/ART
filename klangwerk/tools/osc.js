// Spielt eine .mid als OSC-Nachrichten über UDP, z. B. nach TouchDesigner (OSC In DAT/CHOP).
import { createSocket } from 'node:dgram';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { parseMidi } from '../src/midi.js';
import { demoNotes } from '../src/demo.js';
import { buildScore, FLIGHT } from '../src/scene.js';
import { encodeMessage, scoreEnd, scoreToCues } from '../src/osc.js';

const USAGE = `usage: npm run osc -- [song.mid] [--host 127.0.0.1] [--port 9000] [--delay SEC] [--loop]
  --delay  Zeit bis MIDI-Zeit 0, mindestens ${FLIGHT} (Standard 2)`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      host: { type: 'string', default: '127.0.0.1' }, port: { type: 'string', default: '9000' },
      delay: { type: 'string', default: '2' }, loop: { type: 'boolean' }, help: { type: 'boolean' },
    },
  });
  if (values.help) return console.log(USAGE);
  const port = Number(values.port);
  const delay = Number(values.delay);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port: 1 bis 65535');
  if (!(delay >= FLIGHT)) throw new Error(`--delay: mindestens ${FLIGHT}`);

  const notes = positionals[0] ? parseMidi(await readFile(positionals[0])).notes : demoNotes();
  const score = buildScore(notes);
  const cues = scoreToCues(score, FLIGHT);
  if (!cues.length) throw new Error('keine Noten');
  const length = scoreEnd(score);

  const socket = createSocket('udp4');
  let failed;
  socket.on('error', (error) => { failed = error; });
  const send = (cue) => new Promise((resolve, reject) => {
    socket.send(encodeMessage(cue.address, cue.args), port, values.host, (error) => (error ? reject(error) : resolve()));
  });

  console.log(`OSC -> ${values.host}:${port}, ${cues.length} Nachrichten, ${length.toFixed(1)} s, Ende mit Ctrl+C`);
  try {
    // Absolute Zielzeiten: Verzögerungen einzelner Timer summieren sich nicht auf.
    let origin = performance.now() + delay * 1000;
    do {
      for (const cue of cues) {
        const wait = origin + cue.at * 1000 - performance.now();
        if (wait > 0) await sleep(wait);
        await send(cue);
        if (failed) throw failed;
      }
      origin += (length + 1) * 1000;
    } while (values.loop);
  } finally {
    socket.close();
  }
}

main().catch((error) => {
  console.error(`osc: ${error.message}`);
  process.exit(1);
});
