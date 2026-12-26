// Minimaler Vorschau-Synth. Für die Sendung ersetzt ihn die Audiospur oder ein externer Klangerzeuger.
import { instrumentFor } from './scene.js';
import { steelpanPartials, BEND_CENTS } from './steelpan.js';

function playSteelpan(ctx, out, hz, velocity, when) {
  for (const partial of steelpanPartials(hz)) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = partial.hz;
    osc.detune.setValueAtTime(BEND_CENTS, when);
    osc.detune.exponentialRampToValueAtTime(0.01, when + 0.06);
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime((velocity / 127) * 0.16 * partial.level, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, when + partial.decay);
    osc.connect(gain).connect(out);
    osc.start(when);
    osc.stop(when + partial.decay);
  }
}

export function playNote(ctx, out, note, when) {
  const kind = instrumentFor(note);
  const hz = 440 * 2 ** ((note.pitch - 69) / 12);
  if (kind === 'bells') return playSteelpan(ctx, out, hz, note.velocity, when);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const length = kind === 'pulse' ? 0.18 : 0.6;
  osc.type = kind === 'harp' ? 'sawtooth' : 'sine';
  if (kind === 'pulse') {
    osc.frequency.setValueAtTime(150, when);
    osc.frequency.exponentialRampToValueAtTime(45, when + length);
  } else {
    osc.frequency.value = hz;
  }
  const level = (note.velocity / 127) * (kind === 'harp' ? 0.12 : 0.3);
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(level, when + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, when + length);
  osc.connect(gain).connect(out);
  osc.start(when);
  osc.stop(when + length);
}
