// Inverse Ballistik: p(t) = p0 + v0*t + g*t^2/2, gesucht v0 mit p(T) = p1.
export const GRAVITY = 1800; // Weltkoordinaten pro s^2, y zeigt nach unten

export function solveLaunch(p0, p1, flight, gravity = GRAVITY) {
  if (!(flight > 0)) throw new RangeError('flight time must be > 0');
  return {
    x: (p1.x - p0.x) / flight,
    y: (p1.y - p0.y) / flight - (gravity * flight) / 2,
  };
}

export function positionAt(p0, v0, t, gravity = GRAVITY) {
  return { x: p0.x + v0.x * t, y: p0.y + v0.y * t + (gravity * t * t) / 2 };
}
