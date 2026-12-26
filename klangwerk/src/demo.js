// Eigene 8-Takt-Demo (A-Moll, 124 BPM), damit ohne Datei sofort etwas läuft.
export function demoNotes(bpm = 124, bars = 8) {
  const beat = 60 / bpm;
  const roots = [45, 41, 43, 40];
  const arp = [0, 3, 7, 12, 7, 3, 10, 7];
  const notes = [];
  const add = (time, pitch, velocity, channel = 0) => notes.push({ time, duration: beat / 2, pitch, velocity, channel, track: 0 });
  for (let bar = 0; bar < bars; bar++) {
    const t0 = 1 + bar * 4 * beat;
    const root = roots[bar % roots.length];
    for (let q = 0; q < 4; q++) add(t0 + q * beat, 36, 120, 9);
    for (let q = 0; q < 4; q++) add(t0 + (q + 0.5) * beat, root - 12 + (q === 3 ? 7 : 0), 100);
    const steps = bar < bars / 2 ? 8 : 16; // Achtel, dann Sechzehntel
    for (let s = 0; s < steps; s++) add(t0 + (s * 4 * beat) / steps, root + 24 + arp[(s + bar) % arp.length], 70 + (s % 2 ? 0 : 30));
  }
  return notes.sort((a, b) => a.time - b.time || a.pitch - b.pitch);
}
