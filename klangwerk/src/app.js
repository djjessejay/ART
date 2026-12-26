import { parseMidi } from './midi.js';
import { buildScore, frame, FLIGHT, DECAY } from './scene.js';
import { draw } from './render.js';
import { drawKosmos } from './render-kosmos.js';
import { playNote } from './synth.js';
import { demoNotes } from './demo.js';
import { createBloom } from './bloom.js';

const $ = (id) => document.getElementById(id);
const canvas = $('stage');
const ctx = canvas.getContext('2d');
const glowCanvas = $('glow');
let bloom = null;
const LOOKAHEAD = 0.15;

let audio;
let out;
let notes = demoNotes();
let score = buildScore(notes);
let origin = 0;      // audio.currentTime bei Songposition 0
let cursor = 0;      // nächste zu planende Note
let playing = false;
let live = null;     // Live-Notenpuffer

function ensureAudio() {
  if (!audio) {
    audio = new AudioContext({ latencyHint: 'interactive' });
    out = audio.createDynamicsCompressor();
    out.connect(audio.destination);
  }
  return audio.resume();
}

const songTime = () => (audio ? audio.currentTime - origin - (audio.outputLatency || 0) : 0);

function load(next) {
  stop();
  notes = next;
  score = buildScore(notes);
}

async function play() {
  await ensureAudio();
  stop();
  origin = audio.currentTime + FLIGHT + 0.1; // Vorlauf für den ersten Ball
  cursor = 0;
  playing = true;
}

function stop() {
  playing = false;
  live = null;
  // Bereits geplante Noten verwerfen: Ausgangsbus neu aufbauen.
  if (audio) {
    out.disconnect();
    out = audio.createDynamicsCompressor();
    out.connect(audio.destination);
  }
}

function schedule() {
  if (!playing) return;
  const horizon = audio.currentTime - origin + LOOKAHEAD;
  while (cursor < notes.length && notes[cursor].time <= horizon) {
    const n = notes[cursor++];
    playNote(audio, out, n, Math.max(audio.currentTime, origin + n.time));
  }
  if (cursor >= notes.length && songTime() > (notes.at(-1)?.time ?? 0) + DECAY) playing = false;
}
setInterval(schedule, 25);

// Live: Bälle brauchen FLIGHT Sekunden Vorlauf, also erklingt jede Note um FLIGHT verzögert.
async function startLive() {
  if (!navigator.requestMIDIAccess) throw new Error('Web MIDI wird von diesem Browser nicht unterstützt');
  const access = await navigator.requestMIDIAccess();
  await ensureAudio();
  stop();
  live = [];
  origin = audio.currentTime;
  const listen = () => {
    for (const input of access.inputs.values()) {
      input.onmidimessage = ({ data: [status, pitch, velocity] }) => {
        if (!live || (status & 0xf0) !== 0x90 || !velocity) return;
        const time = audio.currentTime - origin + FLIGHT;
        const note = { time, duration: 0.2, pitch, velocity, channel: status & 0x0f, track: 0 };
        live = live.filter((n) => n.time > time - FLIGHT - DECAY);
        live.push(note);
        score = buildScore(live);
        playNote(audio, out, note, origin + time);
      };
    }
  };
  listen();
  access.onstatechange = listen;
}

const report = (error) => { $('status').textContent = error.message; };

$('play').onclick = () => play().catch(report);
$('stop').onclick = () => stop();
$('live').onclick = () => startLive().then(() => { $('status').textContent = `Live: ${FLIGHT} s Vorlauf`; }).catch(report);
$('file').onchange = async ({ target }) => {
  const file = target.files[0];
  if (!file) return;
  try {
    const midi = parseMidi(await file.arrayBuffer());
    load(midi.notes);
    $('status').textContent = `${file.name}: ${midi.notes.length} Noten, ${midi.duration.toFixed(1)} s`;
  } catch (error) {
    report(error);
  }
};

function disableBloom(reason) {
  bloom = null;
  $('bloom').checked = false;
  $('bloom').disabled = true;
  $('bloom').parentElement.title = reason;
}

createBloom(canvas, glowCanvas, { onLost: () => disableBloom('GPU-Verbindung verloren, bitte neu laden') })
  .then((result) => {
    if (result) bloom = result;
    else disableBloom('WebGPU nicht verfügbar');
  })
  .catch((error) => disableBloom(error.message));

(function loop() {
  const t = live ? audio.currentTime - origin - (audio.outputLatency || 0) : playing ? songTime() : -10; // Ruhebild ohne Bälle
  const render = $('theme').value === 'neon' ? draw : drawKosmos;
  const state = frame(score, t);
  render(ctx, score, state, t);
  const glowing = bloom !== null && render === drawKosmos && $('bloom').checked;
  if (glowing) bloom.render(Number($('intensity').value) * (1 + 0.6 * state.pulse));
  glowCanvas.hidden = !glowing;
  canvas.hidden = glowing;
  requestAnimationFrame(loop);
})();
