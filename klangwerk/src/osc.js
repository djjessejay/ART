// OSC 1.0: Adresse, Typ-Tags, Argumente; alles auf 4 Byte aufgefüllt, big-endian.
const pad = (buffer) => Buffer.concat([buffer, Buffer.alloc(4 - (buffer.length % 4 || 4))]);
const text = (value) => pad(Buffer.from(`${value}\0`, 'ascii'));

export function encodeMessage(address, args = []) {
  if (!address.startsWith('/')) throw new Error('OSC: address must start with /');
  let tags = ',';
  const data = args.map((value) => {
    if (typeof value === 'string') {
      tags += 's';
      return text(value);
    }
    const out = Buffer.alloc(4);
    if (Number.isInteger(value)) {
      tags += 'i';
      out.writeInt32BE(value);
    } else {
      tags += 'f';
      out.writeFloatBE(value);
    }
    return out;
  });
  return Buffer.concat([text(address), text(tags), ...data]);
}

// Ende des Stücks: die am längsten klingende Note, nicht der letzte Einsatz.
export const scoreEnd = (score) => score.events.reduce((end, e) => Math.max(end, e.time + e.duration), 0);

// Score -> zeitlich sortierte Nachrichten. "launch" kommt FLIGHT Sekunden vor dem Treffer.
// Typen sind fest: slot, pitch, velocity = int32; Zeiten = float32.
export function scoreToCues(score, flight, prefix = '/klangwerk') {
  const float = (value) => (Number.isInteger(value) ? value + 1e-6 : value);
  const cues = [];
  for (const e of score.events) {
    if (e.instrument === 'bells') {
      cues.push({ at: e.time - flight, address: `${prefix}/launch`, args: [e.slot, e.velocity, float(flight)] });
    }
    cues.push({ at: e.time, address: `${prefix}/${e.instrument}`, args: [e.slot, e.pitch, e.velocity, float(e.duration)] });
  }
  return cues.sort((a, b) => a.at - b.at);
}
