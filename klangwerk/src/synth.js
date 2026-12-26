// Minimaler Vorschau-Synth. Für die Sendung ersetzt ihn die Audiospur oder ein externer Klangerzeuger.
import { instrumentFor } from './scene.js';

export function playNote(ctx, out, note, when) {
  const kind = instrumentFor(note);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const hz = 440 * 2 ** ((note.pitch - 69) / 12);
  const length = kind === 'pulse' ? 0.18 : 0.6;
  osc.type = kind === 'harp' ? 'sawtooth' : kind === 'bells' ? 'triangle' : 'sine';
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
