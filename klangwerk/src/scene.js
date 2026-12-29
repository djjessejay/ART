// Deterministisch: frame(score, t) ist eine reine Funktion. Scrubben, Loopen und Offline-Rendern sind damit gratis.
import { solveLaunch, positionAt } from './ballistics.js';
import { LAYOUTS } from './layouts.js';

export const FLIGHT = 0.9;   // Sekunden Vorlauf pro Ball
export const BOUNCE = 0.35;  // Sekunden Abprall nach dem Treffer
export const DECAY = 1.4;    // Ausschwingzeit
export const GLINT = 0.6;    // Funkeln nach dem Treffer

const KICK_CHANNEL = 9;      // General MIDI: Kanal 10 = Drums
const BASS_SPLIT = 48;       // < C3 geht auf die Laserharfe
const MAX_BARS = 24;
const HARP_STRINGS = 12;

export function instrumentFor(note) {
  if (note.channel === KICK_CHANNEL) return 'pulse';
  return note.pitch < BASS_SPLIT ? 'harp' : 'bells';
}

export function buildScore(notes, layout = LAYOUTS.landscape) {
  const bellPitches = [...new Set(notes.filter((n) => instrumentFor(n) === 'bells').map((n) => n.pitch))].sort((a, b) => a - b);
  const barCount = Math.min(bellPitches.length, MAX_BARS);
  const barIndex = new Map(bellPitches.map((pitch, i) => [pitch, Math.floor((i * barCount) / bellPitches.length)]));
  const barWidth = barCount ? Math.min(layout.bars.step, layout.bars.span / barCount) : 0;
  const bars = Array.from({ length: barCount }, (_, i) => ({
    x: layout.width / 2 + (i - (barCount - 1) / 2) * barWidth,
    y: layout.bars.y + (i / Math.max(1, barCount - 1)) * layout.bars.rise,
    width: barWidth * 0.82,
  }));

  const events = notes.map((note, i) => {
    const instrument = instrumentFor(note);
    const event = { ...note, instrument, slot: 0 };
    if (instrument === 'harp') event.slot = note.pitch % HARP_STRINGS;
    if (instrument === 'bells') {
      event.slot = barIndex.get(note.pitch);
      const bar = bars[event.slot];
      event.from = layout.launchers[i % layout.launchers.length];
      event.to = { x: bar.x, y: bar.y };
      event.v0 = solveLaunch(event.from, event.to, FLIGHT);
    }
    return event;
  });

  return { events, bars, launchers: layout.launchers, strings: HARP_STRINGS, layout };
}

const envelope = (age, velocity) => (velocity / 127) * Math.exp((-4 * age) / DECAY);

function firstIndexAt(events, time) {
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].time < time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function frame(score, t) {
  const state = {
    balls: [],
    glints: [],
    bars: score.bars.map(() => 0),
    strings: new Array(score.strings).fill(0),
    pulse: 0,
    launchers: score.launchers.map(() => 0),
  };
  // events ist nach Zeit sortiert: nur das sichtbare Fenster anfassen.
  for (let i = firstIndexAt(score.events, t - DECAY); i < score.events.length; i++) {
    const e = score.events[i];
    const age = t - e.time;
    if (age < -FLIGHT) break;

    if (e.instrument === 'bells') {
      const flown = age + FLIGHT;
      if (age < 0) {
        state.balls.push({ ...positionAt(e.from, e.v0, flown), velocity: e.velocity, alpha: 1 });
      } else if (age < BOUNCE) {
        const out = { x: (e.to.x - e.from.x) / FLIGHT / 3, y: -(140 + e.velocity * 2.5) };
        state.balls.push({ ...positionAt(e.to, out, age), velocity: e.velocity, alpha: 1 - age / BOUNCE });
      }
      const l = score.launchers.indexOf(e.from);
      if (flown < 0.2) state.launchers[l] = Math.max(state.launchers[l], 1 - flown / 0.2);
    }

    if (age < 0) continue;
    const energy = envelope(age, e.velocity);
    if (e.instrument === 'bells') {
      state.bars[e.slot] = Math.max(state.bars[e.slot], energy);
      if (age < GLINT) state.glints.push({ x: e.to.x, y: e.to.y, age, velocity: e.velocity, seed: i });
    }
    else if (e.instrument === 'harp') state.strings[e.slot] = Math.max(state.strings[e.slot], energy);
    else state.pulse = Math.max(state.pulse, energy);
  }
  return state;
}
