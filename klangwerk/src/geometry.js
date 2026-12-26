// Reine Geometrie für das Kosmos-Theme, ohne Canvas und damit testbar.

// Mittelpunkte eines hexagonalen Gitters mit n Ringen (Blume des Lebens: n = 3, Metatron: n = 2 auf den Achsen).
export function hexCenters(rings, radius) {
  const out = [];
  for (let q = -rings; q <= rings; q++) {
    for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) {
      out.push({ x: radius * (q + r / 2), y: radius * r * (Math.sqrt(3) / 2) });
    }
  }
  return out;
}

// Die 13 Knoten von Metatrons Würfel: Zentrum plus zwei Sechserringe.
export function metatronNodes(radius) {
  const ring = (d) => Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    return { x: d * Math.cos(a), y: d * Math.sin(a) };
  });
  return [{ x: 0, y: 0 }, ...ring(radius / 2), ...ring(radius)];
}

// Deterministischer Zufall (mulberry32), damit jedes Bild reproduzierbar bleibt.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let v = Math.imul(a ^ (a >>> 15), a | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}
