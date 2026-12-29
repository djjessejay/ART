// Läuft nur im Render-Browser (tools/render.js). Gleiche Szene wie live, aber ohne Echtzeituhr.
import { buildScore, frame, DECAY } from './scene.js';
import { LAYOUTS } from './layouts.js';
import { draw } from './render.js';
import { drawKosmos } from './render-kosmos.js';
import { createBloom } from './bloom.js';
import { playNote } from './synth.js';

let job;

async function init({ notes, width, height, theme, bloom, intensity, title, subtitle, quality, social, format }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const layout = LAYOUTS[format];
  ctx.setTransform(width / layout.width, 0, 0, height / layout.height, 0, 0);
  const glowCanvas = document.createElement('canvas');
  let glow = null;
  if (bloom && theme === 'kosmos') {
    glow = await createBloom(canvas, glowCanvas);
    if (!glow) return { error: 'WebGPU-Bloom nicht verfügbar (--no-bloom oder --swiftshader verwenden)' };
  }
  job = { ctx, canvas, glow, glowCanvas, intensity, title, subtitle, quality, social, score: buildScore(notes, layout), render: theme === 'neon' ? draw : drawKosmos };
  return {};
}

// social: Titel über der Bedienleiste der Player halten (10 % Titel-Sicherheitsrand).
function drawTitle(ctx, { width, title: place }, title, subtitle, social) {
  const baseline = social ? place.social : place.baseline;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = '#3fe0e8';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#fff6e0';
  if (title) {
    ctx.font = '600 46px system-ui, sans-serif';
    ctx.fillText(title, width / 2, baseline);
  }
  if (subtitle) {
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(subtitle, width / 2, baseline + 40);
  }
  ctx.restore();
}

// Zeichnen und Auslesen im selben Task, sonst ist die WebGPU-Textur schon verworfen.
function renderFrame(t) {
  const { ctx, canvas, glow, glowCanvas, score, render } = job;
  const state = frame(score, t);
  render(ctx, score, state, t);
  drawTitle(ctx, score.layout, job.title, job.subtitle, job.social);
  if (glow) glow.render(job.intensity * (1 + 0.6 * state.pulse));
  return (glow ? glowCanvas : canvas).toDataURL('image/jpeg', job.quality).split(',')[1];
}

// Vorschauton für Renders ohne eigene Audiospur, als 16-Bit-WAV (base64).
async function synthWav(notes) {
  const rate = 48000;
  const seconds = notes.reduce((m, n) => Math.max(m, n.time), 0) + DECAY;
  const audio = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  const bus = audio.createDynamicsCompressor();
  bus.connect(audio.destination);
  for (const note of notes) playNote(audio, bus, note, note.time);
  const buffer = await audio.startRendering();

  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const bytes = new DataView(new ArrayBuffer(44 + buffer.length * 4));
  const text = (at, s) => [...s].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  bytes.setUint32(4, 36 + buffer.length * 4, true);
  text(8, 'WAVEfmt ');
  [[16, 16, 4], [20, 1, 2], [22, 2, 2], [24, rate, 4], [28, rate * 4, 4], [32, 4, 2], [34, 16, 2]]
    .forEach(([at, value, size]) => (size === 4 ? bytes.setUint32(at, value, true) : bytes.setUint16(at, value, true)));
  text(36, 'data');
  bytes.setUint32(40, buffer.length * 4, true);
  for (let i = 0; i < buffer.length; i++) {
    channels.forEach((c, k) => bytes.setInt16(44 + i * 4 + k * 2, Math.max(-1, Math.min(1, c[i])) * 32767, true));
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(new Blob([bytes]));
  });
}

window.klang = { init, renderFrame, synthWav };
